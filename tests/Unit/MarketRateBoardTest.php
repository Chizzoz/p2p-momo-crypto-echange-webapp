<?php

namespace Tests\Unit;

use App\Services\Rates\MarketRateBoard;
use PHPUnit\Framework\TestCase;

class MarketRateBoardTest extends TestCase
{
    public function test_it_trims_stored_decimals_without_losing_the_price(): void
    {
        $this->assertSame('21.15528205', MarketRateBoard::trimRate('21.155282050000000000'));
        $this->assertSame('1.00', MarketRateBoard::trimRate('1.00000000'));
        $this->assertSame('0.999074', MarketRateBoard::trimRate('0.99907400'));
    }

    public function test_it_attaches_each_pairs_history_and_sorts_by_quote(): void
    {
        $board = MarketRateBoard::assemble(
            [
                [
                    'pair_id' => 2,
                    'base' => 'USDT',
                    'quote' => 'ZMW',
                    'quote_name' => 'Zambian Kwacha',
                    'rate' => '21.155282050000000000',
                    'fetched_at' => '2026-12-05 20:00:00',
                    'is_valid' => 1,
                ],
                [
                    'pair_id' => 9,
                    'base' => 'USDT',
                    'quote' => 'KES',
                    'quote_name' => 'Kenyan Shilling',
                    'rate' => '130.041186250000000000',
                    'fetched_at' => '2026-12-05 20:00:00',
                    'is_valid' => 0,
                ],
            ],
            [
                ['pair_id' => 2, 'rate' => '21.00000000', 'fetched_at' => '2026-12-05 19:00:00', 'is_valid' => 1],
                ['pair_id' => 2, 'rate' => '21.155282050000000000', 'fetched_at' => '2026-12-05 20:00:00', 'is_valid' => 1],
            ],
            '2026-12-05T20:21:24Z',
        );

        $this->assertSame('2026-12-05T20:21:24Z', $board['fetched_at']);
        $this->assertSame(['USDT/KES', 'USDT/ZMW'], array_column($board['pairs'], 'pair'));
        $this->assertFalse($board['pairs'][0]['is_valid']);
        $this->assertSame(
            ['2026-12-05T19:00:00Z', '2026-12-05T20:00:00Z'],
            array_column($board['pairs'][1]['series'], 'at'),
        );
        $this->assertSame('21.15528205', $board['pairs'][1]['rate']);
    }

    public function test_the_homepage_card_prefers_zmw_kes_ngn_and_ghs(): void
    {
        $quotes = ['ZMW', 'KES', 'NGN', 'GHS', 'XOF', 'TZS'];
        $pairs = array_map(fn (string $quote) => [
            'pair' => 'USDT/'.$quote,
            'quote' => $quote,
            'quote_name' => $quote,
            'rate' => '1.00',
            'is_valid' => true,
        ], $quotes);

        $highlights = MarketRateBoard::highlights($pairs);

        $this->assertSame(['ZMW', 'KES', 'NGN', 'GHS'], array_column($highlights, 'quote'));
    }

    public function test_quote_map_keeps_each_usdt_pair_and_skips_fiat_crosses(): void
    {
        $map = MarketRateBoard::quoteMap([
            ['base' => 'USDT', 'quote' => 'ZMW', 'rate' => '21.15', 'is_valid' => true],
            ['base' => 'USDT', 'quote' => 'UGX', 'rate' => '4200.00', 'is_valid' => false],
            ['base' => 'USD', 'quote' => 'ZMW', 'rate' => '21.20', 'is_valid' => true],
        ]);

        $this->assertSame([
            'ZMW' => ['rate' => '21.15', 'is_valid' => true],
            'UGX' => ['rate' => '4200.00', 'is_valid' => false],
        ], $map);
    }
}
