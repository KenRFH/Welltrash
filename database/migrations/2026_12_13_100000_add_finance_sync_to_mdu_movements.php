<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Sales are pushed to finance.welltrash.com as revenue; unsynced ones are retried by mdu:sync-finance. */
    public function up(): void
    {
        Schema::table('mdu_movements', function (Blueprint $table) {
            $table->timestamp('finance_synced_at')->nullable()->after('user_id');
            $table->string('finance_error')->nullable()->after('finance_synced_at');
        });
    }

    public function down(): void
    {
        Schema::table('mdu_movements', function (Blueprint $table) {
            $table->dropColumn(['finance_synced_at', 'finance_error']);
        });
    }
};
