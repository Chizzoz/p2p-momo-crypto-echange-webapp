<?php

namespace Tests\Unit;

use App\Services\Rates\ExchangeRatePlan;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

class ExchangeRatePlanTest extends TestCase
{
    public function test_agreeing_sources_store_raw_legs_and_a_valid_composite(): void
    {
        $plan = ExchangeRatePlan::build($this->bundle('1', '1.001', '27', '27.20'), $this->pairs(), $this->now());

        $zmw = $this->line($plan, 'ZMW');
        $this->assertSame('27.00000000', $zmw['rate']);
        $this->assertFalse($zmw['degraded']);
        $this->assertNull($zmw['failure']);

        $composite = $this->observation($plan, '2:composite');
        $this->assertTrue($composite['is_valid']);
        $this->assertSame(['1:coingecko', '1:coinbase'], $composite['legs']['usdt_usd']);
        $this->assertSame(['3:open_er_api', '3:fawazahmed0'], $composite['legs']['usd_fiat']);
        $this->assertSame('1.00000000', $this->observation($plan, '1:coingecko')['rate']);
        $this->assertSame('1.00100000', $this->observation($plan, '1:coinbase')['rate']);
        $this->assertSame('27.20000000', $this->observation($plan, '3:fawazahmed0')['rate']);
        $this->assertTrue($this->observation($plan, '1:composite')['identity']);
        $this->assertSame('success', $this->runFor($plan, 'composite')['status']);
    }

    public function test_one_failed_fx_source_marks_the_composite_degraded(): void
    {
        $bundle = $this->bundle('1', '1.001', '27', '27.20');
        $bundle['fiat_tables']['fawazahmed0'] = ['error' => 'timed out'];

        $plan = ExchangeRatePlan::build($bundle, $this->pairs(), $this->now());

        $zmw = $this->line($plan, 'ZMW');
        $this->assertSame('27.00000000', $zmw['rate']);
        $this->assertTrue($zmw['degraded']);
        $this->assertFalse($this->observation($plan, '2:composite')['is_valid']);
        $this->assertSame(['3:open_er_api'], $this->observation($plan, '2:composite')['legs']['usd_fiat']);
        $this->assertNull($this->find($plan['observations'], '3:fawazahmed0'));
        $this->assertSame('failed', $this->runFor($plan, 'fawazahmed0')['status']);
        $this->assertSame(1, $this->runFor($plan, 'fawazahmed0')['pairs_failed']);
    }

    public function test_disagreeing_fiat_sources_skip_the_composite_row(): void
    {
        $plan = ExchangeRatePlan::build($this->bundle('1', '1.001', '27', '30'), $this->pairs(), $this->now());

        $zmw = $this->line($plan, 'ZMW');
        $this->assertNull($zmw['rate']);
        $this->assertStringContainsString('disagree', (string) $zmw['failure']);
        $this->assertNull($this->find($plan['observations'], '2:composite'));
        $this->assertNotNull($this->find($plan['observations'], '3:open_er_api'));
        $this->assertNotNull($this->find($plan['observations'], '3:fawazahmed0'));
        $this->assertSame('partial', $this->runFor($plan, 'composite')['status']);
        $this->assertSame('1.00000000', $this->line($plan, 'USD')['rate']);
    }

    /**
     * @param  array{lines: list<array<string, mixed>>}  $plan
     * @return array<string, mixed>
     */
    private function line(array $plan, string $currency): array
    {
        foreach ($plan['lines'] as $line) {
            if ($line['currency'] === $currency) {
                return $line;
            }
        }
        $this->fail('Missing '.$currency);

        return [];
    }

    /**
     * @param  array{observations: list<array<string, mixed>>}  $plan
     * @return array<string, mixed>
     */
    private function observation(array $plan, string $key): array
    {
        $row = $this->find($plan['observations'], $key);
        $this->assertNotNull($row, 'Missing observation '.$key);

        return $row;
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return array<string, mixed>|null
     */
    private function find(array $rows, string $key): ?array
    {
        foreach ($rows as $row) {
            if ($row['key'] === $key) {
                return $row;
            }
        }

        return null;
    }

    /**
     * @param  array{runs: list<array<string, mixed>>}  $plan
     * @return array<string, mixed>
     */
    private function runFor(array $plan, string $source): array
    {
        foreach ($plan['runs'] as $run) {
            if ($run['source_code'] === $source) {
                return $run;
            }
        }
        $this->fail('Missing run '.$source);

        return [];
    }

    /**
     * @return array<string, array{usdt_pair_id: int, usd_pair_id: int|null}>
     */
    private function pairs(): array
    {
        return [
            'USD' => ['usdt_pair_id' => 1, 'usd_pair_id' => null],
            'ZMW' => ['usdt_pair_id' => 2, 'usd_pair_id' => 3],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function bundle(string $cryptoA, string $cryptoB, string $fiatA, string $fiatB): array
    {
        $at = $this->now()->format('Y-m-d\TH:i:s.000\Z');

        return [
            'crypto' => [
                ['provider' => 'coingecko', 'value' => $cryptoA, 'observed_at' => $at],
                ['provider' => 'coinbase', 'value' => $cryptoB, 'observed_at' => $at],
            ],
            'fiat_tables' => [
                'open-er-api' => ['observed_at' => $at, 'rates' => ['ZMW' => $fiatA, 'USD' => '1']],
                'fawazahmed0' => ['observed_at' => $at, 'rates' => ['ZMW' => $fiatB, 'USD' => '1']],
            ],
        ];
    }

    private function now(): DateTimeImmutable
    {
        return new DateTimeImmutable('2026-12-05T12:00:00Z');
    }
}
