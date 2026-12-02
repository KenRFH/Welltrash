<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pickups', function (Blueprint $table) {
            $table->foreignId('parent_pickup_id')
                ->nullable()
                ->after('company_id')
                ->constrained('pickups')
                ->nullOnDelete();
            $table->boolean('has_remaining_trash')->default(false)->after('cancellation_reason');
            $table->text('remaining_trash_note')->nullable()->after('has_remaining_trash');
        });
    }

    public function down(): void
    {
        Schema::table('pickups', function (Blueprint $table) {
            $table->dropConstrainedForeignId('parent_pickup_id');
            $table->dropColumn(['has_remaining_trash', 'remaining_trash_note']);
        });
    }
};
