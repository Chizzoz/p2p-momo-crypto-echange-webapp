<?php

namespace Database\Seeders;

use App\Models\Country;
use App\Models\Currency;
use App\Support\PawapayCountries;
use Illuminate\Database\Seeder;

class CountrySeeder extends Seeder
{

    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        $currencyIds = Currency::query()
            ->pluck('id', 'currency_slug');

        foreach (PawapayCountries::COUNTRIES as $country) {
            $currencyId = $currencyIds[$country['currency_slug']] ?? null;
            if (! $currencyId) {
                continue;
            }

            Country::updateOrCreate(
                ['iso3' => $country['iso3']],
                [
                    'name' => $country['name'],
                    'iso2' => $country['iso2'],
                    'currency_id' => $currencyId,
                ]
            );
        }
    }
}
