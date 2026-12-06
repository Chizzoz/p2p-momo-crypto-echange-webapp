<?php

namespace App\Models;

use App\Services\Llm\LlmEndpoint;
use App\Services\Llm\LlmProviders;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use InvalidArgumentException;

class UserLlmCredential extends Model
{
    protected $fillable = [
        'user_id',
        'provider',
        'model',
        'base_url',
        'api_key',
        'key_last4',
    ];

    protected $hidden = [
        'api_key',
    ];

    protected $casts = [
        'api_key' => 'encrypted',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function chatBaseUrl(): string
    {
        $preset = LlmProviders::presetBaseUrl($this->provider);
        if (is_string($preset) && $preset !== '') {
            return $preset;
        }

        try {
            return LlmEndpoint::assertResolvesPublic((string) $this->base_url);
        } catch (InvalidArgumentException) {
            throw new InvalidArgumentException('The saved model address is not a public https URL.');
        }
    }
}
