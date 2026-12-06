<?php

namespace App\Services\Rates;

use DateTimeInterface;

/**
 * Turns one fetch bundle into pair observations and per-source run records.
 * Composite rows name the raw leg keys they were crossed from. Nothing is written here.
 */
final class ExchangeRatePlan
{
    /**
     * @param  array{
     *     crypto?: list<array{provider?: string, value?: string, observed_at?: string, error?: string}>,
     *     fiat_tables?: array<string, array{observed_at?: string, rates?: array<string, string>, error?: string}>
     * }  $bundle
     * @param  array<string, array{usdt_pair_id: int, usd_pair_id: int|null}>  $pairs
     * @return array{
     *     observations: list<array<string, mixed>>,
     *     runs: list<array{source_code: string, status: string, pairs_ok: int, pairs_failed: int, error: string|null}>,
     *     lines: list<array{currency: string, rate: string|null, degraded: bool, failure: string|null}>
     * }
     */
    public static function build(array $bundle, array $pairs, DateTimeInterface $now): array
    {
        if (! isset($pairs['USD']['usdt_pair_id'])) {
            throw new \InvalidArgumentException('The USDT/USD pair is required.');
        }

        $usdPairId = (int) $pairs['USD']['usdt_pair_id'];
        $observations = [];
        $runs = [];

        foreach ($bundle['crypto'] ?? [] as $attempt) {
            $source = self::sourceCode((string) ($attempt['provider'] ?? ''));
            if ($source === null) {
                continue;
            }
            if (isset($attempt['error'])) {
                $runs[] = self::run($source, 0, 1, (string) $attempt['error']);

                continue;
            }
            $print = ReferenceRateMath::normalizePrint(
                (string) ($attempt['value'] ?? ''),
                (string) ($attempt['observed_at'] ?? ''),
                $now,
                ReferenceRateMath::CRYPTO_MAX_AGE_SECONDS,
                true,
            );
            if ($print === null) {
                $runs[] = self::run($source, 0, 1, 'Coin price was not a positive decimal.');

                continue;
            }
            $observations[] = self::observation(
                $usdPairId,
                $source,
                $print['rate'],
                $attempt['observed_at'] ?? null,
                $print['is_valid'],
            );
            $runs[] = self::run($source, 1, 0, null);
        }

        $fxQuotes = array_values(array_filter(
            array_keys($pairs),
            fn (string $code) => $code !== 'USD',
        ));

        foreach (['open-er-api' => 'open_er_api', 'fawazahmed0' => 'fawazahmed0'] as $provider => $source) {
            $table = $bundle['fiat_tables'][$provider] ?? ['error' => 'missing'];
            if (isset($table['error'])) {
                $runs[] = self::run($source, 0, count($fxQuotes), (string) $table['error']);

                continue;
            }
            $ok = 0;
            $failed = 0;
            $errors = [];
            foreach ($fxQuotes as $code) {
                $pairId = $pairs[$code]['usd_pair_id'] ?? null;
                $raw = $table['rates'][$code] ?? null;
                if ($pairId === null || $raw === null || $raw === '') {
                    $failed++;
                    $errors[] = "no {$code} rate";

                    continue;
                }
                $print = ReferenceRateMath::normalizePrint(
                    (string) $raw,
                    (string) ($table['observed_at'] ?? ''),
                    $now,
                    ReferenceRateMath::FIAT_MAX_AGE_SECONDS,
                    false,
                );
                if ($print === null) {
                    $failed++;
                    $errors[] = "invalid {$code} rate";

                    continue;
                }
                $observations[] = self::observation(
                    (int) $pairId,
                    $source,
                    $print['rate'],
                    $table['observed_at'] ?? null,
                    $print['is_valid'],
                );
                $ok++;
            }
            $runs[] = self::run($source, $ok, $failed, $errors === [] ? null : implode(' | ', array_unique($errors)));
        }

        $lines = [];
        $compositeOk = 0;
        $compositeFailed = 0;
        $compositeErrors = [];
        foreach ($pairs as $code => $ids) {
            $row = ReferenceRateMath::cross($code, $bundle, $now);
            if ($row['fiat_per_usdt'] === null) {
                $compositeFailed++;
                $compositeErrors[] = $code.': '.$row['failure_message'];
                $lines[] = [
                    'currency' => $code,
                    'rate' => null,
                    'degraded' => false,
                    'failure' => $row['failure_message'],
                ];

                continue;
            }

            $legs = ['usdt_usd' => [], 'usd_fiat' => []];
            foreach ($row['sources'] as $source) {
                if (empty($source['used'])) {
                    continue;
                }
                $sourceCode = self::sourceCode((string) ($source['provider'] ?? ''));
                if ($sourceCode === null) {
                    continue;
                }
                if ($source['kind'] === 'usdt_usd') {
                    $legs['usdt_usd'][] = $usdPairId.':'.$sourceCode;
                } elseif ($ids['usd_pair_id'] !== null) {
                    $legs['usd_fiat'][] = ((int) $ids['usd_pair_id']).':'.$sourceCode;
                }
            }

            $observations[] = self::observation(
                (int) $ids['usdt_pair_id'],
                'composite',
                $row['fiat_per_usdt'],
                $row['as_of'],
                $row['validated'],
                $row['degraded'],
                $code === 'USD',
                $legs,
            );
            $compositeOk++;
            $lines[] = [
                'currency' => $code,
                'rate' => $row['fiat_per_usdt'],
                'degraded' => $row['degraded'],
                'failure' => null,
            ];
        }
        $runs[] = self::run(
            'composite',
            $compositeOk,
            $compositeFailed,
            $compositeErrors === [] ? null : implode(' | ', $compositeErrors),
        );

        return [
            'observations' => $observations,
            'runs' => $runs,
            'lines' => $lines,
        ];
    }

    private static function sourceCode(string $provider): ?string
    {
        return [
            'coingecko' => 'coingecko',
            'coinbase' => 'coinbase',
            'open-er-api' => 'open_er_api',
            'fawazahmed0' => 'fawazahmed0',
        ][$provider] ?? null;
    }

    /**
     * @param  array{usdt_usd: list<string>, usd_fiat: list<string>}  $legs
     * @return array<string, mixed>
     */
    private static function observation(
        int $pairId,
        string $sourceCode,
        string $rate,
        ?string $observedAt,
        bool $isValid,
        bool $degraded = false,
        bool $identity = false,
        array $legs = ['usdt_usd' => [], 'usd_fiat' => []],
    ): array {
        return [
            'key' => $pairId.':'.$sourceCode,
            'pair_id' => $pairId,
            'source_code' => $sourceCode,
            'rate' => $rate,
            'provider_as_of' => $observedAt,
            'is_valid' => $isValid,
            'degraded' => $degraded,
            'identity' => $identity,
            'legs' => $legs,
        ];
    }

    /**
     * @return array{source_code: string, status: string, pairs_ok: int, pairs_failed: int, error: string|null}
     */
    private static function run(string $source, int $ok, int $failed, ?string $error): array
    {
        $status = $failed === 0 ? 'success' : ($ok === 0 ? 'failed' : 'partial');

        return [
            'source_code' => $source,
            'status' => $status,
            'pairs_ok' => $ok,
            'pairs_failed' => $failed,
            'error' => $error === null ? null : substr($error, 0, 2000),
        ];
    }
}
