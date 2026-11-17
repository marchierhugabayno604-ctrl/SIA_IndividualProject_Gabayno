<?php

namespace App\Domain\Pizza\Enums;

enum PurchaseRequestStatus: string
{
    case Pending   = 'pending';
    case Approved  = 'approved';
    case Rejected  = 'rejected';
    case Fulfilled = 'fulfilled';
}
