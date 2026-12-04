<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Fields the PR's monthly invoice package needs: the mitra's legal name and signer (BAPP)
     * and the monthly sorted-waste breakdown (Berita Acara Berat Sampah).
     */
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->string('legal_name')->nullable()->after('company_name');
            $table->string('representative_name')->nullable()->after('pic_name');
            $table->string('representative_title')->nullable()->after('representative_name');
        });
        Schema::table('invoices', function (Blueprint $table) {
            $table->json('waste_categories')->nullable()->after('notes');
        });
    }

    public function down(): void
    {
        Schema::table('companies', fn (Blueprint $t) => $t->dropColumn(['legal_name', 'representative_name', 'representative_title']));
        Schema::table('invoices', fn (Blueprint $t) => $t->dropColumn('waste_categories'));
    }
};
