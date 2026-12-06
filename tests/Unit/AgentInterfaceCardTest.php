<?php

namespace Tests\Unit;

use App\Services\Agent\AgentInterfaceCard;
use PHPUnit\Framework\TestCase;

class AgentInterfaceCardTest extends TestCase
{
    public function test_the_card_does_not_offer_a_way_to_move_money(): void
    {
        $card = AgentInterfaceCard::document();

        $this->assertFalse($card['moves_money']);
        $this->assertTrue($card['human_approval_required']);
        $this->assertTrue($card['reference_only']);
        $this->assertContains('list_offers', $card['tools']);
        $this->assertContains('suggest_list_price', $card['tools']);
        $this->assertContains('prepare_listing', $card['tools']);
        $this->assertStringStartsWith('/api/agent/v1/', $card['offers_path']);
    }
}
