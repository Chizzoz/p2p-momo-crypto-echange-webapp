<?php

namespace App\Services\Ens;

use Illuminate\Support\Facades\Http;
use kornrunner\Keccak;

/**
 * Resolves a mainnet ENS name to the Ethereum address stored on that name.
 * Sepolia has a separate registry, so this always reads Ethereum mainnet.
 */
final class MainnetEns
{
    public const UNIVERSAL_RESOLVER = '0xeeeeeeee14d718c2b47d9923deab1335e144eeee';

    public function __construct(private ?string $rpcUrl = null) {}

    public function addressFor(string $input): ?string
    {
        $input = trim($input);
        if (preg_match('/^0x[0-9a-fA-F]{40}$/', $input)) {
            return strtolower($input);
        }

        $name = self::normalize($input);
        if ($name === null) {
            return null;
        }

        return self::addressFromResult($this->ethCall(self::calldata($name)));
    }

    public static function normalize(string $name): ?string
    {
        $name = strtolower(trim($name));
        if (! preg_match('/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/', $name)) {
            return null;
        }

        return $name;
    }

    public static function calldata(string $name): string
    {
        $dns = self::dnsEncode($name);
        $node = hex2bin(substr(self::namehash($name), 2));
        $addr = hex2bin('3b3b57de').$node;
        $headName = self::padWord(dechex(64));
        $nameTail = self::encodeBytes($dns);
        $dataOffset = 64 + intdiv(strlen($nameTail), 2);
        $headData = self::padWord(dechex($dataOffset));

        return '0x9061b923'.$headName.$headData.$nameTail.self::encodeBytes($addr);
    }

    public static function namehash(string $name): string
    {
        $node = str_repeat("\0", 32);
        if ($name !== '') {
            $labels = array_reverse(explode('.', $name));
            foreach ($labels as $label) {
                $labelHash = hex2bin(Keccak::hash($label, 256));
                $node = hex2bin(Keccak::hash($node.$labelHash, 256));
            }
        }

        return '0x'.bin2hex($node);
    }

    public static function addressFromResult(?string $hex): ?string
    {
        if (! is_string($hex)) {
            return null;
        }
        $hex = strtolower(str_starts_with($hex, '0x') ? substr($hex, 2) : $hex);
        if (strlen($hex) < 128 || ! ctype_xdigit($hex)) {
            return null;
        }

        $offset = hexdec(ltrim(substr($hex, 0, 64), '0') ?: '0');
        $start = $offset * 2;
        if (strlen($hex) < $start + 128) {
            return null;
        }
        $length = hexdec(ltrim(substr($hex, $start, 64), '0') ?: '0');
        if ($length < 32) {
            return null;
        }
        $word = substr($hex, $start + 64, 64);
        $address = '0x'.substr($word, 24);
        if (! preg_match('/^0x[0-9a-f]{40}$/', $address) || $address === '0x'.str_repeat('0', 40)) {
            return null;
        }

        return $address;
    }

    private function ethCall(string $data): ?string
    {
        $rpc = $this->rpcUrl ?: (string) config('empiya.mainnet_rpc_url');
        if ($rpc === '') {
            return null;
        }

        try {
            $response = Http::timeout(8)->acceptJson()->post($rpc, [
                'jsonrpc' => '2.0',
                'id' => 1,
                'method' => 'eth_call',
                'params' => [[
                    'to' => self::UNIVERSAL_RESOLVER,
                    'data' => $data,
                ], 'latest'],
            ]);
        } catch (\Throwable) {
            return null;
        }

        $body = $response->json();
        $result = is_array($body) ? ($body['result'] ?? null) : null;

        return is_string($result) ? $result : null;
    }

    private static function dnsEncode(string $name): string
    {
        $out = '';
        foreach (explode('.', $name) as $label) {
            $out .= chr(strlen($label)).$label;
        }

        return $out.chr(0);
    }

    private static function encodeBytes(string $bytes): string
    {
        $length = self::padWord(dechex(strlen($bytes)));
        $data = str_pad(bin2hex($bytes), (int) (ceil(strlen($bytes) / 32) * 64), '0');

        return $length.$data;
    }

    private static function padWord(string $hex): string
    {
        return str_pad(strtolower($hex), 64, '0', STR_PAD_LEFT);
    }
}
