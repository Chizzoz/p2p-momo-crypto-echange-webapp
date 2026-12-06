<?php

namespace App\Services;

final class ChainExplorer
{
    public const DEFAULT_BASE = 'https://sepolia.etherscan.io';

    public static function normalizeHash(?string $hash): ?string
    {
        if (! is_string($hash)) {
            return null;
        }

        $hash = trim($hash);
        if (! preg_match('/^0x[0-9a-fA-F]{64}$/', $hash)) {
            return null;
        }

        return strtolower($hash);
    }

    public static function txUrl(?string $hash, string $base = self::DEFAULT_BASE): ?string
    {
        $normalized = self::normalizeHash($hash);
        if ($normalized === null) {
            return null;
        }

        $base = rtrim(trim($base), '/');
        if ($base === '' || ! preg_match('#^https://#', $base)) {
            $base = self::DEFAULT_BASE;
        }

        return $base.'/tx/'.$normalized;
    }
}
