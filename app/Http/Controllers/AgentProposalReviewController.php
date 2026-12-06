<?php

namespace App\Http\Controllers;

use App\Models\AgentProposal;
use App\Models\MomoTransfer;
use App\Models\Transaction;
use App\Services\Agent\AgentProposalApproval;
use App\Services\Agent\ProposalApprovalRules;
use App\Services\ChainExplorer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class AgentProposalReviewController extends Controller
{
    public function __construct(protected AgentProposalApproval $approval) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        $agentKeyIds = $user->agentApiKeys()
            ->pluck('id')
            ->map(fn ($id) => 'user-'.$id)
            ->push('chat-user-'.$user->id)
            ->all();

        $status = (string) $request->query('status', 'pending');
        if (! in_array($status, ['pending', 'confirmed', 'all'], true)) {
            $status = 'pending';
        }

        $proposals = AgentProposal::query()
            ->where(function ($query) use ($user, $agentKeyIds) {
                $query->whereIn('agent_key_id', $agentKeyIds)
                    ->orWhere('payload->user_id', $user->id);
            })
            ->when($status === 'pending', fn ($query) => $query->where('status', 'awaiting_approval'))
            ->when($status === 'confirmed', fn ($query) => $query->where('status', 'approved'))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get()
            ->map(fn (AgentProposal $proposal) => $this->summary($proposal, (string) $user->mobile_number))
            ->all();

        return Inertia::render('AgentProposals', [
            'proposals' => $proposals,
            'status' => $status,
        ]);
    }

    public function show(Request $request, AgentProposal $proposal): Response
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        $rejection = null;
        if (isset($payload['user_id']) && (int) $payload['user_id'] !== (int) $request->user()->id) {
            $rejection = 'This listing belongs to another account.';
        } elseif ($proposal->status === 'awaiting_approval') {
            $rejection = ProposalApprovalRules::rejection($payload, $request->user()->eth_address, now());
        }

        return Inertia::render('AgentProposal', [
            'proposal' => $this->view($proposal, (string) $request->user()->mobile_number),
            'canApprove' => $rejection === null && $proposal->status === 'awaiting_approval',
            'rejection' => $rejection,
        ]);
    }

    public function approve(Request $request, AgentProposal $proposal): JsonResponse
    {
        $data = $request->validate([
            'payment_id' => ['nullable', 'string', 'max:66'],
            'transaction_id' => ['nullable', 'integer'],
            'tx_hash' => ['nullable', 'string', 'regex:/^0x[0-9a-fA-F]{64}$/'],
        ]);

        try {
            $updated = $this->approval->approve(
                $request->user(),
                $proposal,
                $data['payment_id'] ?? null,
                isset($data['transaction_id']) ? (int) $data['transaction_id'] : null,
                $data['tx_hash'] ?? null,
            );
        } catch (Throwable $error) {
            $message = $error instanceof \Illuminate\Validation\ValidationException
                ? (collect($error->errors())->flatten()->first() ?: 'This proposal cannot be approved.')
                : ($error->getMessage() ?: 'Approval failed.');

            return response()->json(['message' => $message], 422);
        }

        $transferStatus = null;
        if ($updated->momo_transfer_id) {
            $transferStatus = MomoTransfer::query()->whereKey($updated->momo_transfer_id)->value('status');
        }

        $message = match ($updated->kind) {
            'buy_usdt' => 'Buy requested. The seller still has to reserve this listing for your wallet.',
            'sell_momo' => 'Mobile-money request sent to your phone. The offer opens when the deposit clears.',
            'sell_usdt' => 'Sell USDT listing saved.',
            default => $transferStatus === MomoTransfer::STATUS_FAILED
                ? 'The payout was recorded as failed. The existing settlement path refunds the locked USDT.'
                : 'MoMo payout started. On-chain settle runs after PawaPay confirms.',
        };

        return response()->json([
            'proposal' => $this->view($updated, (string) $request->user()->mobile_number),
            'message' => $message,
            'next' => match ($updated->kind) {
                'buy_usdt' => 'seller_reserve',
                'sell_momo' => 'momo_deposit',
                'sell_usdt' => 'listing',
                default => 'payout',
            },
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function summary(AgentProposal $proposal, ?string $profileMobile = null): array
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        $quote = is_array($payload['quote'] ?? null) ? $payload['quote'] : [];
        $recipient = is_array($payload['recipient'] ?? null) ? $payload['recipient'] : null;
        $sources = is_array($quote['sources'] ?? null) ? $quote['sources'] : [];
        $used = [];
        foreach ($sources as $source) {
            if (is_array($source) && ! empty($source['used']) && isset($source['provider'])) {
                $used[] = (string) $source['provider'];
            }
        }

        return [
            'id' => $proposal->id,
            'kind' => $proposal->kind,
            'status' => $proposal->status,
            'usdt_amount' => (string) $proposal->usdt_amount,
            'fiat_amount' => (string) ($payload['fiat_amount'] ?? ''),
            'currency' => $proposal->currency,
            'rate' => (string) ($quote['rate'] ?? ''),
            'as_of' => (string) ($quote['as_of'] ?? ''),
            'validated' => (bool) ($quote['validated'] ?? false),
            'sources' => $used,
            'recipient_hint' => $recipient
                ? $this->mask((string) ($recipient['e164'] ?? ''))
                : ($proposal->kind === 'sell_momo'
                    ? trim((string) (($payload['mobile_number'] ?? '') ?: $profileMobile))
                    : null),
            'created_at' => $proposal->created_at?->timezone(config('app.timezone'))->format('j M Y, H:i'),
        ];
    }

    private function mask(string $phone): string
    {
        $digits = preg_replace('/\D/', '', $phone) ?? '';
        if (strlen($digits) < 4) {
            return '***';
        }

        return '***'.substr($digits, -4);
    }

    /**
     * @return array<string, mixed>
     */
    private function view(AgentProposal $proposal, ?string $profileMobile = null): array
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        $recipient = is_array($payload['recipient'] ?? null) ? $payload['recipient'] : null;
        $quote = is_array($payload['quote'] ?? null) ? $payload['quote'] : [];
        $phone = trim((string) ($profileMobile ?: ($payload['mobile_number'] ?? '')));
        $approval = (string) ($payload['approval'] ?? '');
        if ($proposal->kind === 'sell_momo' && $phone !== '') {
            $approval = 'Approving sends a mobile-money request to '.$phone.'. Enter the PIN on that phone. The offer opens when the deposit clears.';
        }

        return [
            'id' => $proposal->id,
            'kind' => $proposal->kind,
            'status' => $proposal->status,
            'usdt_amount' => (string) $proposal->usdt_amount,
            'fiat_amount' => (string) ($payload['fiat_amount'] ?? ''),
            'currency' => $proposal->currency,
            'unit_price' => (string) ($payload['unit_price'] ?? ''),
            'token_id' => $payload['token_id'] ?? null,
            'momo_payment' => $payload['momo_payment'] ?? null,
            'mobile_number' => $proposal->kind === 'sell_momo' ? $phone : null,
            'quote' => [
                'rate' => (string) ($quote['rate'] ?? ''),
                'expires_at' => (string) ($quote['expires_at'] ?? ''),
            ],
            'recipient' => $recipient ? [
                'e164' => (string) ($recipient['e164'] ?? ''),
                'network_slug' => $recipient['network_slug'] ?? null,
                'network_label' => $recipient['network_label'] ?? null,
            ] : null,
            'offer_id' => $payload['offer_id'] ?? null,
            'buyer_address' => $payload['buyer_address'] ?? null,
            'approval' => $approval,
            'momo_transfer_id' => $proposal->momo_transfer_id,
            'transaction_id' => $proposal->transaction_id,
            'explorer_url' => $this->explorerUrl($proposal),
        ];
    }

    private function explorerUrl(AgentProposal $proposal): ?string
    {
        $base = (string) config('empiya.explorer_url');
        if ($proposal->transaction_id) {
            $hash = Transaction::query()->whereKey($proposal->transaction_id)->value('chain_tx_hash');
            $url = ChainExplorer::txUrl(is_string($hash) ? $hash : null, $base);
            if ($url) {
                return $url;
            }
        }

        if (! $proposal->momo_transfer_id) {
            return null;
        }

        $transfer = MomoTransfer::query()->find($proposal->momo_transfer_id);
        $meta = is_array($transfer?->metadata) ? $transfer->metadata : [];
        $hash = ChainExplorer::normalizeHash(
            is_string($meta['chain_tx_hash'] ?? null) ? $meta['chain_tx_hash'] : null,
        ) ?? ChainExplorer::normalizeHash(
            is_string($meta['pay_tx_hash'] ?? null) ? $meta['pay_tx_hash'] : null,
        );

        return ChainExplorer::txUrl($hash, $base);
    }
}
