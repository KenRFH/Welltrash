<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            // How many crew members may pick this vehicle at once; 1 keeps the old "1 truk 1 driver" rule.
            $table->unsignedTinyInteger('quota')->default(1)->after('capacity');
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            $table->dropColumn('quota');
        });
    }
};
