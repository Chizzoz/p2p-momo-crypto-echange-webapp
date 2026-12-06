<?php

namespace App\Console\Commands;

use App\Services\Rates\ExchangeRatePlan;
use App\Services\Rates\ExchangeRateStore;
use App\Services\Rates\ReferenceRateFetcher;
use App\Support\PawapayCountries;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class CaptureReferenceRates extends Command
{
    protected $signature = 'empiya:capture-reference-rates';

    protected $description = 'Store an hourly USDT reference rate for each PawaPay currency pair';

    public function handle(ReferenceRateFetcher $fetcher, ExchangeRateStore $store): int
    {
        try {
            $pairs = $this->pairs();
        } catch (RuntimeException $error) {
            $this->error($error->getMessage());

            return self::FAILURE;
        }

        $now = now('UTC');
        $slot = $now->copy()->startOfHour();
        $plan = ExchangeRatePlan::build($fetcher->load($now), $pairs, $now);
        $store->persist($plan, $slot, $now);

        $failed = 0;
        foreach ($plan['lines'] as $line) {
            if ($line['failure'] !== null) {
                $failed++;
                $this->warn($line['currency'].' '.$line['failure']);

                continue;
            }
            $mark = $line['degraded'] ? ' degraded' : '';
            $this->line($line['currency'].' '.$line['rate'].$mark);
        }

        $this->info('Stored '.count($plan['lines']).' reference rates for '.$slot->toIso8601String()." ({$failed} failed).");

        return $failed === count($plan['lines']) ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @return array<string, array{usdt_pair_id: int, usd_pair_id: int|null}>
     */
    private function pairs(): array
    {
        $usdtId = DB::table('tokens')->where('symbol', 'USDT')->value('id');
        $currencies = DB::table('currencies')
            ->whereIn('code', PawapayCountries::currencyCodes())
            ->get(['id', 'code'])
            ->keyBy('code');
        $usdId = $currencies->get('USD')?->id;
        if ($usdtId === null || $usdId === null) {
            throw new RuntimeException('Capture needs a USDT token and a USD currency code. Run the exchange rate seeder.');
        }

        $currencyIds = $currencies->pluck('id');
        $usdtPairs = DB::table('currency_pairs')
            ->where('base_token_id', $usdtId)
            ->whereIn('quote_currency_id', $currencyIds)
            ->pluck('id', 'quote_currency_id');
        $usdPairs = DB::table('currency_pairs')
            ->where('base_currency_id', $usdId)
            ->whereIn('quote_currency_id', $currencyIds)
            ->pluck('id', 'quote_currency_id');

        $pairs = [];
        foreach (PawapayCountries::currencyCodes() as $code) {
            $currencyId = $currencies->get($code)?->id;
            $usdtPairId = $currencyId === null ? null : ($usdtPairs[$currencyId] ?? null);
            if ($usdtPairId === null) {
                throw new RuntimeException("Missing USDT/{$code} pair. Run the exchange rate seeder.");
            }
            $usdPairId = $code === 'USD' ? null : ($usdPairs[$currencyId] ?? null);
            if ($code !== 'USD' && $usdPairId === null) {
                throw new RuntimeException("Missing USD/{$code} pair. Run the exchange rate seeder.");
            }
            $pairs[$code] = [
                'usdt_pair_id' => (int) $usdtPairId,
                'usd_pair_id' => $usdPairId === null ? null : (int) $usdPairId,
            ];
        }

        return $pairs;
    }
}
