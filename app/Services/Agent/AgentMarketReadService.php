<?php

namespace App\Services\Agent;

use App\Models\BuyOrder;
use App\Models\Country;
use App\Services\ListingCatalog;

/**
 * Public market data for the MCP server.
 * This service does not create trades, call PawaPay, or touch the operator key.
 */
class AgentMarketReadService
{
    public function __construct(protected ListingCatalog $listings) {}

    /**
     * @return array{offers: array<int, array<string, mixed>>, as_of: string}
     */
    public function offers(): array
    {
        $sellUsdt = $this->listings->open()
            ->map(fn (object $row) => OfferNormalizer::sellUsdt($row))
            ->values();

        $sellMomo = BuyOrder::query()
            ->where('status', BuyOrder::STATUS_OPEN)
            ->orderByDesc('id')
            ->get()
            ->map(fn (BuyOrder $order) => OfferNormalizer::sellMomo($order))
            ->values();

        return [
            'offers' => $sellUsdt->concat($sellMomo)->values()->all(),
            'as_of' => now()->toIso8601String(),
        ];
    }

    /**
     * Seeded currency.rate is intentionally omitted. Agents must call get_reference_rate.
     *
     * @return array{markets: array<int, array<string, mixed>>, as_of: string}
     */
    public function markets(): array
    {
        $markets = Country::query()
            ->with(['currency', 'paymentMethods'])
            ->orderBy('name')
            ->get()
            ->map(function (Country $country) {
                return [
                    'name' => $country->name,
                    'iso2' => $country->iso2,
                    'iso3' => $country->iso3,
                    'currency' => $country->currency ? [
                        'code' => strtoupper((string) $country->currency->currency_slug),
                        'name' => $country->currency->currency,
                        'symbol' => $country->currency->symbol,
                    ] : null,
                    'networks' => $country->paymentMethods
                        ->reject(fn ($method) => $method->method_slug === 'card')
                        ->map(fn ($method) => [
                            'name' => $method->method,
                            'slug' => $method->method_slug,
                            'pawapay_provider' => $method->pawapay_provider,
                        ])
                        ->values()
                        ->all(),
                ];
            })
            ->values()
            ->all();

        return [
            'markets' => $markets,
            'as_of' => now()->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function contracts(): array
    {
        return [
            'chain_id' => (int) config('empiya.chain_id'),
            'empiya_p2p' => config('empiya.p2p_address'),
            'empiya_payments' => config('empiya.payments_address'),
            'usdt' => config('empiya.usdt_address'),
            'usdt_decimals' => (int) config('empiya.usdt_decimals'),
            'source' => 'app',
            'note' => 'Addresses for the running app. Reference rates are not an on-chain oracle and are not read from these contracts.',
        ];
    }
}
