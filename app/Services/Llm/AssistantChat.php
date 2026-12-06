<?php

namespace App\Services\Llm;

use App\Models\AssistantMessage;
use App\Models\User;
use App\Models\UserLlmCredential;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;

final class AssistantChat
{
    private const ROUNDS = 4;

    public function __construct(private AssistantTools $tools) {}

    public function reply(User $user, UserLlmCredential $credential): string
    {
        $messages = [
            ['role' => 'system', 'content' => $this->instructions()],
        ];
        foreach ($this->history($user) as $row) {
            $messages[] = ['role' => $row->role, 'content' => $row->body];
        }

        try {
            $url = rtrim($credential->chatBaseUrl(), '/').'/chat/completions';
        } catch (InvalidArgumentException $error) {
            throw new LlmRequestException($error->getMessage());
        }

        for ($round = 0; $round < self::ROUNDS; $round++) {
            $message = $this->complete($url, (string) $credential->api_key, $credential->model, $messages);
            $calls = is_array($message['tool_calls'] ?? null) ? $message['tool_calls'] : [];
            if ($calls === []) {
                $text = $this->text($message['content'] ?? null);
                if ($text === '') {
                    throw LlmRequestException::emptyReply();
                }

                return $text;
            }

            $messages[] = [
                'role' => 'assistant',
                'content' => $this->text($message['content'] ?? null),
                'tool_calls' => $calls,
            ];
            foreach ($calls as $call) {
                if (! is_array($call)) {
                    continue;
                }
                $function = is_array($call['function'] ?? null) ? $call['function'] : [];
                $name = (string) ($function['name'] ?? '');
                $arguments = $this->arguments($function['arguments'] ?? '{}');
                $result = $this->tools->call($name, $arguments, $user);
                $messages[] = [
                    'role' => 'tool',
                    'tool_call_id' => (string) ($call['id'] ?? ''),
                    'content' => $this->limit(json_encode($result, JSON_UNESCAPED_SLASHES) ?: '{}'),
                ];
            }
        }

        throw LlmRequestException::emptyReply();
    }

    /**
     * @param  list<array<string, mixed>>  $messages
     * @return array<string, mixed>
     */
    private function complete(string $url, string $apiKey, string $model, array $messages): array
    {
        try {
            $response = Http::withToken($apiKey)
                ->acceptJson()
                ->connectTimeout(10)
                ->timeout(45)
                ->post($url, [
                    'model' => $model,
                    'messages' => $messages,
                    'tools' => AssistantTools::definitions(),
                ]);
        } catch (ConnectionException) {
            throw LlmRequestException::unavailable();
        }

        if (in_array($response->status(), [401, 403], true) || $this->keyRejected($response)) {
            throw LlmRequestException::rejected();
        }
        if (! $response->successful()) {
            throw LlmRequestException::status($response->status());
        }

        $choice = $response->json('choices.0.message');
        if (! is_array($choice)) {
            throw LlmRequestException::emptyReply();
        }

        return $choice;
    }

    private function keyRejected(Response $response): bool
    {
        $blob = strtolower(json_encode($response->json()) ?: '');

        return str_contains($blob, 'api key') || str_contains($blob, 'api_key');
    }

    /**
     * @return list<AssistantMessage>
     */
    private function history(User $user): array
    {
        return AssistantMessage::query()
            ->where('user_id', $user->id)
            ->whereIn('role', ['user', 'assistant'])
            ->orderByDesc('id')
            ->limit(20)
            ->get()
            ->reverse()
            ->values()
            ->all();
    }

    private function instructions(): string
    {
        $listings = route('listings');
        $momoOffers = route('buy_orders.index');
        $pay = route('pay');

        return <<<TEXT
You are the e-Mpiya assistant for a person using their own model key. e-Mpiya exchanges USDT and African mobile money between people.
Use the tools for rates, the USDT amount a fiat total implies, open offers, and markets. A reference rate is a checked composite, not an on-chain oracle. When is_valid is false, say there is no price for that currency.
When the person asks to list, sell, or create an offer, call prepare_listing. sell_momo needs fiat_amount. sell_usdt needs usdt_amount. Leave unit_price empty to use the reference rate. The tool does not open the offer. It returns approval_url. Put that URL in the reply as a markdown link and say approval is required. Sell MoMo approval sends the mobile-money prompt to their profile number. Sell USDT approval asks MetaMask to deposit the USDT.
The USDT offers page is {$listings}. The MoMo offers page is {$momoOffers}. Pay with USDT is {$pay}. When the person wants to browse offers, accept an open listing, or pay with USDT, include the matching page as a markdown link. You do have these links. Do not say you cannot link them, and do not send them through the menu instead.
When they ask about a specific open offer, call list_offers. If an offer includes url, you may use that link so the page opens on that card. Otherwise use the page link above.
When they give an ENS name, call resolve_ens and use the address it returns. If the tool does not resolve it, say so. Do not guess an address. Preparing a listing still uses the wallet saved on their profile.
Do not invent amounts or urls. Do not tell them to type the listing into the offers page when prepare_listing can prepare it. You cannot approve for them, send a payout, or skip the approval page.
Keep the reply short.
TEXT;
    }

    private function arguments(mixed $raw): array
    {
        if (is_array($raw)) {
            return $raw;
        }
        if (! is_string($raw) || $raw === '') {
            return [];
        }
        $decoded = json_decode($raw, true);

        return is_array($decoded) ? $decoded : [];
    }

    private function text(mixed $content): string
    {
        if (is_string($content)) {
            return trim($content);
        }
        if (! is_array($content)) {
            return '';
        }
        $parts = [];
        foreach ($content as $part) {
            if (is_string($part)) {
                $parts[] = $part;
            } elseif (is_array($part) && isset($part['text'])) {
                $parts[] = (string) $part['text'];
            }
        }

        return trim(implode("\n", $parts));
    }

    private function limit(string $json): string
    {
        if (strlen($json) <= 8000) {
            return $json;
        }

        return substr($json, 0, 8000);
    }
}
