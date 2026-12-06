<?php

namespace App\Services\Rates;

use RuntimeException;

final class RateCrossException extends RuntimeException
{
    /**
     * @param  list<array<string, mixed>>  $reports
     */
    public function __construct(string $message, public readonly array $reports)
    {
        parent::__construct($message);
    }
}
