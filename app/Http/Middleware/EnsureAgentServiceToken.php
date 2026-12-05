<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAgentServiceToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('empiya.agent_service_token', '');
        $given = (string) $request->bearerToken();

        if ($expected === '' || strlen($given) !== strlen($expected) || ! hash_equals($expected, $given)) {
            return response()->json(['message' => 'Agent service token required.'], 401);
        }

        return $next($request);
    }
}
