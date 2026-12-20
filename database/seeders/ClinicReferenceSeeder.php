<?php

namespace Database\Seeders;

use App\Models\Organization;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Basic lookup data needed before the clinic can be used.
 * No patients, stock or transactions are seeded.
 */
class ClinicReferenceSeeder extends Seeder
{
    private const DIAGNOSES = [
        ['A09', 'Infectious gastroenteritis and colitis'],
        ['A01.0', 'Typhoid fever'],
        ['B50.9', 'Plasmodium falciparum malaria, unspecified'],
        ['B54', 'Malaria, unspecified'],
        ['A15.0', 'Tuberculosis of lung'],
        ['B82.9', 'Intestinal parasitism, unspecified'],
        ['D64.9', 'Anaemia, unspecified'],
        ['E11.9', 'Type 2 diabetes mellitus without complications'],
        ['E10.9', 'Type 1 diabetes mellitus without complications'],
        ['E86', 'Dehydration'],
        ['I10', 'Essential (primary) hypertension'],
        ['J00', 'Acute nasopharyngitis (common cold)'],
        ['J02.9', 'Acute pharyngitis, unspecified'],
        ['J03.9', 'Acute tonsillitis, unspecified'],
        ['J06.9', 'Acute upper respiratory infection, unspecified'],
        ['J18.9', 'Pneumonia, unspecified organism'],
        ['J20.9', 'Acute bronchitis, unspecified'],
        ['J45.9', 'Asthma, unspecified'],
        ['H10.9', 'Conjunctivitis, unspecified'],
        ['H66.9', 'Otitis media, unspecified'],
        ['K29.7', 'Gastritis, unspecified'],
        ['K30', 'Functional dyspepsia'],
        ['K59.0', 'Constipation'],
        ['L08.9', 'Local infection of skin, unspecified'],
        ['L30.9', 'Dermatitis, unspecified'],
        ['M54.5', 'Low back pain'],
        ['M79.1', 'Myalgia'],
        ['N39.0', 'Urinary tract infection, site not specified'],
        ['O26.9', 'Pregnancy-related condition, unspecified'],
        ['R05', 'Cough'],
        ['R10.4', 'Other and unspecified abdominal pain'],
        ['R50.9', 'Fever, unspecified'],
        ['R51', 'Headache'],
        ['Z00.0', 'General medical examination'],
    ];

    public function run(): void
    {
        if (Organization::count() === 0) {
            Organization::create(['name' => 'PolyClinic', 'default_currency' => 'USD']);
        }

        $now = now();

        foreach ([['Tablet', 'tab'], ['Capsule', 'cap'], ['Bottle', 'btl'], ['Syrup (ml)', 'ml'], ['Injection (vial)', 'vial'], ['Tube', 'tube'], ['Sachet', 'sach']] as [$name, $abbr]) {
            DB::table('medicine_units')->updateOrInsert(['unit_name' => $name], ['abbreviation' => $abbr, 'created_at' => $now, 'updated_at' => $now]);
        }

        foreach (['Analgesics', 'Antibiotics', 'Antimalarials', 'Antihypertensives', 'Antidiabetics', 'Gastrointestinal', 'Vitamins & Supplements', 'Respiratory'] as $name) {
            DB::table('medicine_categories')->updateOrInsert(['category_name' => $name], ['created_at' => $now, 'updated_at' => $now]);
        }

        // Common primary-care diagnoses (ICD-10). Doctors can add more from the consultation screen.
        foreach (self::DIAGNOSES as [$code, $name]) {
            DB::table('diagnoses')->updateOrInsert(['diagnosis_code' => $code], ['diagnosis_name' => $name, 'created_at' => $now, 'updated_at' => $now]);
        }

        foreach (['Rent', 'Utilities', 'Office Supplies', 'Salaries', 'Maintenance'] as $name) {
            DB::table('expense_categories')->updateOrInsert(['category_name' => $name], ['created_at' => $now, 'updated_at' => $now]);
        }
    }
}
