<?php

namespace App\Enums;

enum AppointmentStatus: string
{
    case BOOKED = 'booked';
    case CONFIRMED = 'confirmed';
    case ARRIVED = 'arrived';
    case CANCELLED = 'cancelled';
    case NO_SHOW = 'no_show';

    /** Statuses that still hold the doctor's time slot. */
    public static function active(): array
    {
        return [self::BOOKED, self::CONFIRMED, self::ARRIVED];
    }

    /** Can still be rescheduled, confirmed, cancelled or checked in. */
    public function isPending(): bool
    {
        return $this === self::BOOKED || $this === self::CONFIRMED;
    }
}
