<?php

namespace App\Services\Rates;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Latest composite reference prices and a short history for the public page.
 * Returns an empty board when the rate tables are not migrated yet.
 */
final class MarketRateBoard
{
    /**
     * @return array{
     *     fetched_at: string|null,
     *     count: int,
     *     quotes: list<array{pair: string, quote: string, quote_name: string, rate: string, is_valid: bool}>
     * }
     */
    public function summary(): array
    {
        $board = $this->load(false);

        return [
            'fetched_at' => $board['fetched_at'],
            'count' => count($board['pairs']),
            'quotes' => self::highlights($board['pairs']),
        ];
    }

    public function board(): array
    {
        return $this->load(true);
    }

    /**
     * Latest USDT composite per fiat code, for listing and pay forms.
     *
     * @return array{fetched_at: string|null, rates: array<string, array{rate: string, is_valid: bool}>}
     */
    public function quotes(): array
    {
        $board = $this->load(false);

        return [
            'fetched_at' => $board['fetched_at'],
            'rates' => self::quoteMap($board['pairs']),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $pairs
     * @return array<string, array{rate: string, is_valid: bool}>
     */
    public static function quoteMap(array $pairs): array
    {
        $rates = [];
        foreach ($pairs as $pair) {
            if (strtoupper((string) ($pair['base'] ?? '')) !== 'USDT') {
                continue;
            }
            $quote = strtoupper((string) ($pair['quote'] ?? ''));
            if ($quote === '') {
                continue;
            }
            $rates[$quote] = [
                'rate' => (string) $pair['rate'],
                'is_valid' => (bool) $pair['is_valid'],
            ];
        }

        return $rates;
    }

    /**
     * @param  list<array<string, mixed>>  $pairs
     * @return list<array{pair: string, quote: string, quote_name: string, rate: string, is_valid: bool}>
     */
    public static function highlights(array $pairs, int $limit = 4): array
    {
        $byQuote = [];
        foreach ($pairs as $pair) {
            $byQuote[$pair['quote']] = $pair;
        }

        $picked = [];
        foreach (['ZMW', 'KES', 'NGN', 'GHS'] as $quote) {
            if (! isset($byQuote[$quote])) {
                continue;
            }
            $picked[] = $byQuote[$quote];
            unset($byQuote[$quote]);
        }
        foreach ($byQuote as $pair) {
            if (count($picked) >= $limit) {
                break;
            }
            $picked[] = $pair;
        }

        return array_map(fn (array $pair) => [
            'pair' => $pair['pair'],
            'quote' => $pair['quote'],
            'quote_name' => $pair['quote_name'],
            'rate' => $pair['rate'],
            'is_valid' => $pair['is_valid'],
        ], array_slice($picked, 0, $limit));
    }

    /**
     * @return array{fetched_at: string|null, pairs: list<array<string, mixed>>}
     */
    private function load(bool $withHistory): array
    {
        if (! Schema::hasTable('exchange_rates')
            || ! Schema::hasTable('rate_sources')
            || ! Schema::hasTable('currency_pairs')
            || ! Schema::hasTable('tokens')
            || ! Schema::hasTable('currencies')) {
            return ['fetched_at' => null, 'pairs' => []];
        }

        $sourceId = DB::table('rate_sources')->where('code', 'composite')->value('id');
        if ($sourceId === null) {
            return ['fetched_at' => null, 'pairs' => []];
        }

        $latestAt = DB::table('exchange_rates')
            ->select('pair_id', DB::raw('MAX(fetched_at) as fetched_at'))
            ->where('source_id', $sourceId)
            ->groupBy('pair_id');

        $latest = DB::table('exchange_rates as e')
            ->joinSub($latestAt, 'latest', function ($join) {
                $join->on('latest.pair_id', '=', 'e.pair_id')
                    ->on('latest.fetched_at', '=', 'e.fetched_at');
            })
            ->join('currency_pairs as p', 'p.id', '=', 'e.pair_id')
            ->join('tokens as t', 't.id', '=', 'p.base_token_id')
            ->join('currencies as q', 'q.id', '=', 'p.quote_currency_id')
            ->where('e.source_id', $sourceId)
            ->whereNotNull('p.base_token_id')
            ->get([
                'e.pair_id',
                't.symbol as base',
                'q.code as quote',
                'q.currency as quote_name',
                'e.rate',
                'e.fetched_at',
                'e.is_valid',
            ]);

        $history = collect();
        if ($withHistory) {
            $ranked = DB::table('exchange_rates')
                ->select('pair_id', 'rate', 'fetched_at', 'is_valid')
                ->selectRaw('ROW_NUMBER() OVER (PARTITION BY pair_id ORDER BY fetched_at DESC) as rn')
                ->where('source_id', $sourceId);
            $history = DB::query()
                ->fromSub($ranked, 'ranked')
                ->where('rn', '<=', 336)
                ->get(['pair_id', 'rate', 'fetched_at', 'is_valid']);
        }

        $fetchedAt = Schema::hasTable('rate_fetch_runs')
            ? DB::table('rate_fetch_runs')->max('finished_at')
            : null;
        $fetchedAt ??= DB::table('exchange_rates')->where('source_id', $sourceId)->max('fetched_at');

        return self::assemble(
            $latest->map(fn ($row) => (array) $row)->all(),
            $history->map(fn ($row) => (array) $row)->all(),
            $fetchedAt === null ? null : self::iso((string) $fetchedAt),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $latest
     * @param  list<array<string, mixed>>  $history
     * @return array{fetched_at: string|null, pairs: list<array<string, mixed>>}
     */
    public static function assemble(array $latest, array $history, ?string $fetchedAt): array
    {
        $series = [];
        foreach ($history as $point) {
            $pairId = (string) $point['pair_id'];
            $series[$pairId][] = [
                'at' => self::iso((string) $point['fetched_at']),
                'rate' => self::trimRate((string) $point['rate']),
                'is_valid' => (bool) $point['is_valid'],
            ];
        }
        foreach ($series as &$points) {
            usort($points, fn (array $left, array $right) => strcmp($left['at'], $right['at']));
        }
        unset($points);

        $pairs = [];
        foreach ($latest as $row) {
            $pairId = (string) $row['pair_id'];
            $base = strtoupper((string) $row['base']);
            $quote = strtoupper((string) $row['quote']);
            $pairs[] = [
                'pair' => $base.'/'.$quote,
                'base' => $base,
                'quote' => $quote,
                'quote_name' => (string) $row['quote_name'],
                'rate' => self::trimRate((string) $row['rate']),
                'fetched_at' => self::iso((string) $row['fetched_at']),
                'is_valid' => (bool) $row['is_valid'],
                'series' => $series[$pairId] ?? [],
            ];
        }

        usort($pairs, fn (array $left, array $right) => strcmp($left['quote'], $right['quote']));

        return [
            'fetched_at' => $fetchedAt,
            'pairs' => $pairs,
        ];
    }

    public static function trimRate(string $rate): string
    {
        $rate = trim($rate);
        if (! str_contains($rate, '.')) {
            return $rate.'.00';
        }

        $trimmed = rtrim(rtrim($rate, '0'), '.');
        if (! str_contains($trimmed, '.')) {
            return $trimmed.'.00';
        }

        $fraction = explode('.', $trimmed, 2)[1];
        if (strlen($fraction) < 2) {
            return $trimmed.str_repeat('0', 2 - strlen($fraction));
        }

        return $trimmed;
    }

    private static function iso(string $stamp): string
    {
        $stamp = trim($stamp);
        if (str_ends_with($stamp, 'Z') || str_contains($stamp, '+')) {
            $time = strtotime($stamp);

            return $time === false ? $stamp : gmdate('Y-m-d\TH:i:s\Z', $time);
        }

        $date = \DateTimeImmutable::createFromFormat(
            'Y-m-d H:i:s',
            substr($stamp, 0, 19),
            new \DateTimeZone('UTC'),
        );
        if ($date === false) {
            return $stamp;
        }

        return $date->format('Y-m-d\TH:i:s\Z');
    }
}
