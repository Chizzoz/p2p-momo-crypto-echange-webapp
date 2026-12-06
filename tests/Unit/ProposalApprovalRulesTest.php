<?php

namespace Tests\Unit;

use App\Services\Agent\ProposalApprovalRules;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

class ProposalApprovalRulesTest extends TestCase
{
    public function test_buy_proposal_requires_the_named_buyer_wallet(): void
    {
        $payload = $this->proposal('buy_usdt', [
            'buyer_address' => '0x0000000000000000000000000000000000000001',
        ]);

        $this->assertNull(ProposalApprovalRules::rejection(
            $payload,
            '0x0000000000000000000000000000000000000001',
            new DateTimeImmutable('2026-12-05T12:00:30Z'),
        ));

        $this->assertSame(
            'Connect the buyer wallet named on this proposal before approving.',
            ProposalApprovalRules::rejection(
                $payload,
                '0x0000000000000000000000000000000000000002',
                new DateTimeImmutable('2026-12-05T12:00:30Z'),
            ),
        );
    }

    public function test_a_person_can_approve_during_the_wallet_grace_window(): void
    {
        $this->assertNull(ProposalApprovalRules::rejection(
            $this->proposal('pay_with_usdt'),
            '0x0000000000000000000000000000000000000001',
            new DateTimeImmutable('2026-12-05T12:02:00Z'),
        ));
    }

    public function test_expired_quote_cannot_be_approved_after_the_grace_window(): void
    {
        $reason = ProposalApprovalRules::rejection(
            $this->proposal('pay_with_usdt'),
            '0x0000000000000000000000000000000000000001',
            new DateTimeImmutable('2026-12-05T12:12:00Z'),
        );

        $this->assertSame(
            'The quote on this proposal has expired. Ask the agent for a new quote.',
            $reason,
        );
    }

    public function test_a_listing_proposal_requires_the_profile_wallet(): void
    {
        $payload = $this->proposal('sell_momo', [
            'wallet_address' => '0x0000000000000000000000000000000000000001',
        ]);

        $this->assertNull(ProposalApprovalRules::rejection(
            $payload,
            '0x0000000000000000000000000000000000000001',
            new DateTimeImmutable('2026-12-05T12:00:30Z'),
        ));

        $this->assertSame(
            'Connect the wallet on your profile before approving this listing.',
            ProposalApprovalRules::rejection(
                $payload,
                '0x0000000000000000000000000000000000000002',
                new DateTimeImmutable('2026-12-05T12:00:30Z'),
            ),
        );
    }

    public function test_a_proposal_cannot_approve_itself_into_a_payment(): void
    {
        $payload = $this->proposal('pay_with_usdt');
        $payload['moves_money'] = true;

        $this->assertSame(
            'This proposal is not allowed to move money by itself.',
            ProposalApprovalRules::rejection(
                $payload,
                '0x0000000000000000000000000000000000000001',
                new DateTimeImmutable('2026-12-05T12:00:30Z'),
            ),
        );
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function proposal(string $kind, array $extra = []): array
    {
        return array_merge([
            'kind' => $kind,
            'status' => 'awaiting_approval',
            'moves_money' => false,
            'approvable' => true,
            'buyer_address' => null,
            'recipient' => [
                'e164' => '+260763456789',
                'network_slug' => 'mtn-momo-zmb',
            ],
            'quote' => [
                'expires_at' => '2026-12-05T12:01:00Z',
            ],
        ], $extra);
    }
}
