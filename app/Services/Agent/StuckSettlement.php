<?php

namespace App\Services\Agent;

/**
 * A transfer is stuck when mobile money has completed and the operator
 * has not finished the matching on-chain step. This does not call the operator.
 */
final class StuckSettlement
{
    /**
     * @param  array<string, mixed>  $metadata
     */
    public static function reason(string $purpose, string $status, array $metadata): ?string
    {
        if (strtoupper($status) !== 'COMPLETED') {
            return null;
        }

        if ($purpose === 'p2p_buy' && empty($metadata['released'])) {
            return 'Mobile money completed, but the listing has not been released to the buyer.';
        }

        if ($purpose === 'pay_redeem' && empty($metadata['settled']) && empty($metadata['chain_refunded'])) {
            return 'The mobile-money payout completed, but the USDT payment has not been settled on-chain.';
        }

        return null;
    }
}
