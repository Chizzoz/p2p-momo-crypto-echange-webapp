<?php

namespace App\Services\Agent;

use App\Models\AgentProposal;
use App\Models\MomoTransfer;
use App\Models\PaymentMethod;
use App\Models\Transaction;
use App\Models\User;
use App\Services\BuyOrderService;
use App\Services\BuyRequestService;
use App\Services\MomoSettlementService;
use Illuminate\Validation\ValidationException;

class AgentProposalApproval
{
    public function __construct(
        protected BuyRequestService $buys,
        protected BuyOrderService $listings,
        protected MomoSettlementService $settlement,
    ) {}

    public function approve(
        User $user,
        AgentProposal $proposal,
        ?string $paymentId = null,
        ?int $transactionId = null,
        ?string $txHash = null,
    ): AgentProposal {
        if ($proposal->status === 'approved') {
            return $proposal;
        }

        $payload = is_array($proposal->payload) ? $proposal->payload : [];
        if (isset($payload['user_id']) && (int) $payload['user_id'] !== (int) $user->id) {
            throw ValidationException::withMessages([
                'proposal' => 'This listing belongs to another account.',
            ]);
        }
        $reason = ProposalApprovalRules::rejection($payload, $user->eth_address, now());
        if ($reason !== null) {
            throw ValidationException::withMessages(['proposal' => $reason]);
        }

        $claimed = AgentProposal::query()
            ->whereKey($proposal->id)
            ->where('status', 'awaiting_approval')
            ->update(['status' => 'approving']);

        if ($claimed !== 1) {
            $fresh = $proposal->fresh();
            if ($fresh && $fresh->status === 'approved') {
                return $fresh;
            }

            throw ValidationException::withMessages([
                'proposal' => 'This proposal is already being approved.',
            ]);
        }

        try {
            if ($payload['kind'] === 'buy_usdt') {
                return $this->approveBuy($user, $proposal->fresh(), $payload);
            }

            if ($payload['kind'] === 'sell_momo') {
                return $this->approveSellMomo($user, $proposal->fresh(), $payload);
            }

            if ($payload['kind'] === 'sell_usdt') {
                return $this->approveSellUsdt($user, $proposal->fresh(), $payload, $transactionId);
            }

            return $this->approvePay($user, $proposal->fresh(), $payload, (string) $paymentId, $txHash);
        } catch (\Throwable $error) {
            AgentProposal::query()
                ->whereKey($proposal->id)
                ->where('status', 'approving')
                ->update(['status' => 'awaiting_approval']);

            throw $error;
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function approveBuy(User $user, AgentProposal $proposal, array $payload): AgentProposal
    {
        $listing = Transaction::query()->find($payload['offer_id'] ?? null);
        if (! $listing) {
            throw ValidationException::withMessages([
                'proposal' => 'The Sell USDT offer on this proposal is no longer available.',
            ]);
        }

        $updated = $this->buys->declare($user, $listing, (string) $payload['buyer_address']);

        return $this->markApproved($proposal, $user, $payload, null, $updated->id);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function approveSellMomo(User $user, AgentProposal $proposal, array $payload): AgentProposal
    {
        $order = $this->listings->createAndCollect(
            $user,
            (string) $payload['wallet_address'],
            (string) $payload['fiat_amount'],
            (string) $payload['usdt_amount'],
        );

        return $this->markApproved($proposal, $user, $payload, $order->momo_transfer_id, null);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function approveSellUsdt(User $user, AgentProposal $proposal, array $payload, ?int $transactionId): AgentProposal
    {
        $transaction = Transaction::query()->find($transactionId);
        if (! $transaction || (int) $transaction->user_id !== (int) $user->id) {
            throw ValidationException::withMessages([
                'transaction_id' => 'Deposit the USDT from this account, then save the listing.',
            ]);
        }

        if (bccomp((string) $transaction->amount, (string) $payload['usdt_amount'], 6) !== 0) {
            throw ValidationException::withMessages([
                'transaction_id' => 'The deposited amount does not match this proposal.',
            ]);
        }

        return $this->markApproved($proposal, $user, $payload, null, $transaction->id);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function approvePay(User $user, AgentProposal $proposal, array $payload, string $paymentId, ?string $txHash = null): AgentProposal
    {
        if (! preg_match('/^0x[0-9a-fA-F]{64}$/', $paymentId)) {
            throw ValidationException::withMessages([
                'payment_id' => 'Lock USDT with EmpiyaPayments.pay, then submit the 32-byte payment id.',
            ]);
        }

        $existing = MomoTransfer::query()
            ->where('purpose', MomoTransfer::PURPOSE_PAY_REDEEM)
            ->where('payment_id', $paymentId)
            ->first();

        if ($existing) {
            return $this->markApproved($proposal, $user, $payload, $existing->id, null);
        }

        $slug = (string) ($payload['recipient']['network_slug'] ?? '');
        $method = PaymentMethod::query()->with('country.currency')->where('method_slug', $slug)->first();
        if (! $method?->pawapay_provider) {
            throw ValidationException::withMessages([
                'proposal' => 'The recipient network is not linked to a PawaPay provider.',
            ]);
        }

        $currency = strtoupper((string) ($method->country?->currency?->currency_slug ?? ''));
        if ($currency === '' || $currency !== strtoupper((string) $payload['currency'])) {
            throw ValidationException::withMessages([
                'proposal' => 'The recipient network currency does not match this quote.',
            ]);
        }

        $phone = preg_replace('/\D/', '', (string) ($payload['recipient']['e164'] ?? '')) ?? '';
        $transfer = $this->settlement->startPayRedeemPayout(
            $user,
            $paymentId,
            (string) $payload['usdt_amount'],
            $phone,
            $method->pawapay_provider,
            $currency,
            (string) $payload['fiat_amount'],
            $txHash,
        );

        return $this->markApproved($proposal, $user, $payload, $transfer->id, null);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function markApproved(
        AgentProposal $proposal,
        User $user,
        array $payload,
        ?int $transferId,
        ?int $transactionId,
    ): AgentProposal {
        $payload['status'] = 'approved';
        $payload['moves_money'] = false;
        $payload['momo_transfer_id'] = $transferId;
        $payload['transaction_id'] = $transactionId;
        $payload['approved_by_user_id'] = $user->id;

        $proposal->forceFill([
            'status' => 'approved',
            'payload' => $payload,
            'approved_by_user_id' => $user->id,
            'momo_transfer_id' => $transferId,
            'transaction_id' => $transactionId,
            'approved_at' => now(),
        ])->save();

        $proposal->refresh();

        return $proposal;
    }
}
