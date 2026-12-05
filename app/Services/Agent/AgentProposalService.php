<?php

namespace App\Services\Agent;

use App\Models\AgentProposal;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\ValidationException;

class AgentProposalService
{
    /**
     * @param  array<string, mixed>  $proposal
     * @return array{proposal: AgentProposal, replay: bool}
     */
    public function store(array $proposal): array
    {
        if (($proposal['moves_money'] ?? true) !== false) {
            throw ValidationException::withMessages([
                'moves_money' => 'A proposal cannot move money.',
            ]);
        }
        if (($proposal['dry_run'] ?? true) !== false) {
            throw ValidationException::withMessages([
                'dry_run' => 'Only a submitted proposal is stored.',
            ]);
        }

        $existing = AgentProposal::query()
            ->where('agent_key_id', (string) ($proposal['agent_key_id'] ?? ''))
            ->where('idempotency_key', (string) ($proposal['idempotency_key'] ?? ''))
            ->first();

        if ($existing) {
            if ($existing->fingerprint !== ($proposal['fingerprint'] ?? null)) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Idempotency key was already used for a different proposal.',
                ], 409));
            }

            return ['proposal' => $existing, 'replay' => true];
        }

        $proposal['approval_url'] = route('agent.proposals.review', ['proposal' => $proposal['id']]);

        $created = AgentProposal::query()->create([
            'id' => $proposal['id'],
            'agent_key_id' => $proposal['agent_key_id'],
            'idempotency_key' => $proposal['idempotency_key'],
            'kind' => $proposal['kind'],
            'status' => 'awaiting_approval',
            'fingerprint' => $proposal['fingerprint'],
            'quote_id' => $proposal['quote']['id'] ?? '',
            'quote' => $proposal['quote'] ?? [],
            'payload' => $proposal,
            'usdt_amount' => $proposal['usdt_amount'],
            'currency' => strtoupper((string) $proposal['currency']),
        ]);

        return ['proposal' => $created, 'replay' => false];
    }

    /**
     * @return array<string, mixed>
     */
    public function present(AgentProposal $row): array
    {
        $payload = is_array($row->payload) ? $row->payload : [];
        $payload['status'] = $row->status;
        $payload['moves_money'] = false;
        $payload['approval_url'] = route('agent.proposals.review', ['proposal' => $row->id]);
        $payload['momo_transfer_id'] = $row->momo_transfer_id;
        $payload['transaction_id'] = $row->transaction_id;

        return $payload;
    }
}
