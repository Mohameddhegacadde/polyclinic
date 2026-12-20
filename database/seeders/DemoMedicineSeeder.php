<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Local-only sample catalogue (no stock). The pharmacy module will manage the
 * real catalogue; this only lets doctors try prescribing in development.
 */
class DemoMedicineSeeder extends Seeder
{
    public function run(): void
    {
        $unit = fn (string $abbr) => DB::table('medicine_units')->where('abbreviation', $abbr)->value('id');
        $category = fn (string $name) => DB::table('medicine_categories')->where('category_name', $name)->value('id');
        $now = now();

        $medicines = [
            ['MED-0001', 'Paracetamol', 'Panadol', '500 mg', 'Tablet', 'tab', 'Analgesics', 0.05, false],
            ['MED-0002', 'Ibuprofen', 'Brufen', '400 mg', 'Tablet', 'tab', 'Analgesics', 0.08, false],
            ['MED-0003', 'Amoxicillin', 'Amoxil', '500 mg', 'Capsule', 'cap', 'Antibiotics', 0.15, true],
            ['MED-0004', 'Amoxicillin + Clavulanic acid', 'Augmentin', '625 mg', 'Tablet', 'tab', 'Antibiotics', 0.60, true],
            ['MED-0005', 'Azithromycin', 'Zithromax', '500 mg', 'Tablet', 'tab', 'Antibiotics', 0.50, true],
            ['MED-0006', 'Ciprofloxacin', 'Cipro', '500 mg', 'Tablet', 'tab', 'Antibiotics', 0.20, true],
            ['MED-0007', 'Metronidazole', 'Flagyl', '400 mg', 'Tablet', 'tab', 'Antibiotics', 0.06, true],
            ['MED-0008', 'Artemether + Lumefantrine', 'Coartem', '20/120 mg', 'Tablet', 'tab', 'Antimalarials', 0.40, true],
            ['MED-0009', 'Amlodipine', 'Norvasc', '5 mg', 'Tablet', 'tab', 'Antihypertensives', 0.10, true],
            ['MED-0010', 'Metformin', 'Glucophage', '500 mg', 'Tablet', 'tab', 'Antidiabetics', 0.07, true],
            ['MED-0011', 'Omeprazole', 'Losec', '20 mg', 'Capsule', 'cap', 'Gastrointestinal', 0.10, false],
            ['MED-0012', 'Oral Rehydration Salts', 'ORS', '20.5 g', 'Sachet', 'sach', 'Gastrointestinal', 0.25, false],
            ['MED-0013', 'Ferrous sulphate + Folic acid', null, '200/0.4 mg', 'Tablet', 'tab', 'Vitamins & Supplements', 0.03, false],
            ['MED-0014', 'Salbutamol', 'Ventolin', '100 mcg/dose', 'Inhaler', 'btl', 'Respiratory', 3.50, true],
            ['MED-0015', 'Amoxicillin', 'Amoxil Syrup', '125 mg/5 ml', 'Syrup', 'ml', 'Antibiotics', 0.02, true],
        ];

        foreach ($medicines as [$code, $generic, $brand, $strength, $form, $abbr, $cat, $price, $rx]) {
            DB::table('medicines')->updateOrInsert(['medicine_code' => $code], [
                'generic_name' => $generic,
                'brand_name' => $brand,
                'strength' => $strength,
                'dosage_form' => $form,
                'unit_id' => $unit($abbr),
                'category_id' => $category($cat),
                'default_sale_price' => $price,
                'is_prescription_required' => $rx,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }
}
