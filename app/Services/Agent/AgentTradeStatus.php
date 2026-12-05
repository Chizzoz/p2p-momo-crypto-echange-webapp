<?php

namespace App\Services\Agent;

use App\Services\ListingCatalog;

/**
 * Combined on-chain, mobile-money, and settlement view for an agent.
 * Phone numbers are reduced to a hint. This does not change a trade.
 */
final class AgentTradeStatus
{
    /**
     * @param  array<string, mixed>  $transfer
     * @return array<string, mixed>
     */
    public static function pay(array $transfer): array
    {
        $status = strtoupper((string) ($transfer['status'] ?? ''));
        $settled = (bool) ($transfer['settled'] ?? false);
        $refunded = (bool) ($transfer['chain_refunded'] ?? false);

        return [
            'subject' => 'pay',
            'id' => (string) ($transfer['id'] ?? ''),
            'moves_money' => false,
            'on_chain' => [
                'state' => $refunded ? 'refunded' : ($settled ? 'settled' : 'not_settled'),
                'payment_id' => $transfer['payment_id'] ?? null,
            ],
            'mobile_money' => [
                'status' => $status,
                'currency' => isset($transfer['currency']) ? strtoupper((string) $transfer['currency']) : null,
                'amount' => isset($transfer['amount']) ? (string) $transfer['amount'] : null,
                'provider' => $transfer['provider'] ?? null,
                'phone_hint' => self::maskPhone(isset($transfer['phone']) ? (string) $transfer['phone'] : null),
            ],
            'settlement' => [
                'complete' => $status === 'COMPLETED' && $settled,
                'refunded' => $refunded,
                'failure_message' => $transfer['failure_message'] ?? null,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $listing
     * @param  array<string, mixed>|null  $deposit
     * @param  array<string, mixed>|null  $payout
     * @return array<string, mixed>
     */
    public static function listing(array $listing, ?array $deposit, ?array $payout): array
    {
        $status = (int) ($listing['status'] ?? -1);

        return [
            'subject' => 'listing',
            'id' => (string) ($listing['id'] ?? ''),
            'moves_money' => false,
            'on_chain' => [
                'status' => ListingCatalog::statusLabel($status),
                'status_code' => $status,
                'transaction_number' => $listing['transaction_number'] ?? null,
                'reservation_id' => $listing['reservation_id'] ?? null,
                'reserved_buyer' => $listing['reserved_buyer'] ?? null,
                'usdt_amount' => isset($listing['amount']) ? (string) $listing['amount'] : null,
                'currency' => isset($listing['currency']) ? strtoupper((string) $listing['currency']) : null,
                'unit_price' => isset($listing['unit_price']) ? (string) $listing['unit_price'] : null,
            ],
            'mobile_money' => $deposit ? [
                'id' => (string) ($deposit['id'] ?? ''),
                'direction' => $deposit['direction'] ?? null,
                'status' => isset($deposit['status']) ? strtoupper((string) $deposit['status']) : null,
                'provider' => $deposit['provider'] ?? null,
                'currency' => isset($deposit['currency']) ? strtoupper((string) $deposit['currency']) : null,
                'amount' => isset($deposit['amount']) ? (string) $deposit['amount'] : null,
            ] : null,
            'settlement' => [
                'complete' => $status === 2,
                'seller_payout_status' => isset($payout['status']) ? strtoupper((string) $payout['status']) : null,
            ],
        ];
    }

    public static function maskPhone(?string $phone): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $phone) ?? '';
        if (strlen($digits) < 4) {
            return null;
        }

        return '***'.substr($digits, -4);
    }
}
