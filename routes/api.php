<?php

use App\Http\Controllers\Agent\AgentListingProposalController;
use App\Http\Controllers\Agent\AgentProposalController;
use App\Http\Controllers\Agent\AgentReadController;
use App\Http\Controllers\Agent\AgentWhoamiController;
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
    Route::get('interface', [AgentReadController::class, 'interface'])->name('agent.interface');
    Route::get('ens', [AgentReadController::class, 'ens'])->name('agent.ens');

    Route::get('whoami', AgentWhoamiController::class)->name('agent.whoami');

    Route::middleware('agent.caller')->group(function () {
        Route::post('listing-proposals', [AgentListingProposalController::class, 'store'])->name('agent.listings.prepare');
        Route::post('proposals', [AgentProposalController::class, 'store'])->name('agent.proposals.store');
        Route::get('proposals/{proposal}', [AgentProposalController::class, 'show'])->name('agent.proposals.show');
    });

    Route::middleware('agent.service')->group(function () {
        Route::get('trades/pay/{transfer}', [AgentProposalController::class, 'pay'])->name('agent.trades.pay');
        Route::get('trades/listings/{transaction}', [AgentProposalController::class, 'listing'])->name('agent.trades.listing');
        Route::get('settlements/stuck', [AgentProposalController::class, 'stuck'])->name('agent.settlements.stuck');
    });
});
