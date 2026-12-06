<?php

namespace App\Services\Llm;

/**
 * Half-up decimal division for fiat-to-USDT suggestions.
 * Matches the form helper: (numerator * 10^(denScale+scale) + den/2) / den.
 */
final class DecimalMoney
{
    public static function divide(string $numerator, string $denominator, int $scale): ?string
    {
        $left = self::scaled($numerator);
        $right = self::scaled($denominator);
        if ($left === null || $right === null || $scale < 0 || bccomp($right['int'], '0', 0) !== 1) {
            return null;
        }

        $num = bcmul($left['int'], bcpow('10', (string) ($right['scale'] + $scale), 0), 0);
        $den = bcmul($right['int'], bcpow('10', (string) $left['scale'], 0), 0);
        $rounded = bcdiv(bcadd($num, bcdiv($den, '2', 0), 0), $den, 0);
        $formatted = self::format($rounded, $scale);

        return preg_match('/[1-9]/', $formatted) ? $formatted : null;
    }

    public static function multiply(string $leftValue, string $rightValue, int $scale): ?string
    {
        $left = self::scaled($leftValue);
        $right = self::scaled($rightValue);
        if ($left === null || $right === null || $scale < 0) {
            return null;
        }

        $product = bcmul($left['int'], $right['int'], 0);
        $productScale = $left['scale'] + $right['scale'];
        if ($productScale > $scale) {
            $factor = bcpow('10', (string) ($productScale - $scale), 0);
            $product = bcdiv(bcadd($product, bcdiv($factor, '2', 0), 0), $factor, 0);
        } elseif ($productScale < $scale) {
            $product = bcmul($product, bcpow('10', (string) ($scale - $productScale), 0), 0);
        }

        $formatted = self::format($product, $scale);

        return preg_match('/[1-9]/', $formatted) ? $formatted : null;
    }

    /**
     * @return array{int: string, scale: int}|null
     */
    private static function scaled(string $value): ?array
    {
        $trimmed = trim($value);
        if (! preg_match('/^\d+(\.\d+)?$/', $trimmed) || ! preg_match('/[1-9]/', $trimmed)) {
            return null;
        }

        [$whole, $fraction] = array_pad(explode('.', $trimmed, 2), 2, '');
        $digits = ltrim($whole.$fraction, '0');

        return [
            'int' => $digits === '' ? '0' : $digits,
            'scale' => strlen($fraction),
        ];
    }

    private static function format(string $integer, int $scale): string
    {
        if ($scale === 0) {
            return $integer;
        }

        $negative = str_starts_with($integer, '-');
        $digits = ltrim($integer, '-');
        $digits = str_pad($digits, $scale + 1, '0', STR_PAD_LEFT);
        $whole = substr($digits, 0, -$scale);
        $fraction = rtrim(substr($digits, -$scale), '0');
        $text = $fraction === '' ? $whole : $whole.'.'.$fraction;

        return $negative ? '-'.$text : $text;
    }
}
