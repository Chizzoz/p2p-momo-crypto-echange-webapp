<?php

namespace Tests\Unit;

use App\Services\Agent\StuckSettlement;
use PHPUnit\Framework\TestCase;

class StuckSettlementTest extends TestCase
{
    public function test_a_completed_buy_deposit_without_release_is_stuck(): void
    {
        $this->assertNotNull(StuckSettlement::reason('p2p_buy', 'COMPLETED', []));
    }

    public function test_a_released_buy_is_not_stuck(): void
    {
        $this->assertNull(StuckSettlement::reason('p2p_buy', 'COMPLETED', ['released' => true]));
    }

    public function test_a_refunded_payout_is_not_waiting_for_settlement(): void
    {
        $this->assertNull(StuckSettlement::reason('pay_redeem', 'COMPLETED', ['chain_refunded' => true]));
    }

    public function test_a_completed_payout_without_settle_is_stuck(): void
    {
        $this->assertNotNull(StuckSettlement::reason('pay_redeem', 'COMPLETED', []));
    }

    public function test_an_in_flight_transfer_is_not_reported(): void
    {
        $this->assertNull(StuckSettlement::reason('pay_redeem', 'PENDING', []));
    }
}
