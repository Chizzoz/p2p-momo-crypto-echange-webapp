<?php

namespace App\Services\Agent;

/**
 * Shapes public listing rows for the agent read API.
 * Amounts are display values. Pricing for an agent quote comes from the rate service, not from here.
 */
final class OfferNormalizer
{
    /**
     * @return array<string, mixed>
     */
    public static function sellUsdt(object $row): array
    {
        $usdt = self::money((string) ($row->amount ?? '0'), 6);
        $unit = self::money((string) ($row->price ?? '0'), 6);

        return [
            'kind' => 'sell_usdt',
            'id' => (string) $row->listing_id,
            'currency' => strtoupper((string) ($row->currency ?? '')),
            'usdt_amount' => $usdt,
            'fiat_amount' => self::multiply($usdt, $unit, 2),
            'unit_price' => $unit,
            'status' => 'open',
            'seller_address' => $row->eth_address ?? null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function sellMomo(object $order): array
    {
        return [
            'kind' => 'sell_momo',
            'id' => (string) $order->id,
            'currency' => strtoupper((string) ($order->currency ?? '')),
            'usdt_amount' => self::money((string) ($order->usdt_amount ?? '0'), 6),
            'fiat_amount' => self::money((string) ($order->fiat_amount ?? '0'), 2),
            'unit_price' => self::money((string) ($order->unit_price ?? '0'), 6),
            'status' => (string) ($order->status ?? ''),
            'seller_address' => null,
        ];
    }

    private static function money(string $value, int $places): string
    {
        $trimmed = trim($value);
        if (! preg_match('/^\d+(\.\d+)?$/', $trimmed)) {
            return number_format(0, $places, '.', '');
        }

        return number_format((float) $trimmed, $places, '.', '');
    }

    private static function multiply(string $left, string $right, int $places): string
    {
        return number_format(((float) $left) * ((float) $right), $places, '.', '');
    }
}
