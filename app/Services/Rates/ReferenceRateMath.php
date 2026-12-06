<?php

namespace App\Services\Rates;

use DateTimeInterface;

/**
 * Crosses one USDT/USD leg with one USD/fiat leg.
 * The agreement, staleness, and peg rules match the agent rate engine.
 * This does not fetch anything and it does not write a row.
 */
final class ReferenceRateMath
{
    public const TOLERANCE_BPS = 150;

    public const CRYPTO_MAX_AGE_SECONDS = 300;

    public const FIAT_MAX_AGE_SECONDS = 180000;

    /**
     * @param  array{
     *     crypto: list<array{provider: string, value?: string, observed_at?: string, error?: string}>,
     *     fiat_tables: array<string, array{observed_at?: string, rates?: array<string, string>, error?: string}>
     * }  $bundle
     * @return array{
     *     fiat_per_usdt: string|null,
     *     usdt_usd: string|null,
     *     usd_fiat: string|null,
     *     as_of: string|null,
     *     validated: bool,
     *     degraded: bool,
     *     reference_only: true,
     *     sources: list<array<string, mixed>>,
     *     failure_message: string|null
     * }
     */
    public static function cross(string $currency, array $bundle, DateTimeInterface $now): array
    {
        $currency = strtoupper($currency);

        try {
            $crypto = self::chooseLeg($bundle['crypto'] ?? [], 'usdt_usd', 'USD', $now, self::CRYPTO_MAX_AGE_SECONDS);
        } catch (RateCrossException $error) {
            return self::failed($error->getMessage(), $error->reports);
        }

        $peg = self::outsidePeg($crypto['value']);
        if ($peg !== null) {
            return self::failed($peg, $crypto['reports']);
        }

        if ($currency === 'USD') {
            $observedAt = $now->format('Y-m-d\TH:i:s.000\Z');
            $fiat = [
                'value' => self::toScale('1'),
                'observed_at' => $observedAt,
                'validated' => true,
                'degraded' => false,
                'reports' => [[
                    'provider' => 'identity',
                    'kind' => 'usd_fiat',
                    'used' => true,
                    'value' => '1',
                    'observed_at' => $observedAt,
                ]],
            ];
        } else {
            try {
                $fiat = self::chooseLeg(
                    self::fiatAttempts($currency, $bundle['fiat_tables'] ?? []),
                    'usd_fiat',
                    $currency,
                    $now,
                    self::FIAT_MAX_AGE_SECONDS,
                );
            } catch (RateCrossException $error) {
                return self::failed($error->getMessage(), array_merge($crypto['reports'], $error->reports));
            }
        }

        $cross = self::multiply($crypto['value'], $fiat['value']);
        if (bccomp($cross, '0', 0) !== 1) {
            return self::failed('Cross rate rounded to zero.', array_merge($crypto['reports'], $fiat['reports']));
        }

        return [
            'fiat_per_usdt' => self::fromScale($cross),
            'usdt_usd' => self::fromScale($crypto['value']),
            'usd_fiat' => self::fromScale($fiat['value']),
            'as_of' => self::earlier($crypto['observed_at'], $fiat['observed_at']),
            'validated' => $crypto['validated'] && $fiat['validated'],
            'degraded' => $crypto['degraded'] || $fiat['degraded'],
            'reference_only' => true,
            'sources' => array_merge($crypto['reports'], $fiat['reports']),
            'failure_message' => null,
        ];
    }

    /**
     * @param  array<string, array{observed_at?: string, rates?: array<string, string>, error?: string}>  $tables
     * @return list<array{provider: string, value?: string, observed_at?: string, error?: string}>
     */
    private static function fiatAttempts(string $currency, array $tables): array
    {
        $attempts = [];
        foreach (['open-er-api', 'fawazahmed0'] as $provider) {
            $table = $tables[$provider] ?? ['error' => 'missing'];
            if (isset($table['error'])) {
                $attempts[] = ['provider' => $provider, 'error' => $table['error']];

                continue;
            }
            $rate = $table['rates'][strtoupper($currency)] ?? null;
            if ($rate === null || $rate === '') {
                $attempts[] = ['provider' => $provider, 'error' => "no {$currency} rate"];

                continue;
            }
            $attempts[] = [
                'provider' => $provider,
                'value' => $rate,
                'observed_at' => (string) ($table['observed_at'] ?? ''),
            ];
        }

        return $attempts;
    }

    /**
     * @param  list<array{provider: string, value?: string, observed_at?: string, error?: string}>  $attempts
     * @return array{value: string, observed_at: string, validated: bool, degraded: bool, reports: list<array<string, mixed>>}
     */
    private static function chooseLeg(
        array $attempts,
        string $kind,
        string $currency,
        DateTimeInterface $now,
        int $maxAgeSeconds,
    ): array {
        $reports = [];
        $usable = [];

        foreach ($attempts as $index => $attempt) {
            $provider = (string) ($attempt['provider'] ?? 'unknown');
            if (isset($attempt['error'])) {
                $reports[] = [
                    'provider' => $provider,
                    'kind' => $kind,
                    'used' => false,
                    'reason' => $attempt['error'],
                ];

                continue;
            }

            $rejection = self::reject($attempt, $now, $maxAgeSeconds);
            $reports[] = [
                'provider' => $provider,
                'kind' => $kind,
                'used' => false,
                'value' => $attempt['value'] ?? null,
                'observed_at' => $attempt['observed_at'] ?? null,
                'reason' => $rejection,
            ];
            if ($rejection === null) {
                $usable[] = [
                    'index' => $index,
                    'value' => self::toScale((string) $attempt['value']),
                    'observed_at' => (string) $attempt['observed_at'],
                ];
            }
        }

        if ($usable === []) {
            throw new RateCrossException("No usable {$kind} rate for {$currency}.", $reports);
        }

        if (count($usable) >= 2) {
            $distance = self::absoluteBps($usable[1]['value'], $usable[0]['value']);
            if (bccomp($distance, (string) self::TOLERANCE_BPS, 0) === 1) {
                $reports[$usable[0]['index']]['reason'] = 'disagreement';
                $reports[$usable[1]['index']]['reason'] = 'disagreement';
                throw new RateCrossException(
                    "{$kind} sources disagree by {$distance} bps, above the ".self::TOLERANCE_BPS.' bps limit.',
                    $reports,
                );
            }
            $reports[$usable[0]['index']]['used'] = true;
            $reports[$usable[1]['index']]['used'] = true;
            unset($reports[$usable[0]['index']]['reason'], $reports[$usable[1]['index']]['reason']);

            return [
                'value' => $usable[0]['value'],
                'observed_at' => self::earlier($usable[0]['observed_at'], $usable[1]['observed_at']),
                'validated' => true,
                'degraded' => false,
                'reports' => $reports,
            ];
        }

        $only = $usable[0];
        $reports[$only['index']]['used'] = true;
        $reports[$only['index']]['reason'] = 'failover';

        return [
            'value' => $only['value'],
            'observed_at' => $only['observed_at'],
            'validated' => false,
            'degraded' => true,
            'reports' => $reports,
        ];
    }

    /**
     * @param  array{value?: string, observed_at?: string}  $attempt
     */
    private static function reject(array $attempt, DateTimeInterface $now, int $maxAgeSeconds): ?string
    {
        try {
            $scale = self::toScale((string) ($attempt['value'] ?? ''));
        } catch (\InvalidArgumentException) {
            return 'invalid';
        }
        if (bccomp($scale, '0', 0) !== 1) {
            return 'invalid';
        }

        $observed = strtotime((string) ($attempt['observed_at'] ?? ''));
        if ($observed === false) {
            return 'stale';
        }
        $age = $now->getTimestamp() - $observed;
        if ($age > $maxAgeSeconds || $age < -60) {
            return 'stale';
        }

        return null;
    }

    /**
     * @return array{rate: string, is_valid: bool}|null
     */
    public static function normalizePrint(
        string $value,
        string $observedAt,
        DateTimeInterface $now,
        int $maxAgeSeconds,
        bool $applyPeg,
    ): ?array {
        try {
            $scale = self::toScale($value);
        } catch (\InvalidArgumentException) {
            return null;
        }
        if (bccomp($scale, '0', 0) !== 1) {
            return null;
        }

        $reason = self::reject(['value' => $value, 'observed_at' => $observedAt], $now, $maxAgeSeconds);
        $peg = $applyPeg ? self::outsidePeg($scale) : null;

        return [
            'rate' => self::fromScale($scale),
            'is_valid' => $reason === null && $peg === null,
        ];
    }

    private static function outsidePeg(string $usdtUsdScale): ?string
    {
        $min = self::toScale('0.95');
        $max = self::toScale('1.05');
        if (bccomp($usdtUsdScale, $min, 0) === -1 || bccomp($usdtUsdScale, $max, 0) === 1) {
            return 'USDT/USD '.self::fromScale($usdtUsdScale).' is outside 0.95–1.05, so no reference rate was produced.';
        }

        return null;
    }

    /**
     * @param  list<array<string, mixed>>  $sources
     * @return array{
     *     fiat_per_usdt: null,
     *     usdt_usd: null,
     *     usd_fiat: null,
     *     as_of: null,
     *     validated: false,
     *     degraded: false,
     *     reference_only: true,
     *     sources: list<array<string, mixed>>,
     *     failure_message: string
     * }
     */
    private static function failed(string $message, array $sources): array
    {
        return [
            'fiat_per_usdt' => null,
            'usdt_usd' => null,
            'usd_fiat' => null,
            'as_of' => null,
            'validated' => false,
            'degraded' => false,
            'reference_only' => true,
            'sources' => $sources,
            'failure_message' => $message,
        ];
    }

    private static function toScale(string $decimal): string
    {
        $decimal = trim($decimal);
        if (! preg_match('/^\d+(\.\d+)?$/', $decimal)) {
            throw new \InvalidArgumentException('Rate value is not a decimal');
        }

        return bcmul(bcadd($decimal, '0', 8), '100000000', 0);
    }

    private static function fromScale(string $scale): string
    {
        $negative = str_starts_with($scale, '-');
        $absolute = $negative ? substr($scale, 1) : $scale;
        $absolute = str_pad($absolute, 9, '0', STR_PAD_LEFT);
        $whole = substr($absolute, 0, -8);
        $fraction = substr($absolute, -8);

        return ($negative ? '-' : '').$whole.'.'.$fraction;
    }

    private static function multiply(string $left, string $right): string
    {
        $product = bcmul($left, $right, 0);
        $negative = str_starts_with($product, '-');
        $absolute = $negative ? substr($product, 1) : $product;
        $rounded = bcdiv(bcadd($absolute, '50000000', 0), '100000000', 0);

        return $negative ? '-'.$rounded : $rounded;
    }

    private static function absoluteBps(string $value, string $reference): string
    {
        if (bccomp($reference, '0', 0) === 0) {
            throw new \InvalidArgumentException('Reference rate is zero');
        }
        $diff = bcsub($value, $reference, 0);
        if (str_starts_with($diff, '-')) {
            $diff = substr($diff, 1);
        }

        return bcdiv(bcmul($diff, '10000', 0), $reference, 0);
    }

    private static function earlier(string $left, string $right): string
    {
        $leftTime = strtotime($left);
        $rightTime = strtotime($right);
        if ($leftTime === false) {
            return $right;
        }
        if ($rightTime === false) {
            return $left;
        }

        return $leftTime <= $rightTime ? $left : $right;
    }
}
