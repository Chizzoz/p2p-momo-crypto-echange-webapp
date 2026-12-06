<?php

namespace Tests\Unit;

use App\Services\Agent\AgentMcpConfig;
use PHPUnit\Framework\TestCase;

class AgentMcpConfigTest extends TestCase
{
    public function test_the_client_json_names_one_server_and_keeps_the_user_key(): void
    {
        $json = AgentMcpConfig::json('https://p2p.oneziko.com/', 'empiya_secret');
        $decoded = json_decode($json, true);

        $this->assertSame(['empiya'], array_keys($decoded['mcpServers']));
        $server = $decoded['mcpServers']['empiya'];
        $this->assertSame('npm', $server['command']);
        $this->assertSame(['--prefix', 'packages/empiya-agent', 'start'], $server['args']);
        $this->assertArrayNotHasKey('cwd', $server);
        $this->assertSame('https://p2p.oneziko.com', $server['env']['EMPIYA_API_BASE_URL']);
        $this->assertSame('empiya_secret', $server['env']['EMPIYA_AGENT_API_KEY']);
        $this->assertArrayNotHasKey('EMPIYA_AGENT_SERVICE_TOKEN', $server['env']);
        $this->assertArrayNotHasKey('EMPIYA_AGENT_KEYS_JSON', $server['env']);
    }
}
