<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $duplicateCodes = DB::select(
            'SELECT UPPER(currency_slug) AS code, COUNT(*) AS n FROM currencies GROUP BY code HAVING n > 1'
        );
        if ($duplicateCodes !== []) {
            throw new \RuntimeException('currencies.currency_slug is not unique when uppercased, so code cannot be added.');
        }

        $badSlugs = DB::select(
            'SELECT id, currency_slug FROM currencies WHERE currency_slug IS NULL OR CHAR_LENGTH(currency_slug) <> 3'
        );
        if ($badSlugs !== []) {
            throw new \RuntimeException('Every currencies.currency_slug must be exactly 3 characters before code can be added.');
        }

        $duplicateTokens = DB::select(
            'SELECT token_slug, COUNT(*) AS n FROM tokens GROUP BY token_slug HAVING n > 1'
        );
        if ($duplicateTokens !== []) {
            throw new \RuntimeException('tokens.token_slug has duplicates, so the unique index cannot be added.');
        }

        $blankTokens = DB::select(
            'SELECT id FROM tokens WHERE token_slug IS NULL OR CHAR_LENGTH(token_slug) = 0'
        );
        if ($blankTokens !== []) {
            throw new \RuntimeException('tokens.token_slug has a blank value, so the unique index cannot be added.');
        }

        Schema::table('currencies', function (Blueprint $table) {
            $table->char('code', 3)->nullable()->after('currency');
        });

        DB::statement('UPDATE currencies SET code = UPPER(currency_slug)');

        Schema::table('currencies', function (Blueprint $table) {
            $table->char('code', 3)->nullable(false)->change();
            $table->unique('code');
        });

        Schema::table('tokens', function (Blueprint $table) {
            $table->unique('token_slug');
        });

        // Placeholder display value. Nothing in the app reads it, and the seeder stops writing it.
        Schema::table('currencies', function (Blueprint $table) {
            $table->decimal('rate', 13, 4)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('tokens', function (Blueprint $table) {
            $table->dropUnique(['token_slug']);
        });

        Schema::table('currencies', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn('code');
        });

        DB::table('currencies')->whereNull('rate')->update(['rate' => 0]);

        Schema::table('currencies', function (Blueprint $table) {
            $table->decimal('rate', 13, 4)->nullable(false)->change();
        });
    }
};
