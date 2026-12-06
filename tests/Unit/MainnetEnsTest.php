<?php

namespace Tests\Unit;

use App\Services\Ens\MainnetEns;
use PHPUnit\Framework\TestCase;

class MainnetEnsTest extends TestCase
{
    public function test_a_mainnet_name_encodes_the_universal_resolver_call(): void
    {
        $this->assertSame(
            '0xee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a53475835',
            MainnetEns::namehash('vitalik.eth'),
        );
        $this->assertSame(
            '0x9061b92300000000000000000000000000000000000000000000000000000000000000400000000000000000000000000000000000000000000000000000000000000080000000000000000000000000000000000000000000000000000000000000000d07766974616c696b03657468000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000243b3b57deee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a5347583500000000000000000000000000000000000000000000000000000000',
            MainnetEns::calldata('vitalik.eth'),
        );
    }

    public function test_an_address_is_read_from_the_resolver_result(): void
    {
        $word = str_repeat('0', 24).'d8da6bf26964af9d7eed9e03e53415d37aa96045';
        $hex = '0x'
            .str_pad('40', 64, '0', STR_PAD_LEFT)
            .str_repeat('0', 64)
            .str_pad('20', 64, '0', STR_PAD_LEFT)
            .$word;

        $this->assertSame(
            '0xd8da6bf26964af9d7eed9e03e53415d37aa96045',
            MainnetEns::addressFromResult($hex),
        );
        $this->assertNull(MainnetEns::addressFromResult('0x'));
        $this->assertNull(MainnetEns::normalize('not a name'));
        $this->assertSame('vitalik.eth', MainnetEns::normalize(' Vitalik.eth '));
    }
}
