<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rate_sources', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('type');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('currency_pairs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('base_token_id')->nullable()->constrained('tokens');
            $table->foreignId('base_currency_id')->nullable()->constrained('currencies');
            $table->foreignId('quote_currency_id')->constrained('currencies');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            // NULL does not match NULL, so each base kind has its own unique key.
            $table->unique(['base_token_id', 'quote_currency_id']);
            $table->unique(['base_currency_id', 'quote_currency_id']);
        });

        DB::statement("ALTER TABLE currency_pairs ADD CONSTRAINT currency_pairs_one_base
            CHECK (((base_token_id IS NOT NULL) + (base_currency_id IS NOT NULL)) = 1
                AND (base_currency_id IS NULL OR base_currency_id <> quote_currency_id))");

        Schema::create('exchange_rates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pair_id')->constrained('currency_pairs');
            $table->foreignId('source_id')->constrained('rate_sources');
            $table->decimal('rate', 38, 18);
            $table->dateTime('fetched_at', 6);
            $table->dateTime('provider_as_of', 6)->nullable();
            $table->boolean('is_valid')->default(true);
            $table->json('meta')->nullable();
            $table->dateTime('created_at', 6)->useCurrent();
            $table->unique(['pair_id', 'source_id', 'fetched_at']);
            $table->index(['pair_id', 'fetched_at']);
        });

        Schema::create('rate_fetch_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('source_id')->constrained('rate_sources');
            $table->dateTime('slot', 6);
            $table->string('status', 16);
            $table->unsignedSmallInteger('pairs_ok')->default(0);
            $table->unsignedSmallInteger('pairs_failed')->default(0);
            $table->text('error')->nullable();
            $table->dateTime('started_at', 6);
            $table->dateTime('finished_at', 6)->nullable();
            $table->unique(['source_id', 'slot']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rate_fetch_runs');
        Schema::dropIfExists('exchange_rates');
        Schema::dropIfExists('currency_pairs');
        Schema::dropIfExists('rate_sources');
    }
};
