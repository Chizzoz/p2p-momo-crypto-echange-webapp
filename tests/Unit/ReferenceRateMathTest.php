<?php

namespace Tests\Unit;

use App\Services\Rates\ReferenceRateMath;
use App\Support\PawapayCountries;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

class ReferenceRateMathTest extends TestCase
{
    public function test_the_fees_page_markets_are_twenty_four_countries(): void
    {
        $this->assertCount(24, PawapayCountries::COUNTRIES);
        $this->assertSame(
            ['CDF', 'ETB', 'GHS', 'KES', 'LRD', 'LSL', 'MWK', 'MZN', 'NGN', 'RWF', 'SLE', 'SSP', 'TZS', 'UGX', 'USD', 'XAF', 'XOF', 'ZMW'],
            PawapayCountries::currencyCodes(),
        );
    }

    public function test_agreeing_sources_cross_into_fiat_per_usdt(): void
    {
        $row = ReferenceRateMath::cross('ZMW', $this->bundle('1', '1.001', '27', '27.20'), $this->now());

        $this->assertNull($row['failure_message']);
        $this->assertSame('27.00000000', $row['fiat_per_usdt']);
        $this->assertTrue($row['validated']);
        $this->assertFalse($row['degraded']);
        $this->assertTrue($row['reference_only']);
    }

    public function test_sources_that_disagree_are_stored_as_a_failure(): void
    {
        $row = ReferenceRateMath::cross('ZMW', $this->bundle('1', '1.001', '27', '30'), $this->now());

        $this->assertNull($row['fiat_per_usdt']);
        $this->assertStringContainsString('disagree', (string) $row['failure_message']);
    }

    public function test_one_surviving_fiat_source_is_degraded_and_still_priced(): void
    {
        $bundle = $this->bundle('1', '1.001', '27', '27.20');
        $bundle['fiat_tables']['fawazahmed0'] = ['error' => 'down'];

        $row = ReferenceRateMath::cross('ZMW', $bundle, $this->now());

        $this->assertSame('27.00000000', $row['fiat_per_usdt']);
        $this->assertTrue($row['degraded']);
        $this->assertFalse($row['validated']);
    }

    public function test_usdt_outside_the_peg_band_is_rejected(): void
    {
        $row = ReferenceRateMath::cross('ZMW', $this->bundle('1.20', '1.201', '27', '27.20'), $this->now());

        $this->assertNull($row['fiat_per_usdt']);
        $this->assertStringContainsString('0.95', (string) $row['failure_message']);
    }

    public function test_usd_uses_an_identity_fx_leg(): void
    {
        $row = ReferenceRateMath::cross('USD', $this->bundle('1', '1.001', '27', '27.20'), $this->now());

        $this->assertSame('1.00000000', $row['fiat_per_usdt']);
        $this->assertSame('1.00000000', $row['usd_fiat']);
        $this->assertTrue($row['validated']);
    }

    /**
     * @return array{
     *     crypto: list<array{provider: string, value: string, observed_at: string}>,
     *     fiat_tables: array<string, array{observed_at: string, rates: array<string, string>}>
     * }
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
                'open-er-api' => ['observed_at' => $at, 'rates' => ['ZMW' => $fiatA]],
                'fawazahmed0' => ['observed_at' => $at, 'rates' => ['ZMW' => $fiatB]],
            ],
        ];
    }

    private function now(): DateTimeImmutable
    {
        return new DateTimeImmutable('2026-12-05T12:00:00Z');
    }
}
