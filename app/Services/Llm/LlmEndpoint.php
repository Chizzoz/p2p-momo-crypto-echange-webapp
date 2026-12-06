<?php

namespace App\Services\Llm;

use InvalidArgumentException;

/**
 * A custom model address has to be a public https service.
 * The server calls it with the person's key, so a private host is refused.
 */
final class LlmEndpoint
{
    public static function normalize(string $url): string
    {
        $parts = parse_url(trim($url));
        if (! is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || ! isset($parts['host'])) {
            throw new InvalidArgumentException('The model address must be a public https URL.');
        }
        if (isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])) {
            throw new InvalidArgumentException('The model address must be a public https URL.');
        }

        $host = strtolower($parts['host']);
        self::assertHost($host);

        $port = $parts['port'] ?? null;
        if ($port !== null && ! in_array($port, [443, 8443], true)) {
            throw new InvalidArgumentException('The model address must use port 443 or 8443.');
        }

        $path = rtrim((string) ($parts['path'] ?? ''), '/');
        if (str_ends_with($path, '/chat/completions')) {
            $path = substr($path, 0, -strlen('/chat/completions'));
        }
        if ($path === '/') {
            $path = '';
        }

        $portSuffix = $port !== null ? ':'.$port : '';

        return 'https://'.$host.$portSuffix.$path;
    }

    public static function assertResolvesPublic(string $url): string
    {
        $normalized = self::normalize($url);
        $host = (string) parse_url($normalized, PHP_URL_HOST);
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            return $normalized;
        }

        $ips = @gethostbynamel($host);
        if (! is_array($ips) || $ips === []) {
            throw new InvalidArgumentException('The model address could not be resolved.');
        }
        foreach ($ips as $ip) {
            self::assertPublicIp($ip);
        }

        return $normalized;
    }

    private static function assertHost(string $host): void
    {
        if (
            $host === 'localhost'
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || str_ends_with($host, '.localhost')
        ) {
            throw new InvalidArgumentException('The model address must be a public https URL.');
        }

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            self::assertPublicIp($host);

            return;
        }

        if (! preg_match('/^[a-z0-9.-]+$/', $host) || ! str_contains($host, '.')) {
            throw new InvalidArgumentException('The model address must be a public https URL.');
        }
    }

    private static function assertPublicIp(string $ip): void
    {
        if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            throw new InvalidArgumentException('The model address must be a public https URL.');
        }
    }
}
