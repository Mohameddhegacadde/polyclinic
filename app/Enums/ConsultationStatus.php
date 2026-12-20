<?php

namespace App\Enums;

enum ConsultationStatus: string
{
    /** Being written; the doctor can still change everything. */
    case DRAFT = 'draft';
    /** Completed and locked. */
    case SIGNED = 'signed';
}
