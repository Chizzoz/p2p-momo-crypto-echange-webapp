<?php

namespace App\Services\Agent;

/**
 * One stdio MCP client entry. The secret is the user's agent key, not the service token.
 */
final class AgentMcpConfig
{
    public static function json(string $baseUrl, string $token): string
    {
        $encoded = json_encode([
            'mcpServers' => [
                'empiya' => [
                    'command' => 'npm',
                    'args' => ['--prefix', 'packages/empiya-agent', 'start'],
                    'env' => [
                        'EMPIYA_API_BASE_URL' => rtrim($baseUrl, '/'),
                        'EMPIYA_AGENT_API_KEY' => $token,
                    ],
                ],
            ],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);

        return is_string($encoded) ? $encoded : '{}';
    }
}
