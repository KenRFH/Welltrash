<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Div. MDU (Material Daur Ulang): sorted recyclables go into warehouse stock and are sold to buyers.
     * Stock is never stored: it is the sum of signed kg in mdu_movements (sort +, sale −, adjust ±).
     */
    public function up(): void
    {
        Schema::create('mdu_materials', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->unsignedInteger('price_per_kg')->default(0); // reference price, prefills the sale form
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('mdu_buyers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150)->unique();
            $table->string('phone', 30)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('mdu_movements', function (Blueprint $table) {
            $table->id();
            $table->date('date');
            $table->string('type', 10); // sort | sale | adjust
            $table->foreignId('mdu_material_id')->constrained()->restrictOnDelete();
            $table->decimal('kg', 10, 2);
            $table->unsignedInteger('price_per_kg')->nullable();
            $table->foreignId('mdu_buyer_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('photo_path')->nullable();
            $table->string('note', 500)->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->index(['date', 'type']);
        });

        // Starter list, renamed or extended from the admin master page.
        $now = now();
        DB::table('mdu_materials')->insert(array_map(
            fn ($name) => ['name' => $name, 'price_per_kg' => 0, 'is_active' => true, 'created_at' => $now, 'updated_at' => $now],
            ['Kardus', 'Kertas', 'PET Bening', 'PET Warna', 'Plastik HDPE', 'Besi', 'Aluminium', 'Kaca']
        ));
    }

    public function down(): void
    {
        Schema::dropIfExists('mdu_movements');
        Schema::dropIfExists('mdu_buyers');
        Schema::dropIfExists('mdu_materials');
    }
};
