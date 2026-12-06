<?php

namespace App\Http\Controllers\Agent;

use App\Http\Controllers\Controller;
use App\Models\AgentApiKey;
use App\Services\Agent\ListingProposalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class AgentListingProposalController extends Controller
{
    public function store(Request $request, ListingProposalService $listings): JsonResponse
    {
        $key = $request->attributes->get('agent_api_key');
        if (! $key instanceof AgentApiKey) {
            return response()->json([
                'message' => 'A profile agent key is required to prepare a listing.',
            ], 403);
        }

        $data = $request->validate([
            'kind' => ['required', 'in:sell_momo,sell_usdt'],
            'fiat_amount' => ['nullable', 'string', 'max:40'],
            'usdt_amount' => ['nullable', 'string', 'max:40'],
            'unit_price' => ['nullable', 'string', 'max:40'],
        ]);

        try {
            return response()->json($listings->prepare(
                $key->user,
                $data['kind'],
                $data['fiat_amount'] ?? null,
                $data['usdt_amount'] ?? null,
                $data['unit_price'] ?? null,
                $key->publicId(),
            ));
        } catch (RuntimeException $error) {
            return response()->json(['message' => $error->getMessage()], 422);
        }
    }
}
