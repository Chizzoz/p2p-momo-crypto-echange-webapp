<?php

namespace Database\Seeders;

use App\Services\Rates\ExchangeRateCatalog;
use Illuminate\Database\Seeder;

class ExchangeRateSeeder extends Seeder
{
    public function run(ExchangeRateCatalog $catalog): void
    {
        $pairs = $catalog->seed();
        $this->command?->info("Seeded {$pairs} currency pairs.");
    }
}
