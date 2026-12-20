<?php

namespace App\Enums;

enum VisitStatus: string
{
    case WAITING = 'waiting';
    case ASSIGNED = 'assigned';
    case IN_CONSULTATION = 'in_consultation';
    case AWAITING_PHARMACY = 'awaiting_pharmacy';
    case COMPLETED = 'completed';
    case CANCELLED = 'cancelled';

    /** The patient is physically in the clinic queue. */
    public static function inQueue(): array
    {
        return [self::WAITING, self::ASSIGNED, self::IN_CONSULTATION];
    }

    /** Reception may still change the doctor or cancel. */
    public function isEditableByReception(): bool
    {
        return $this === self::WAITING || $this === self::ASSIGNED;
    }

    public function isClosed(): bool
    {
        return $this === self::COMPLETED || $this === self::CANCELLED;
    }
}
