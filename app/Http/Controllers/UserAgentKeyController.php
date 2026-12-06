<?php

namespace App\Http\Controllers;

use App\Models\AgentApiKey;
use App\Models\User;
use App\Services\Agent\AgentMcpConfig;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class UserAgentKeyController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $active = AgentApiKey::query()->where('user_id', $user->id)->whereNull('revoked_at')->count();
        if ($active >= 5) {
            return back()->withErrors([
                'name' => 'Revoke an existing key before creating another. Five active keys is the limit.',
            ]);
        }

        $issued = AgentApiKey::issue($user, trim($data['name']), $this->allowlist($user));
        $baseUrl = $request->getSchemeAndHttpHost();

        return redirect()->route('profile.show')->with('agent_api_key_issued', [
            'name' => $issued['key']->name,
            'token' => $issued['token'],
            'mcp_json' => AgentMcpConfig::json($baseUrl, $issued['token']),
        ]);
    }

    public function destroy(Request $request, AgentApiKey $agentApiKey): RedirectResponse
    {
        abort_unless($agentApiKey->user_id === $request->user()?->id, 404);
        if ($agentApiKey->revoked_at === null) {
            $agentApiKey->forceFill(['revoked_at' => now()])->save();
        }

        $request->session()->forget('agent_api_key_issued');

        return redirect()->route('profile.show');
    }

    /**
     * @return list<string>
     */
    private function allowlist(User $user): array
    {
        $digits = preg_replace('/\D/', '', (string) $user->mobile_number) ?? '';
        if (strlen($digits) < 10) {
            return [];
        }

        return ['+'.$digits];
    }
}
