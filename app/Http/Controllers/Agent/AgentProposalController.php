<?php

namespace App\Http\Controllers\Agent;

use App\Http\Controllers\Controller;
use App\Models\AgentApiKey;
use App\Models\AgentProposal;
use App\Models\MomoTransfer;
use App\Models\Transaction;
use App\Services\Agent\AgentProposalService;
use App\Services\Agent\AgentTradeStatus;
use App\Services\Agent\SettlementWatch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgentProposalController extends Controller
{
    public function __construct(protected AgentProposalService $proposals) {}

    public function store(Request $request): JsonResponse
    {
        // Validate required fields, then keep the full proposal body.
        // Laravel's validate() return value drops keys that are not listed,
        // which stripped approvable, offer_id, buyer_address, and quote.expires_at.
        $request->validate([
            'proposal' => ['required', 'array'],
            'proposal.id' => ['required', 'uuid'],
            'proposal.kind' => ['required', 'in:pay_with_usdt,buy_usdt'],
            'proposal.status' => ['required', 'in:awaiting_approval'],
            'proposal.moves_money' => ['required', 'boolean'],
            'proposal.dry_run' => ['required', 'boolean'],
            'proposal.agent_key_id' => ['required', 'string', 'max:120'],
            'proposal.idempotency_key' => ['required', 'string', 'max:200'],
            'proposal.fingerprint' => ['required', 'string', 'size:64'],
            'proposal.usdt_amount' => ['required', 'numeric', 'gt:0'],
            'proposal.fiat_amount' => ['required', 'numeric', 'gt:0'],
            'proposal.currency' => ['required', 'string', 'size:3'],
            'proposal.quote' => ['required', 'array'],
            'proposal.quote.id' => ['required', 'string'],
            'proposal.quote.rate' => ['required', 'string'],
            'proposal.quote.as_of' => ['required', 'string'],
            'proposal.quote.sources' => ['present', 'array'],
            'proposal.approvable' => ['required', 'boolean'],
            'proposal.offer_id' => ['nullable'],
            'proposal.buyer_address' => ['nullable', 'string'],
            'proposal.quote.expires_at' => ['required', 'string'],
        ]);

        $proposal = $request->input('proposal');
        if (! is_array($proposal)) {
            return response()->json(['message' => 'Invalid proposal.'], 422);
        }

        $caller = $request->attributes->get('agent_api_key');
        if ($caller instanceof AgentApiKey && ($proposal['agent_key_id'] ?? '') !== $caller->publicId()) {
            return response()->json(['message' => 'This key can only store its own proposals.'], 403);
        }

        $stored = $this->proposals->store($proposal);

        return response()->json([
            'proposal' => $this->proposals->present($stored['proposal']),
            'replay' => $stored['replay'],
        ], $stored['replay'] ? 200 : 201);
    }

    public function show(Request $request, string $proposal): JsonResponse
    {
        $row = AgentProposal::query()->find($proposal);
        if (! $row) {
            return response()->json(['message' => 'Proposal not found.'], 404);
        }

        $caller = $request->attributes->get('agent_api_key');
        if ($caller instanceof AgentApiKey && $row->agent_key_id !== $caller->publicId()) {
            return response()->json(['message' => 'Proposal not found.'], 404);
        }

        return response()->json(['proposal' => $this->proposals->present($row)]);
    }

    public function stuck(SettlementWatch $watch): JsonResponse
    {
        return response()->json($watch->stuck());
    }

    public function pay(int $transfer): JsonResponse
    {
        $row = MomoTransfer::query()
            ->where('purpose', MomoTransfer::PURPOSE_PAY_REDEEM)
            ->find($transfer);

        if (! $row) {
            return response()->json(['message' => 'Pay transfer not found.'], 404);
        }

        $meta = is_array($row->metadata) ? $row->metadata : [];

        return response()->json(AgentTradeStatus::pay([
            'id' => $row->id,
            'status' => $row->status,
            'settled' => ! empty($meta['settled']),
            'chain_refunded' => ! empty($meta['chain_refunded']),
            'payment_id' => $row->payment_id,
            'currency' => $row->currency,
            'amount' => (string) $row->amount,
            'provider' => $row->provider,
            'phone' => $row->phone,
            'failure_message' => $meta['failure_message'] ?? $meta['failure_code'] ?? null,
        ]));
    }

    public function listing(int $transaction): JsonResponse
    {
        $row = Transaction::query()->with(['tokenPivot', 'momoDeposit', 'momoPayout'])->find($transaction);
        if (! $row) {
            return response()->json(['message' => 'Listing not found.'], 404);
        }

        return response()->json(AgentTradeStatus::listing(
            [
                'id' => $row->id,
                'status' => $row->status,
                'amount' => (string) $row->amount,
                'transaction_number' => $row->transaction_number,
                'reservation_id' => $row->reservation_id,
                'reserved_buyer' => $row->reserved_buyer,
                'currency' => $row->tokenPivot?->currency,
                'unit_price' => $row->tokenPivot?->price,
            ],
            $row->momoDeposit ? [
                'id' => $row->momoDeposit->id,
                'direction' => $row->momoDeposit->direction,
                'status' => $row->momoDeposit->status,
                'provider' => $row->momoDeposit->provider,
                'currency' => $row->momoDeposit->currency,
                'amount' => (string) $row->momoDeposit->amount,
            ] : null,
            $row->momoPayout ? [
                'status' => $row->momoPayout->status,
            ] : null,
        ));
    }
}
