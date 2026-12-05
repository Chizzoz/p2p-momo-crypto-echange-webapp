<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('agent_proposals', function (Blueprint $table) {
            $table->foreignId('approved_by_user_id')->nullable()->after('currency')->constrained('users')->nullOnDelete();
            $table->foreignId('momo_transfer_id')->nullable()->after('approved_by_user_id')->constrained('momo_transfers')->nullOnDelete();
            $table->foreignId('transaction_id')->nullable()->after('momo_transfer_id')->constrained('transactions')->nullOnDelete();
            $table->timestamp('approved_at')->nullable()->after('transaction_id');
        });
    }

    public function down(): void
    {
        Schema::table('agent_proposals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('momo_transfer_id');
            $table->dropConstrainedForeignId('transaction_id');
            $table->dropConstrainedForeignId('approved_by_user_id');
            $table->dropColumn('approved_at');
        });
    }
};
