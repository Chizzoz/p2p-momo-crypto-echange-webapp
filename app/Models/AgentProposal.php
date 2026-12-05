<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AgentProposal extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'agent_key_id',
        'idempotency_key',
        'kind',
        'status',
        'fingerprint',
        'quote_id',
        'quote',
        'payload',
        'usdt_amount',
        'currency',
        'approved_by_user_id',
        'momo_transfer_id',
        'transaction_id',
        'approved_at',
    ];

    protected $casts = [
        'quote' => 'array',
        'payload' => 'array',
        'usdt_amount' => 'decimal:6',
        'approved_at' => 'datetime',
    ];
}
