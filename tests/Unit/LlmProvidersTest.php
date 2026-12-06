<?php

namespace Tests\Unit;

use App\Services\Llm\DecimalMoney;
use App\Services\Llm\LlmEndpoint;
use App\Services\Llm\LlmProviders;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class LlmProvidersTest extends TestCase
{
    public function test_presets_point_at_the_public_chat_apis(): void
    {
        $this->assertSame('https://api.x.ai/v1', LlmProviders::presetBaseUrl('grok'));
        $this->assertSame('https://api.openai.com/v1', LlmProviders::presetBaseUrl('chatgpt'));
        $this->assertSame('https://api.deepseek.com', LlmProviders::presetBaseUrl('deepseek'));
        $this->assertSame(
            'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
            LlmProviders::presetBaseUrl('qwen'),
        );
        $this->assertNull(LlmProviders::presetBaseUrl('custom'));
        $this->assertNotContains('cursor', LlmProviders::ids());
        $this->assertTrue(LlmProviders::allowsModel('grok', 'grok-4.7'));
        $this->assertFalse(LlmProviders::allowsModel('grok', 'grok 4'));
    }

    public function test_a_custom_address_must_be_public_https(): void
    {
        $this->assertSame(
            'https://api.example.com/v1',
            LlmEndpoint::normalize('https://api.example.com/v1/chat/completions'),
        );
        $this->assertSame('https://1.1.1.1/v1', LlmEndpoint::normalize('https://1.1.1.1/v1'));

        foreach (['http://api.example.com', 'https://localhost/v1', 'https://127.0.0.1/v1', 'https://10.1.1.1/v1', 'https://192.168.1.8/v1'] as $url) {
            try {
                LlmEndpoint::normalize($url);
                $this->fail($url.' should be refused');
            } catch (InvalidArgumentException) {
                $this->assertTrue(true);
            }
        }
    }

    public function test_fiat_division_matches_the_pay_form(): void
    {
        $this->assertSame('47.2617', DecimalMoney::divide('1000', '21.15878196', 6));
        $this->assertSame('10.007926', DecimalMoney::divide('10', '0.99920800', 6));
        $this->assertSame('105.78', DecimalMoney::multiply('5', '21.15528205', 2));
        $this->assertNull(DecimalMoney::divide('0', '21.15', 6));
    }
}
