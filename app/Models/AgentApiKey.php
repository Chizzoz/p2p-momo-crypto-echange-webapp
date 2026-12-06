<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AgentApiKey extends Model
{
    public const SCOPES = ['read', 'quote', 'prepare_pay', 'prepare_buy', 'status'];

    protected $fillable = [
        'user_id',
        'name',
        'token_prefix',
        'token_hash',
        'scopes',
        'max_usdt_per_action',
        'max_usdt_per_day',
        'allowlist',
        'last_used_at',
        'revoked_at',
    ];

    protected $casts = [
        'scopes' => 'array',
        'allowlist' => 'array',
        'max_usdt_per_action' => 'decimal:2',
        'max_usdt_per_day' => 'decimal:2',
        'last_used_at' => 'datetime',
        'revoked_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function publicId(): string
    {
        return 'user-'.$this->id;
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    public static function findActiveByToken(string $token): ?self
    {
        $token = trim($token);
        if ($token === '' || ! str_starts_with($token, 'empiya_')) {
            return null;
        }

        return static::query()
            ->where('token_hash', static::hashToken($token))
            ->whereNull('revoked_at')
            ->first();
    }

    /**
     * @param  list<string>  $allowlist
     * @return array{key: self, token: string}
     */
    public static function issue(User $user, string $name, array $allowlist): array
    {
        $token = 'empiya_'.bin2hex(random_bytes(24));
        $key = static::query()->create([
            'user_id' => $user->id,
            'name' => $name,
            'token_prefix' => substr($token, 0, 16),
            'token_hash' => static::hashToken($token),
            'scopes' => self::SCOPES,
            'max_usdt_per_action' => '25.00',
            'max_usdt_per_day' => '50.00',
            'allowlist' => array_values($allowlist),
        ]);

        return ['key' => $key, 'token' => $token];
    }

    /**
     * @return array{id: string, scopes: list<string>, max_usdt_per_action: string, max_usdt_per_day: string, allowlist: list<string>}
     */
    public function whoami(): array
    {
        return [
            'id' => $this->publicId(),
            'scopes' => array_values($this->scopes ?? []),
            'max_usdt_per_action' => $this->money($this->max_usdt_per_action),
            'max_usdt_per_day' => $this->money($this->max_usdt_per_day),
            'allowlist' => array_values($this->allowlist ?? []),
        ];
    }

    private function money(mixed $value): string
    {
        $formatted = number_format((float) $value, 2, '.', '');

        return rtrim(rtrim($formatted, '0'), '.') ?: '0';
    }
}
