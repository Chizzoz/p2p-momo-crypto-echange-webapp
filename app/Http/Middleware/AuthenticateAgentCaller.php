<?php

namespace App\Http\Middleware;

use App\Models\AgentApiKey;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Accepts the operator service token or a profile agent key.
 * Stuck-settlement reads stay on the service token alone.
 */
class AuthenticateAgentCaller
{
    public function handle(Request $request, Closure $next): Response
    {
        $given = (string) $request->bearerToken();
        $expected = (string) config('empiya.agent_service_token', '');
        if ($expected !== '' && strlen($given) === strlen($expected) && hash_equals($expected, $given)) {
            return $next($request);
        }

        $key = AgentApiKey::findActiveByToken($given);
        if (! $key) {
            return response()->json(['message' => 'Agent service token required.'], 401);
        }

        $request->attributes->set('agent_api_key', $key);

        return $next($request);
    }
}
