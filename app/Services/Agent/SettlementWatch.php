<?php

namespace App\Services\Agent;

use App\Models\MomoTransfer;

/**
 * Read-only list of settlements the operator has not finished.
 * It does not retry them and it does not include phone numbers.
 */
class SettlementWatch
{
    /**
     * @return array{moves_money: false, calls_operator: false, count: int, stuck: list<array<string, string>>}
     */
    public function stuck(): array
    {
        $stuck = [];

        $rows = MomoTransfer::query()
            ->where('status', MomoTransfer::STATUS_COMPLETED)
            ->whereIn('purpose', [
                MomoTransfer::PURPOSE_P2P_BUY,
                MomoTransfer::PURPOSE_PAY_REDEEM,
            ])
            ->orderBy('id')
            ->get();

        foreach ($rows as $transfer) {
            $metadata = is_array($transfer->metadata) ? $transfer->metadata : [];
            $reason = StuckSettlement::reason($transfer->purpose, $transfer->status, $metadata);
            if ($reason === null) {
                continue;
            }

            $stuck[] = [
                'id' => (string) $transfer->id,
                'purpose' => (string) $transfer->purpose,
                'currency' => strtoupper((string) $transfer->currency),
                'amount' => (string) $transfer->amount,
                'reason' => $reason,
            ];
        }

        return [
            'moves_money' => false,
            'calls_operator' => false,
            'count' => count($stuck),
            'stuck' => $stuck,
        ];
    }
}
