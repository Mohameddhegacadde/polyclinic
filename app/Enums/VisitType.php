<?php

namespace App\Enums;

enum VisitType: string
{
    case WALK_IN = 'walk_in';
    case APPOINTMENT = 'appointment';
    case FOLLOW_UP = 'follow_up';
    case EMERGENCY = 'emergency';

    /** Types reception can choose directly (appointment visits come from check-in). */
    public static function manual(): array
    {
        return [self::WALK_IN->value, self::FOLLOW_UP->value, self::EMERGENCY->value];
    }
}
