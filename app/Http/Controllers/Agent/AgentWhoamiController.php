<?php

namespace App\Http\Controllers\Agent;

use App\Http\Controllers\Controller;
use App\Models\AgentApiKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgentWhoamiController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $key = AgentApiKey::findActiveByToken((string) $request->bearerToken());
        if (! $key) {
            return response()->json(['message' => 'Agent API key was not recognized.'], 401);
        }

        $key->forceFill(['last_used_at' => now()])->save();

        return response()->json($key->whoami());
    }
}
