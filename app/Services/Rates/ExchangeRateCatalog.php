<?php

namespace App\Services\Rates;

use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Seeds rate sources and the USDT/fiat plus USD/fiat pairs for each country currency.
 */
final class ExchangeRateCatalog
{
    public function seed(?string $connection = null): int
    {
        $db = DB::connection($connection);
        $now = now();
        $usdt = $db->table('tokens')->where('symbol', 'USDT')->value('id');
        $usd = $db->table('currencies')->where('code', 'USD')->value('id');

        if ($usdt === null || $usd === null) {
            throw new RuntimeException('Exchange rate seeding needs a USDT token and a currency with code USD.');
        }

        foreach ([
            ['coingecko', 'crypto_price'],
            ['coinbase', 'crypto_price'],
            ['open_er_api', 'fx'],
            ['fawazahmed0', 'fx'],
            ['composite', 'composite'],
        ] as [$code, $type]) {
            $exists = $db->table('rate_sources')->where('code', $code)->exists();
            $values = [
                'type' => $type,
                'is_active' => true,
                'updated_at' => $now,
            ];
            if (! $exists) {
                $values['created_at'] = $now;
            }
            $db->table('rate_sources')->updateOrInsert(['code' => $code], $values);
        }

        $pairs = [[
            'base_token_id' => $usdt,
            'base_currency_id' => null,
            'quote_currency_id' => $usd,
        ]];

        foreach ($db->table('countries')->distinct()->pluck('currency_id') as $currencyId) {
            if ((int) $currencyId === (int) $usd) {
                continue;
            }
            $pairs[] = [
                'base_token_id' => $usdt,
                'base_currency_id' => null,
                'quote_currency_id' => $currencyId,
            ];
            $pairs[] = [
                'base_token_id' => null,
                'base_currency_id' => $usd,
                'quote_currency_id' => $currencyId,
            ];
        }

        foreach ($pairs as $pair) {
            $exists = $db->table('currency_pairs')->where($pair)->exists();
            $values = [
                'is_active' => true,
                'updated_at' => $now,
            ];
            if (! $exists) {
                $values['created_at'] = $now;
            }
            $db->table('currency_pairs')->updateOrInsert($pair, $values);
        }

        $db->table('rate_sources')->where('code', 'legacy')->delete();

        return count($pairs);
    }
}
