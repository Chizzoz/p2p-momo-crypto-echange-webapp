<?php

namespace Database\Seeders;

use App\Models\Currency;
use Illuminate\Database\Seeder;

class CurrencySeeder extends Seeder
{
    /**
     * `code` is the ISO 4217 code. `symbol` is the display glyph.
     * `rate` is a deprecated placeholder and is no longer written.
     *
     * @var array<int, array{currency: string, code: string, symbol: string, currency_slug: string}>
     */
    private array $currencies = [
        ['currency' => 'Zambian Kwacha', 'code' => 'ZMW', 'symbol' => 'K', 'currency_slug' => 'zmw'],
        ['currency' => 'West African CFA Franc', 'code' => 'XOF', 'symbol' => 'CFA', 'currency_slug' => 'xof'],
        ['currency' => 'Central African CFA Franc', 'code' => 'XAF', 'symbol' => 'FCFA', 'currency_slug' => 'xaf'],
        ['currency' => 'Congolese Franc', 'code' => 'CDF', 'symbol' => 'FC', 'currency_slug' => 'cdf'],
        ['currency' => 'Ethiopian Birr', 'code' => 'ETB', 'symbol' => 'Br', 'currency_slug' => 'etb'],
        ['currency' => 'Ghanaian Cedi', 'code' => 'GHS', 'symbol' => 'GH₵', 'currency_slug' => 'ghs'],
        ['currency' => 'Kenyan Shilling', 'code' => 'KES', 'symbol' => 'KSh', 'currency_slug' => 'kes'],
        ['currency' => 'Lesotho Loti', 'code' => 'LSL', 'symbol' => 'L', 'currency_slug' => 'lsl'],
        ['currency' => 'Malawian Kwacha', 'code' => 'MWK', 'symbol' => 'MK', 'currency_slug' => 'mwk'],
        ['currency' => 'Mozambican Metical', 'code' => 'MZN', 'symbol' => 'MT', 'currency_slug' => 'mzn'],
        ['currency' => 'Nigerian Naira', 'code' => 'NGN', 'symbol' => '₦', 'currency_slug' => 'ngn'],
        ['currency' => 'Rwandan Franc', 'code' => 'RWF', 'symbol' => 'FRw', 'currency_slug' => 'rwf'],
        ['currency' => 'Sierra Leonean Leone', 'code' => 'SLE', 'symbol' => 'Le', 'currency_slug' => 'sle'],
        ['currency' => 'Tanzanian Shilling', 'code' => 'TZS', 'symbol' => 'TSh', 'currency_slug' => 'tzs'],
        ['currency' => 'Ugandan Shilling', 'code' => 'UGX', 'symbol' => 'USh', 'currency_slug' => 'ugx'],
        ['currency' => 'US Dollar', 'code' => 'USD', 'symbol' => '$', 'currency_slug' => 'usd'],
        ['currency' => 'Liberian Dollar', 'code' => 'LRD', 'symbol' => 'L$', 'currency_slug' => 'lrd'],
        ['currency' => 'South Sudanese Pound', 'code' => 'SSP', 'symbol' => 'SSP', 'currency_slug' => 'ssp'],
    ];

    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        foreach ($this->currencies as $currency) {
            Currency::updateOrCreate(
                ['currency_slug' => $currency['currency_slug']],
                $currency
            );
        }
    }
}
