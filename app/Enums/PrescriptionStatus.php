<?php

namespace App\Enums;

enum PrescriptionStatus: string
{
    case DRAFT = 'draft';
    case PENDING = 'pending';
    case PROCESSING = 'processing';
    case PARTIALLY_DISPENSED = 'partially_dispensed';
    case DISPENSED = 'dispensed';
    case CANCELLED = 'cancelled';

    /** Statuses the pharmacy still has to act on. */
    public static function open(): array
    {
        return [self::PENDING->value, self::PROCESSING->value, self::PARTIALLY_DISPENSED->value];
    }
}
