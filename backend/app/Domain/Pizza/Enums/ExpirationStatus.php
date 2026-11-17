<?php

namespace App\Domain\Pizza\Enums;

enum ExpirationStatus: string
{
    case Good           = 'good';
    case NearExpiration = 'near_expiration';
    case Expired        = 'expired';

    public function label(): string
    {
        return match($this) {
            self::Good           => 'Good',
            self::NearExpiration => 'Near Expiration',
            self::Expired        => 'Expired',
        };
    }
}
