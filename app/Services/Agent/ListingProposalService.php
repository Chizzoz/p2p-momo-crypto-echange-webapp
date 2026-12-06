<?php

namespace App\Services\Agent;

use App\Models\AgentProposal;
use App\Models\PaymentMethod;
use App\Models\Token;
use App\Models\User;
use App\Services\Llm\DecimalMoney;
use App\Services\Rates\MarketRateBoard;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Stores a Sell MoMo or Sell USDT proposal. Approval is what starts collection or the deposit.
 */
final class ListingProposalService
{
    public function __construct(private MarketRateBoard $rates) {}

    /**
     * @return array<string, mixed>
     */
    public function prepare(
        User $user,
        string $kind,
        ?string $fiatAmount,
        ?string $usdtAmount,
        ?string $unitPrice,
        string $agentKeyId,
    ): array {
        if (! in_array($kind, ['sell_momo', 'sell_usdt'], true)) {
            throw new RuntimeException('Listing kind must be sell_momo or sell_usdt.');
        }

        if (! $user->hasBoundMomoAccount()) {
            throw new RuntimeException('Add a mobile number, country, and network on your profile before a listing can be prepared.');
        }

        $wallet = strtolower(trim((string) $user->eth_address));
        if (! preg_match('/^0x[0-9a-f]{40}$/', $wallet)) {
            throw new RuntimeException('Connect the wallet on your profile before a listing can be prepared.');
        }

        $user->loadMissing('country.currency', 'paymentMethod');
        $currency = strtoupper((string) ($user->country?->currency?->currency_slug ?? ''));
        if (strlen($currency) !== 3) {
            throw new RuntimeException('Your profile country has no currency.');
        }

        $method = $user->paymentMethod ?: PaymentMethod::query()->find($user->payment_method_id);
        $network = (string) ($method?->method_slug ?? '');
        if ($network === '') {
            throw new RuntimeException('Your profile mobile network is missing.');
        }

        $token = Token::query()
            ->where(function ($query): void {
                $query->where('symbol', 'USDT')->orWhere('token_slug', 'usdt');
            })
            ->first();
        if (! $token) {
            throw new RuntimeException('USDT is not configured.');
        }

        $price = $this->price($currency, $unitPrice);
        if ($kind === 'sell_momo') {
            $fiat = $this->decimal($fiatAmount);
            if ($fiat === null) {
                throw new RuntimeException('Sell MoMo needs a fiat amount.');
            }
            $usdt = DecimalMoney::divide($fiat, $price, 6);
        } else {
            $usdt = $this->decimal($usdtAmount);
            if ($usdt === null) {
                throw new RuntimeException('Sell USDT needs a USDT amount.');
            }
            $fiat = DecimalMoney::multiply($usdt, $price, 2);
        }
        if ($fiat === null || $usdt === null) {
            throw new RuntimeException('The listing amounts could not be calculated.');
        }

        $fingerprint = hash('sha256', implode('|', [$kind, $currency, $fiat, $usdt, $price, $wallet]));
        $existing = AgentProposal::query()
            ->where('agent_key_id', $agentKeyId)
            ->where('idempotency_key', $fingerprint)
            ->where('status', 'awaiting_approval')
            ->first();
        if ($existing) {
            return $this->present($existing);
        }

        $id = (string) Str::uuid();
        $expires = now()->addMinutes(10)->utc()->toIso8601String();
        $phone = trim((string) $user->mobile_number);
        $approval = $kind === 'sell_momo'
            ? 'Approving sends a mobile-money request to '.$phone.'. Enter the PIN on that phone. The offer opens when the deposit clears.'
            : 'Approving asks MetaMask to deposit this USDT. The listing is saved after that deposit confirms.';

        $payload = [
            'id' => $id,
            'kind' => $kind,
            'status' => 'awaiting_approval',
            'moves_money' => false,
            'approvable' => true,
            'dry_run' => false,
            'user_id' => $user->id,
            'agent_key_id' => $agentKeyId,
            'idempotency_key' => $fingerprint,
            'fingerprint' => $fingerprint,
            'currency' => $currency,
            'fiat_amount' => $fiat,
            'usdt_amount' => $usdt,
            'unit_price' => $price,
            'wallet_address' => $wallet,
            'token_id' => $token->id,
            'momo_payment' => $network,
            'mobile_number' => $kind === 'sell_momo' ? $phone : null,
            'quote' => [
                'id' => $id,
                'rate' => $price,
                'expires_at' => $expires,
                'validated' => true,
                'reference_only' => true,
            ],
            'approval' => $approval,
        ];
        $payload['approval_url'] = route('agent.proposals.review', ['proposal' => $id]);

        AgentProposal::query()->create([
            'id' => $id,
            'agent_key_id' => $agentKeyId,
            'idempotency_key' => $fingerprint,
            'kind' => $kind,
            'status' => 'awaiting_approval',
            'fingerprint' => $fingerprint,
            'quote_id' => $id,
            'quote' => $payload['quote'],
            'payload' => $payload,
            'usdt_amount' => $usdt,
            'currency' => $currency,
        ]);

        return $this->present(AgentProposal::query()->findOrFail($id));
    }

    /**
     * @return array<string, mixed>
     */
    private function present(AgentProposal $proposal): array
    {
        $payload = is_array($proposal->payload) ? $proposal->payload : [];

        return [
            'ok' => true,
            'proposal_id' => $proposal->id,
            'kind' => $proposal->kind,
            'status' => 'awaiting_approval',
            'moves_money' => false,
            'currency' => $proposal->currency,
            'fiat_amount' => (string) ($payload['fiat_amount'] ?? ''),
            'usdt_amount' => (string) $proposal->usdt_amount,
            'unit_price' => (string) ($payload['unit_price'] ?? ''),
            'mobile_number' => (string) ($payload['mobile_number'] ?? ''),
            'approval_url' => (string) ($payload['approval_url'] ?? route('agent.proposals.review', ['proposal' => $proposal->id])),
        ];
    }

    private function price(string $currency, ?string $unitPrice): string
    {
        $explicit = $this->decimal($unitPrice);
        if ($explicit !== null) {
            return $explicit;
        }

        $row = $this->rates->quotes()['rates'][$currency] ?? null;
        $rate = is_array($row) && ($row['is_valid'] ?? false) ? $this->decimal((string) ($row['rate'] ?? '')) : null;
        if ($rate === null) {
            throw new RuntimeException('No valid reference rate for '.$currency.'. Give a unit price.');
        }

        return $rate;
    }

    private function decimal(?string $value): ?string
    {
        $trimmed = trim((string) $value);
        if (! preg_match('/^\d+(\.\d+)?$/', $trimmed) || ! preg_match('/[1-9]/', $trimmed)) {
            return null;
        }

        return $trimmed;
    }
}
