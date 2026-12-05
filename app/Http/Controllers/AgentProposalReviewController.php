<?php

namespace App\Http\Controllers;

use App\Models\AgentProposal;
use App\Models\MomoTransfer;
use App\Services\Agent\AgentProposalApproval;
use App\Services\Agent\ProposalApprovalRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class AgentProposalReviewController extends Controller
{
    public function __construct(protected AgentProposalApproval $approval) {}

    public function index(): Response
    {
        $proposals = AgentProposal::query()
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(fn (AgentProposal $proposal) => $this->summary($proposal))
            ->all();

        return Inertia::render('AgentProposals', [
            'proposals' => $proposals,
        ]);
    }

    public function show(Request $request, AgentProposal $proposal): Response
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        $rejection = $proposal->status === 'awaiting_approval'
            ? ProposalApprovalRules::rejection($payload, $request->user()->eth_address, now())
            : null;

        return Inertia::render('AgentProposal', [
            'proposal' => $this->view($proposal),
            'canApprove' => $rejection === null && $proposal->status === 'awaiting_approval',
            'rejection' => $rejection,
        ]);
    }

    public function approve(Request $request, AgentProposal $proposal): JsonResponse
    {
        $data = $request->validate([
            'payment_id' => ['nullable', 'string', 'max:66'],
        ]);

        try {
            $updated = $this->approval->approve(
                $request->user(),
                $proposal,
                $data['payment_id'] ?? null,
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

        $message = $updated->kind === 'buy_usdt'
            ? 'Buy requested. The seller still has to reserve this listing for your wallet.'
            : ($transferStatus === MomoTransfer::STATUS_FAILED
                ? 'The payout was recorded as failed. The existing settlement path refunds the locked USDT.'
                : 'MoMo payout started. On-chain settle runs after PawaPay confirms.');

        return response()->json([
            'proposal' => $this->view($updated),
            'message' => $message,
            'next' => $updated->kind === 'buy_usdt' ? 'seller_reserve' : 'payout',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function summary(AgentProposal $proposal): array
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
            'recipient_hint' => $recipient ? $this->mask((string) ($recipient['e164'] ?? '')) : null,
            'created_at' => $proposal->created_at?->toIso8601String(),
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
    private function view(AgentProposal $proposal): array
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        $recipient = is_array($payload['recipient'] ?? null) ? $payload['recipient'] : null;
        $quote = is_array($payload['quote'] ?? null) ? $payload['quote'] : [];

        return [
            'id' => $proposal->id,
            'kind' => $proposal->kind,
            'status' => $proposal->status,
            'usdt_amount' => (string) $proposal->usdt_amount,
            'fiat_amount' => (string) ($payload['fiat_amount'] ?? ''),
            'currency' => $proposal->currency,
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
            'approval' => (string) ($payload['approval'] ?? ''),
            'momo_transfer_id' => $proposal->momo_transfer_id,
            'transaction_id' => $proposal->transaction_id,
        ];
    }
}
