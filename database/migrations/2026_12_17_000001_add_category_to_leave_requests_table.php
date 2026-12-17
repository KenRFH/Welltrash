<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            // Jenis izin (LeaveRequest::IZIN_CATEGORIES); null for sakit and for izin sent by APKs before v1.5.22.
            $table->string('category', 20)->nullable()->after('type');
        });
    }

    public function down(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            $table->dropColumn('category');
        });
    }
};
