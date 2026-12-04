<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('daily_sales_logs', function (Blueprint $table) {
            $table->unsignedBigInteger('hr_employee_id')->nullable()->after('recorded_by');
            $table->string('staff_on_duty', 255)->nullable()->after('hr_employee_id');
        });

        Schema::table('stock_in_records', function (Blueprint $table) {
            $table->unsignedBigInteger('hr_employee_id')->nullable()->after('received_by');
            $table->string('staff_on_duty', 255)->nullable()->after('hr_employee_id');
        });

        Schema::table('stock_out_records', function (Blueprint $table) {
            $table->unsignedBigInteger('hr_employee_id')->nullable()->after('logged_by');
            $table->string('staff_on_duty', 255)->nullable()->after('hr_employee_id');
        });
    }

    public function down(): void
    {
        Schema::table('daily_sales_logs', function (Blueprint $table) {
            $table->dropColumn(['hr_employee_id', 'staff_on_duty']);
        });

        Schema::table('stock_in_records', function (Blueprint $table) {
            $table->dropColumn(['hr_employee_id', 'staff_on_duty']);
        });

        Schema::table('stock_out_records', function (Blueprint $table) {
            $table->dropColumn(['hr_employee_id', 'staff_on_duty']);
        });
    }
};
