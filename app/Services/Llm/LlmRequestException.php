<?php

namespace App\Services\Llm;

use RuntimeException;

final class LlmRequestException extends RuntimeException
{
    public static function rejected(): self
    {
        return new self('That key was rejected. Update it on your profile.');
    }

    public static function unavailable(): self
    {
        return new self('The model service did not respond. Try again in a moment.');
    }

    public static function status(int $status): self
    {
        return new self("The model service returned status {$status}.");
    }

    public static function emptyReply(): self
    {
        return new self('The model did not write a reply. Ask again.');
    }
}
