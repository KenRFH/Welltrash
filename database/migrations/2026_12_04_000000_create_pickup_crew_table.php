<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Everyone on the vehicle when a pickup was handled: one crew member uploads for the whole vehicle.
     */
    public function up(): void
    {
        Schema::create('pickup_crew', function (Blueprint $table) {
            $table->foreignId('pickup_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->primary(['pickup_id', 'user_id']);
            $table->index('user_id');
        });

        // Past pickups only know their uploader.
        DB::statement('INSERT INTO pickup_crew (pickup_id, user_id) SELECT id, cleanup_id FROM pickups WHERE cleanup_id IS NOT NULL');
    }

    public function down(): void
    {
        Schema::dropIfExists('pickup_crew');
    }
};
