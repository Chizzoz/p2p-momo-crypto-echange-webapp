<?php

use App\Http\Controllers\Agent\AgentReadController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| is assigned the "api" middleware group. Enjoy building your API!
|
*/

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});

/*
 * Read-only market data for the agent MCP server.
 * Public on purpose: the same offers are already visible on the website.
 * Do not add payment, reservation, or settlement routes here. Those stay behind
 * the safety layer and a human approval.
 */
Route::prefix('agent/v1')->group(function () {
    Route::get('offers', [AgentReadController::class, 'offers'])->name('agent.offers');
    Route::get('markets', [AgentReadController::class, 'markets'])->name('agent.markets');
    Route::get('contracts', [AgentReadController::class, 'contracts'])->name('agent.contracts');
});
