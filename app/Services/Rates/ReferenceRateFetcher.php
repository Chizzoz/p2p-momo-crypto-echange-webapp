<?php

namespace App\Services\Rates;

use DateTimeInterface;
use Illuminate\Support\Facades\Http;

/**
 * One pass over the four public rate sources.
 * The USD tables already contain every currency, so 24 countries cost four requests.
 */
class ReferenceRateFetcher
{
    /**
     * @return array{
     *     crypto: list<array{provider: string, value?: string, observed_at?: string, error?: string}>,
     *     fiat_tables: array<string, array{observed_at?: string, rates?: array<string, string>, error?: string}>
     * }
     */
    public function load(DateTimeInterface $now): array
    {
        $observedAt = $now->format('Y-m-d\TH:i:s.000\Z');

        return [
            'crypto' => [
                $this->coinGecko($observedAt),
                $this->coinbase($observedAt),
            ],
            'fiat_tables' => [
                'open-er-api' => $this->openErApi(),
                'fawazahmed0' => $this->fawaz(),
            ],
        ];
    }

    /**
     * @return array{provider: string, value?: string, observed_at?: string, error?: string}
     */
    private function coinGecko(string $observedAt): array
    {
        $body = $this->get('https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=usd');
        if (isset($body['error'])) {
            return ['provider' => 'coingecko', 'error' => $body['error']];
        }
        $usd = $body['body']['tether']['usd'] ?? null;
        if ($usd === null) {
            return ['provider' => 'coingecko', 'error' => 'CoinGecko has no tether USD price'];
        }

        return ['provider' => 'coingecko', 'value' => $this->decimal($usd), 'observed_at' => $observedAt];
    }

    /**
     * @return array{provider: string, value?: string, observed_at?: string, error?: string}
     */
    private function coinbase(string $observedAt): array
    {
        $body = $this->get('https://api.coinbase.com/v2/prices/USDT-USD/spot');
        if (isset($body['error'])) {
            return ['provider' => 'coinbase', 'error' => $body['error']];
        }
        $amount = $body['body']['data']['amount'] ?? null;
        if ($amount === null) {
            return ['provider' => 'coinbase', 'error' => 'Coinbase has no USDT-USD spot price'];
        }

        return ['provider' => 'coinbase', 'value' => $this->decimal($amount), 'observed_at' => $observedAt];
    }

    /**
     * @return array{observed_at?: string, rates?: array<string, string>, error?: string}
     */
    private function openErApi(): array
    {
        $body = $this->get('https://open.er-api.com/v6/latest/USD');
        if (isset($body['error'])) {
            return ['error' => $body['error']];
        }
        $payload = $body['body'];
        if (($payload['result'] ?? null) !== 'success' || empty($payload['time_last_update_unix'])) {
            return ['error' => 'open.er-api did not return a success payload'];
        }
        $rates = [];
        foreach ($payload['rates'] ?? [] as $code => $value) {
            $rates[strtoupper((string) $code)] = $this->decimal($value);
        }

        return [
            'observed_at' => gmdate('Y-m-d\TH:i:s.000\Z', (int) $payload['time_last_update_unix']),
            'rates' => $rates,
        ];
    }

    /**
     * @return array{observed_at?: string, rates?: array<string, string>, error?: string}
     */
    private function fawaz(): array
    {
        $body = $this->get('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
        if (isset($body['error'])) {
            return ['error' => $body['error']];
        }
        $payload = $body['body'];
        $date = (string) ($payload['date'] ?? '');
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            return ['error' => 'currency-api payload has no date'];
        }
        $rates = [];
        foreach ($payload['usd'] ?? [] as $code => $value) {
            $rates[strtoupper((string) $code)] = $this->decimal($value);
        }

        return [
            'observed_at' => $date.'T00:00:00.000Z',
            'rates' => $rates,
        ];
    }

    /**
     * @return array{body?: array<string, mixed>, error?: string}
     */
    private function get(string $url): array
    {
        try {
            $response = Http::timeout(8)->acceptJson()->get($url);
        } catch (\Throwable $error) {
            return ['error' => $error->getMessage()];
        }
        if (! $response->successful()) {
            return ['error' => 'HTTP '.$response->status()];
        }
        $json = $response->json();
        if (! is_array($json)) {
            return ['error' => 'Response was not JSON'];
        }

        return ['body' => $json];
    }

    private function decimal(mixed $value): string
    {
        if (is_string($value)) {
            return trim($value);
        }
        if (is_int($value)) {
            return (string) $value;
        }
        if (is_float($value)) {
            return rtrim(rtrim(sprintf('%.8F', $value), '0'), '.');
        }

        return '';
    }
}
