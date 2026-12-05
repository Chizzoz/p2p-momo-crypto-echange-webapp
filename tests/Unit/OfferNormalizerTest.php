<?php

namespace Tests\Unit;

use App\Services\Agent\OfferNormalizer;
use PHPUnit\Framework\TestCase;

class OfferNormalizerTest extends TestCase
{
    public function test_sell_usdt_row_uses_amount_times_unit_price(): void
    {
        $offer = OfferNormalizer::sellUsdt((object) [
            'listing_id' => 12,
            'amount' => '10.000000',
            'price' => '27.500000',
            'currency' => 'zmw',
            'eth_address' => '0xabc',
        ]);

        $this->assertSame('sell_usdt', $offer['kind']);
        $this->assertSame('12', $offer['id']);
        $this->assertSame('ZMW', $offer['currency']);
        $this->assertSame('10.000000', $offer['usdt_amount']);
        $this->assertSame('275.00', $offer['fiat_amount']);
        $this->assertSame('27.500000', $offer['unit_price']);
        $this->assertSame('0xabc', $offer['seller_address']);
    }

    public function test_sell_momo_row_keeps_the_stored_amounts(): void
    {
        $offer = OfferNormalizer::sellMomo((object) [
            'id' => 4,
            'currency' => 'ZMW',
            'usdt_amount' => '20.000000',
            'fiat_amount' => '540.00',
            'unit_price' => '27.000000',
            'status' => 'open',
        ]);

        $this->assertSame('sell_momo', $offer['kind']);
        $this->assertSame('540.00', $offer['fiat_amount']);
        $this->assertSame('open', $offer['status']);
    }
}
