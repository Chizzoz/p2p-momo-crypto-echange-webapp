<?php

namespace App\Services\Agent;

use DateTimeInterface;

/**
 * Decides whether a logged-in wallet may approve an agent proposal.
 * Approval is still required before any payout or buy request is created.
 */
final class ProposalApprovalRules
{
    /**
     * Wallet confirmation often takes longer than the quote TTL.
     * A person can still approve until this long after expires_at.
     */
    public const GRACE_SECONDS = 600;

    /**
     * @param  array<string, mixed>  $payload
     */
    public static function rejection(array $payload, ?string $approverAddress, DateTimeInterface $now): ?string
    {
        if (($payload['moves_money'] ?? true) !== false) {
            return 'This proposal is not allowed to move money by itself.';
        }

        if (($payload['approvable'] ?? false) !== true) {
            $blocked = $payload['blocked_reason'] ?? null;

            return is_string($blocked) && $blocked !== ''
                ? $blocked
                : 'This proposal is not approvable.';
        }

        if ((string) ($payload['status'] ?? '') !== 'awaiting_approval') {
            return 'This proposal is not awaiting approval.';
        }

        $expiresAt = strtotime((string) ($payload['quote']['expires_at'] ?? ''));
        if ($expiresAt === false || $now->getTimestamp() > $expiresAt + self::GRACE_SECONDS) {
            return 'The quote on this proposal has expired. Ask the agent for a new quote.';
        }

        $approver = strtolower(trim((string) $approverAddress));
        $kind = (string) ($payload['kind'] ?? '');

        if ($kind === 'buy_usdt') {
            $buyer = strtolower(trim((string) ($payload['buyer_address'] ?? '')));
            if ($buyer === '' || $approver === '' || $buyer !== $approver) {
                return 'Connect the buyer wallet named on this proposal before approving.';
            }

            return null;
        }

        if ($kind === 'sell_momo' || $kind === 'sell_usdt') {
            $wallet = strtolower(trim((string) ($payload['wallet_address'] ?? '')));
            if ($wallet === '' || $approver === '' || $wallet !== $approver) {
                return 'Connect the wallet on your profile before approving this listing.';
            }

            return null;
        }

        if ($kind === 'pay_with_usdt') {
            $slug = (string) ($payload['recipient']['network_slug'] ?? '');
            $phone = (string) ($payload['recipient']['e164'] ?? '');
            if ($slug === '' || $phone === '') {
                return 'This payout proposal has no ready recipient.';
            }
            if ($approver === '') {
                return 'Connect the wallet that will lock the USDT.';
            }

            return null;
        }

        return 'Unknown proposal kind.';
    }
}
