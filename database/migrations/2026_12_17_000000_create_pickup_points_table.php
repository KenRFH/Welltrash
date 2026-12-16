<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A partner can have several pickup locations that share its schedule; each is weighed separately.
        Schema::create('pickup_points', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('name');
            $table->string('address')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('pickups', function (Blueprint $table) {
            $table->foreignId('pickup_point_id')->nullable()->after('company_id')
                ->constrained('pickup_points')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('pickups', function (Blueprint $table) {
            $table->dropConstrainedForeignId('pickup_point_id');
        });
        Schema::dropIfExists('pickup_points');
    }
};
