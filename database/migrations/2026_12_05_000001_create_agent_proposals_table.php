<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agent_proposals', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('agent_key_id');
            $table->string('idempotency_key');
            $table->string('kind');
            $table->string('status')->default('awaiting_approval');
            $table->string('fingerprint', 64);
            $table->string('quote_id');
            $table->json('quote');
            $table->json('payload');
            $table->decimal('usdt_amount', 20, 6);
            $table->string('currency', 3);
            $table->timestamps();

            $table->unique(['agent_key_id', 'idempotency_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agent_proposals');
    }
};
