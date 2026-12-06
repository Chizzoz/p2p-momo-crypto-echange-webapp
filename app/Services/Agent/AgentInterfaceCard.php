<?php

namespace App\Services\Agent;

/**
 * What a second agent can discover without the website UI.
 * Offers stay on the public read API. Nothing here is a payment route.
 */
final class AgentInterfaceCard
{
    /**
     * @return array<string, mixed>
     */
    public static function document(): array
    {
        return [
            'name' => 'empiya',
            'reference_only' => true,
            'moves_money' => false,
            'human_approval_required' => true,
            'offers_path' => '/api/agent/v1/offers',
            'markets_path' => '/api/agent/v1/markets',
            'contracts_path' => '/api/agent/v1/contracts',
            'mcp' => 'stdio package @empiya/agent in packages/empiya-agent',
            'tools' => [
                'get_reference_rate',
                'get_quote',
                'list_offers',
                'compare_offer_to_market',
                'validate_recipient',
                'suggest_list_price',
                'prepare_listing',
                'prepare_pay_with_usdt',
                'request_buy',
                'get_trade_status',
                'diagnose_settlements',
            ],
            'note' => 'A proposal does not move money. A logged-in person approves it in the app. This document is not an on-chain oracle.',
        ];
    }
}
