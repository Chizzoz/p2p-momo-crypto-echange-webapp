<?php

namespace App\Http\Controllers\Agent;

use App\Http\Controllers\Controller;
use App\Services\Agent\AgentInterfaceCard;
use App\Services\Agent\AgentMarketReadService;
use App\Services\Ens\MainnetEns;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgentReadController extends Controller
{
    public function __construct(protected AgentMarketReadService $markets) {}

    public function offers(): JsonResponse
    {
        return response()->json($this->markets->offers());
    }

    public function markets(): JsonResponse
    {
        return response()->json($this->markets->markets());
    }

    public function contracts(): JsonResponse
    {
        return response()->json($this->markets->contracts());
    }

    public function interface(): JsonResponse
    {
        return response()->json(AgentInterfaceCard::document());
    }

    public function ens(Request $request, MainnetEns $ens): JsonResponse
    {
        $input = trim((string) $request->query('name', ''));
        $address = $ens->addressFor($input);
        if ($address === null) {
            return response()->json([
                'message' => 'That name does not resolve on Ethereum mainnet.',
            ], 422);
        }

        return response()->json([
            'name' => MainnetEns::normalize($input),
            'address' => $address,
        ]);
    }
}
