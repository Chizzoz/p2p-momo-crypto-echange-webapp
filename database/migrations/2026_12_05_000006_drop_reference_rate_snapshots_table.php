<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('reference_rate_snapshots');

        if (Schema::hasTable('rate_sources')) {
            DB::table('rate_sources')->where('code', 'legacy')->delete();
        }
    }

    public function down(): void
    {
        Schema::create('reference_rate_snapshots', function (Blueprint $table) {
            $table->id();
            $table->string('currency', 3);
            $table->dateTime('captured_at');
            $table->decimal('fiat_per_usdt', 24, 8)->nullable();
            $table->decimal('usdt_usd', 24, 8)->nullable();
            $table->decimal('usd_fiat', 24, 8)->nullable();
            $table->dateTime('as_of')->nullable();
            $table->boolean('validated')->default(false);
            $table->boolean('degraded')->default(false);
            $table->boolean('reference_only')->default(true);
            $table->json('sources')->nullable();
            $table->text('failure_message')->nullable();
            $table->timestamps();

            $table->unique(['currency', 'captured_at']);
        });
    }
};
