<?php

namespace App\Services\Llm;

/**
 * OpenAI-compatible chat providers a person can connect with their own key.
 * Cursor has no public chat endpoint this app can call, so it is not listed.
 */
final class LlmProviders
{
    /**
     * @var array<string, array{label: string, base_url: string|null, models: list<array{id: string, label: string}>}>
     */
    public const ALL = [
        'grok' => [
            'label' => 'Grok',
            'base_url' => 'https://api.x.ai/v1',
            'models' => [
                ['id' => 'grok-4.7', 'label' => 'Grok 4.7'],
                ['id' => 'grok-4.6', 'label' => 'Grok 4.6'],
                ['id' => 'grok-4.5', 'label' => 'Grok 4.5'],
                ['id' => 'grok-4.3', 'label' => 'Grok 4.3'],
            ],
        ],
        'chatgpt' => [
            'label' => 'ChatGPT',
            'base_url' => 'https://api.openai.com/v1',
            'models' => [
                ['id' => 'gpt-6.2-astra', 'label' => 'GPT-6.2 Astra'],
                ['id' => 'gpt-6.2-sol', 'label' => 'GPT-6.2 Sol'],
                ['id' => 'gpt-6-luna', 'label' => 'GPT-6 Luna'],
            ],
        ],
        'deepseek' => [
            'label' => 'DeepSeek',
            'base_url' => 'https://api.deepseek.com',
            'models' => [
                ['id' => 'deepseek-flash', 'label' => 'DeepSeek Flash'],
                ['id' => 'deepseek-v4-pro', 'label' => 'DeepSeek V4 Pro'],
            ],
        ],
        'qwen' => [
            'label' => 'Qwen',
            'base_url' => 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
            'models' => [
                ['id' => 'qwen-flash', 'label' => 'Qwen Flash'],
                ['id' => 'qwen-plus', 'label' => 'Qwen Plus'],
                ['id' => 'qwen-max', 'label' => 'Qwen Max'],
            ],
        ],
        'custom' => [
            'label' => 'Other (OpenAI-compatible)',
            'base_url' => null,
            'models' => [],
        ],
    ];

    /**
     * @return list<string>
     */
    public static function ids(): array
    {
        return array_keys(self::ALL);
    }

    public static function label(string $provider): string
    {
        return self::ALL[$provider]['label'] ?? $provider;
    }

    public static function presetBaseUrl(string $provider): ?string
    {
        return self::ALL[$provider]['base_url'] ?? null;
    }

    /**
     * @return list<array{id: string, label: string, models: list<array{id: string, label: string}>, needs_base_url: bool}>
     */
    public static function catalog(): array
    {
        $catalog = [];
        foreach (self::ALL as $id => $row) {
            $catalog[] = [
                'id' => $id,
                'label' => $row['label'],
                'models' => $row['models'],
                'needs_base_url' => $row['base_url'] === null,
            ];
        }

        return $catalog;
    }

    public static function allowsModel(string $provider, string $model): bool
    {
        if (! isset(self::ALL[$provider]) || ! preg_match('/^[A-Za-z0-9._:-]{1,80}$/', $model)) {
            return false;
        }

        return true;
    }
}
