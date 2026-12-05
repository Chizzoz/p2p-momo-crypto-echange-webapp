<?php

namespace Tests\Unit;

use App\Services\Agent\AgentTradeStatus;
use PHPUnit\Framework\TestCase;

class AgentTradeStatusTest extends TestCase
{
    public function test_pay_view_joins_payout_state_and_hides_the_full_number(): void
    {
        $view = AgentTradeStatus::pay([
            'id' => 9,
            'status' => 'COMPLETED',
            'settled' => true,
            'chain_refunded' => false,
            'payment_id' => '0xabc',
            'currency' => 'zmw',
            'amount' => '270.00',
            'provider' => 'MTN_MOMO_ZMB',
            'phone' => '260763456789',
            'failure_message' => null,
        ]);

        $this->assertSame('settled', $view['on_chain']['state']);
        $this->assertSame('COMPLETED', $view['mobile_money']['status']);
        $this->assertTrue($view['settlement']['complete']);
        $this->assertSame('***6789', $view['mobile_money']['phone_hint']);
        $this->assertFalse($view['moves_money']);
    }

    public function test_listing_view_joins_the_deposit_and_the_on_chain_status(): void
    {
        $view = AgentTradeStatus::listing([
            'id' => 4,
            'status' => 1,
            'amount' => '10.000000',
            'transaction_number' => '0x11',
            'reservation_id' => '7',
            'reserved_buyer' => '0xabc',
            'currency' => 'zmw',
            'unit_price' => '27.5',
        ], [
            'id' => 3,
            'direction' => 'deposit',
            'status' => 'completed',
            'provider' => 'MTN_MOMO_ZMB',
            'currency' => 'ZMW',
            'amount' => '275.00',
        ], null);

        $this->assertSame('Processing', $view['on_chain']['status']);
        $this->assertSame('COMPLETED', $view['mobile_money']['status']);
        $this->assertFalse($view['settlement']['complete']);
        $this->assertNull($view['settlement']['seller_payout_status']);
    }
}
