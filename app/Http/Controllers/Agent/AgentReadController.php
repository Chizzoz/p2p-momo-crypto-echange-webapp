<?php

namespace App\Http\Controllers\Agent;

use App\Http\Controllers\Controller;
use App\Services\Agent\AgentInterfaceCard;
use App\Services\Agent\AgentMarketReadService;
use Illuminate\Http\JsonResponse;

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
}
