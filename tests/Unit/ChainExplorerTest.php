<?php

namespace Tests\Unit;

use App\Services\ChainExplorer;
use PHPUnit\Framework\TestCase;

class ChainExplorerTest extends TestCase
{
    public function test_a_mined_transaction_hash_becomes_an_explorer_link(): void
    {
        $hash = '0xABCDEF'.str_repeat('1', 58);

        $this->assertSame(
            'https://sepolia.etherscan.io/tx/0xabcdef'.str_repeat('1', 58),
            ChainExplorer::txUrl($hash),
        );
    }

    public function test_a_custom_explorer_base_is_used(): void
    {
        $hash = '0x'.str_repeat('ab', 32);

        $this->assertSame(
            'https://etherscan.io/tx/'.$hash,
            ChainExplorer::txUrl($hash, 'https://etherscan.io/'),
        );
    }

    public function test_listing_ids_and_blank_values_are_not_links(): void
    {
        $this->assertNull(ChainExplorer::txUrl(null));
        $this->assertNull(ChainExplorer::txUrl(''));
        $this->assertNull(ChainExplorer::txUrl('0x1234'));
        $this->assertNull(ChainExplorer::txUrl('not-a-hash'));
        $this->assertNull(ChainExplorer::normalizeHash('0x'.str_repeat('g', 64)));
    }
}
