<?php

namespace App\Services\Llm;

use App\Models\User;
use App\Services\Agent\AgentMarketReadService;
use App\Services\Agent\ListingProposalService;
use App\Services\Ens\MainnetEns;
use App\Services\Rates\MarketRateBoard;
use RuntimeException;

/**
 * Tools for the profile chat. A listing tool stores a proposal. Approval starts the trade.
 */
final class AssistantTools
{
    public function __construct(
        private MarketRateBoard $rates,
        private AgentMarketReadService $markets,
        private ListingProposalService $listings,
        private MainnetEns $ens,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public static function definitions(): array
    {
        return [
            self::functionTool(
                'get_reference_rate',
                'Latest stored USDT composite for one fiat currency. is_valid false means the sources disagreed or the rate is stale, so it cannot price a trade.',
                [
                    'currency' => ['type' => 'string', 'description' => 'ISO currency code, such as ZMW or KES'],
                ],
                ['currency'],
            ),
            self::functionTool(
                'usdt_for_fiat',
                'USDT amount for a fiat total at the latest valid USDT composite, rounded half-up to 6 decimals. Returns no amount when that currency has no valid rate.',
                [
                    'currency' => ['type' => 'string'],
                    'fiat_amount' => ['type' => 'string', 'description' => 'Fiat amount as a decimal string'],
                ],
                ['currency', 'fiat_amount'],
            ),
            self::functionTool(
                'list_offers',
                'Open Sell USDT and Sell MoMo offers. Prices on offers are the lister\'s price, not the reference rate. Each offer includes url. Put that exact url in the reply as a markdown link. Do not invent a different path.',
                [
                    'currency' => ['type' => 'string', 'description' => 'Optional ISO currency code'],
                    'kind' => ['type' => 'string', 'enum' => ['sell_usdt', 'sell_momo']],
                ],
                [],
            ),
            self::functionTool(
                'list_markets',
                'Countries, fiat currencies, and mobile-money networks the exchange lists.',
                [],
                [],
            ),
            self::functionTool(
                'resolve_ens',
                'Resolve a mainnet ENS name to its Ethereum address. Use this when the person types a name such as alice.eth. If it does not resolve, say so. Do not invent an address. A resolved address is not approval to move money.',
                [
                    'name' => ['type' => 'string', 'description' => 'ENS name, such as alice.eth'],
                ],
                ['name'],
            ),
            self::functionTool(
                'prepare_listing',
                'Prepare a Sell MoMo or Sell USDT listing for this person to approve. Uses their profile country, mobile number, and wallet. Omitting unit_price uses the valid reference rate. Does not collect mobile money or deposit USDT. Returns approval_url. Put that URL in the reply.',
                [
                    'kind' => ['type' => 'string', 'enum' => ['sell_momo', 'sell_usdt']],
                    'fiat_amount' => ['type' => 'string', 'description' => 'Required for sell_momo'],
                    'usdt_amount' => ['type' => 'string', 'description' => 'Required for sell_usdt'],
                    'unit_price' => ['type' => 'string', 'description' => 'Fiat per 1 USDT. Optional.'],
                ],
                ['kind'],
            ),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    public function call(string $name, array $arguments, ?User $user = null): array
    {
        return match ($name) {
            'get_reference_rate' => $this->rate((string) ($arguments['currency'] ?? '')),
            'usdt_for_fiat' => $this->usdt((string) ($arguments['currency'] ?? ''), (string) ($arguments['fiat_amount'] ?? '')),
            'list_offers' => $this->offers(
                isset($arguments['currency']) ? (string) $arguments['currency'] : null,
                isset($arguments['kind']) ? (string) $arguments['kind'] : null,
            ),
            'list_markets' => $this->markets(),
            'resolve_ens' => $this->resolveEns((string) ($arguments['name'] ?? '')),
            'prepare_listing' => $this->prepareListing($user, $arguments),
            default => ['ok' => false, 'error' => 'Unknown tool.'],
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function resolveEns(string $name): array
    {
        $address = $this->ens->addressFor($name);
        if ($address === null) {
            return [
                'ok' => false,
                'error' => 'That name does not resolve on Ethereum mainnet.',
            ];
        }

        return [
            'ok' => true,
            'name' => MainnetEns::normalize($name),
            'address' => $address,
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array<string, mixed>
     */
    private function prepareListing(?User $user, array $arguments): array
    {
        if (! $user) {
            return ['ok' => false, 'error' => 'Sign in before preparing a listing.'];
        }

        try {
            return $this->listings->prepare(
                $user,
                (string) ($arguments['kind'] ?? ''),
                isset($arguments['fiat_amount']) ? (string) $arguments['fiat_amount'] : null,
                isset($arguments['usdt_amount']) ? (string) $arguments['usdt_amount'] : null,
                isset($arguments['unit_price']) ? (string) $arguments['unit_price'] : null,
                'chat-user-'.$user->id,
            );
        } catch (RuntimeException $error) {
            return ['ok' => false, 'error' => $error->getMessage()];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function rate(string $currency): array
    {
        $code = strtoupper(trim($currency));
        $board = $this->rates->quotes();
        $row = $board['rates'][$code] ?? null;
        if (! is_array($row)) {
            return [
                'ok' => false,
                'currency' => $code,
                'error' => 'No stored USDT composite for that currency.',
            ];
        }

        return [
            'ok' => true,
            'currency' => $code,
            'fiat_per_usdt' => $row['rate'],
            'is_valid' => (bool) $row['is_valid'],
            'fetched_at' => $board['fetched_at'],
            'reference_only' => true,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function usdt(string $currency, string $fiat): array
    {
        $quote = $this->rate($currency);
        if (($quote['ok'] ?? false) !== true || ($quote['is_valid'] ?? false) !== true) {
            return [
                'ok' => false,
                'currency' => strtoupper(trim($currency)),
                'error' => 'No valid reference rate, so USDT cannot be calculated.',
            ];
        }

        $amount = DecimalMoney::divide(trim($fiat), (string) $quote['fiat_per_usdt'], 6);
        if ($amount === null) {
            return ['ok' => false, 'error' => 'Fiat amount must be a positive decimal.'];
        }

        return [
            'ok' => true,
            'currency' => $quote['currency'],
            'fiat_amount' => trim($fiat),
            'fiat_per_usdt' => $quote['fiat_per_usdt'],
            'usdt_amount' => $amount,
            'reference_only' => true,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function offers(?string $currency, ?string $kind): array
    {
        $code = $currency !== null && trim($currency) !== '' ? strtoupper(trim($currency)) : null;
        $offers = array_values(array_filter(
            $this->markets->offers()['offers'],
            function (array $offer) use ($code, $kind) {
                if ($code !== null && ($offer['currency'] ?? '') !== $code) {
                    return false;
                }
                if ($kind !== null && $kind !== '' && ($offer['kind'] ?? '') !== $kind) {
                    return false;
                }

                return true;
            },
        ));

        $listed = array_slice($offers, 0, 12);
        foreach ($listed as &$offer) {
            $id = rawurlencode((string) ($offer['id'] ?? ''));
            $offer['url'] = ($offer['kind'] ?? '') === 'sell_momo'
                ? route('buy_orders.index').'#offer-'.$id
                : route('listings').'#listing-'.$id;
        }
        unset($offer);

        return [
            'ok' => true,
            'count' => count($offers),
            'listings_url' => route('listings'),
            'momo_offers_url' => route('buy_orders.index'),
            'offers' => $listed,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function markets(): array
    {
        $board = $this->markets->markets();
        $markets = array_map(function (array $market) {
            return [
                'name' => $market['name'],
                'iso3' => $market['iso3'],
                'currency' => $market['currency']['code'] ?? null,
                'networks' => array_map(
                    fn (array $network) => $network['name'],
                    $market['networks'] ?? [],
                ),
            ];
        }, $board['markets']);

        return [
            'ok' => true,
            'markets' => $markets,
        ];
    }

    /**
     * @param  array<string, mixed>  $properties
     * @param  list<string>  $required
     * @return array<string, mixed>
     */
    private static function functionTool(string $name, string $description, array $properties, array $required): array
    {
        return [
            'type' => 'function',
            'function' => [
                'name' => $name,
                'description' => $description,
                'parameters' => [
                    'type' => 'object',
                    'properties' => $properties === [] ? new \stdClass() : $properties,
                    'required' => $required,
                ],
            ],
        ];
    }
}
