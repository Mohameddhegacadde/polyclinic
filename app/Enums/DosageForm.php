<?php

namespace App\Enums;

/** Physical form of a medicine; stored in medicines.dosage_form (ENUM column). */
enum DosageForm: string
{
    case TABLET = 'Tablet';
    case CAPSULE = 'Capsule';
    case SYRUP = 'Syrup';
    case SUSPENSION = 'Suspension';
    case INJECTION = 'Injection';
    case CREAM = 'Cream';
    case OINTMENT = 'Ointment';
    case DROPS = 'Drops';
    case INHALER = 'Inhaler';
    case SACHET = 'Sachet';
    case OTHER = 'Other';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
