<?php

namespace App\Services\Rates;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Writes one hour of pair observations. The same hour is replaced when the job runs again.
 */
final class ExchangeRateStore
{
    /**
     * @param  array{observations: list<array<string, mixed>>, runs: list<array<string, mixed>>}  $plan
     */
    public function persist(array $plan, DateTimeInterface $slot, DateTimeInterface $capturedAt): void
    {
        $sourceIds = DB::table('rate_sources')->pluck('id', 'code');
        $slotStamp = $this->stamp($slot);
        $capturedStamp = $this->stamp($capturedAt);
        $ids = [];

        foreach ($plan['observations'] as $row) {
            if ($row['source_code'] === 'composite') {
                continue;
            }
            $ids[$row['key']] = $this->upsert($row, $sourceIds, $slotStamp, null);
        }

        foreach ($plan['observations'] as $row) {
            if ($row['source_code'] !== 'composite') {
                continue;
            }
            $meta = [
                'reference_only' => true,
                'degraded' => (bool) $row['degraded'],
                'usdt_usd_rate_ids' => $this->legIds($row['legs']['usdt_usd'] ?? [], $ids),
            ];
            if ($row['identity']) {
                $meta['identity'] = true;
            } else {
                $meta['usd_fiat_rate_ids'] = $this->legIds($row['legs']['usd_fiat'] ?? [], $ids);
            }
            $this->upsert($row, $sourceIds, $slotStamp, $meta);
        }

        foreach ($plan['runs'] as $run) {
            $sourceId = $sourceIds[$run['source_code']] ?? null;
            if ($sourceId === null) {
                throw new RuntimeException('Missing rate source '.$run['source_code'].'.');
            }
            DB::table('rate_fetch_runs')->updateOrInsert(
                ['source_id' => $sourceId, 'slot' => $slotStamp],
                [
                    'status' => $run['status'],
                    'pairs_ok' => $run['pairs_ok'],
                    'pairs_failed' => $run['pairs_failed'],
                    'error' => $run['error'],
                    'started_at' => $capturedStamp,
                    'finished_at' => $capturedStamp,
                ],
            );
        }
    }

    /**
     * @param  \Illuminate\Support\Collection<string, int|string>  $sourceIds
     * @param  array<string, mixed>|null  $meta
     */
    private function upsert(array $row, $sourceIds, string $slotStamp, ?array $meta): int
    {
        $sourceId = $sourceIds[$row['source_code']] ?? null;
        if ($sourceId === null) {
            throw new RuntimeException('Missing rate source '.$row['source_code'].'.');
        }

        $key = [
            'pair_id' => $row['pair_id'],
            'source_id' => $sourceId,
            'fetched_at' => $slotStamp,
        ];
        DB::table('exchange_rates')->updateOrInsert($key, [
            'rate' => $row['rate'],
            'provider_as_of' => $this->asOf($row['provider_as_of'] ?? null),
            'is_valid' => (bool) $row['is_valid'],
            'meta' => $meta === null ? null : json_encode($meta),
        ]);

        return (int) DB::table('exchange_rates')->where($key)->value('id');
    }

    /**
     * @param  list<string>  $keys
     * @param  array<string, int>  $ids
     * @return list<int>
     */
    private function legIds(array $keys, array $ids): array
    {
        $resolved = [];
        foreach ($keys as $key) {
            if (isset($ids[$key])) {
                $resolved[] = $ids[$key];
            }
        }

        return $resolved;
    }

    private function stamp(DateTimeInterface $time): string
    {
        return DateTimeImmutable::createFromInterface($time)
            ->setTimezone(new DateTimeZone('UTC'))
            ->format('Y-m-d H:i:s');
    }

    private function asOf(?string $iso): ?string
    {
        if ($iso === null || $iso === '') {
            return null;
        }
        $time = strtotime($iso);
        if ($time === false) {
            return null;
        }

        return gmdate('Y-m-d H:i:s', $time);
    }
}
