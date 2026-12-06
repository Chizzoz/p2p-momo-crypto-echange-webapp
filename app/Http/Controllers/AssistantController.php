<?php

namespace App\Http\Controllers;

use App\Models\AssistantMessage;
use App\Models\User;
use App\Models\UserLlmCredential;
use App\Services\Llm\AssistantChat;
use App\Services\Llm\LlmProviders;
use App\Services\Llm\LlmRequestException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AssistantController extends Controller
{
    public function show(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $credential = UserLlmCredential::query()->where('user_id', $user->id)->first();

        return Inertia::render('Assistant/Show', [
            'enabled' => $credential !== null,
            'provider_label' => $credential ? LlmProviders::label($credential->provider) : null,
            'model' => $credential?->model,
            'key_last4' => $credential?->key_last4,
            'messages' => $this->messages($user),
        ]);
    }

    public function store(Request $request, AssistantChat $chat): RedirectResponse
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $credential = UserLlmCredential::query()->where('user_id', $user->id)->first();
        if (! $credential) {
            return back()->withErrors([
                'body' => 'Save a model key on your profile before using the assistant.',
            ]);
        }

        AssistantMessage::query()->create([
            'user_id' => $user->id,
            'role' => 'user',
            'body' => trim($data['body']),
        ]);

        try {
            $reply = $chat->reply($user, $credential);
        } catch (LlmRequestException $error) {
            $reply = $error->getMessage();
        }

        AssistantMessage::query()->create([
            'user_id' => $user->id,
            'role' => 'assistant',
            'body' => mb_substr($reply, 0, 8000),
        ]);
        $this->trim($user);

        return redirect()->route('assistant.show');
    }

    public function destroy(Request $request): RedirectResponse
    {
        AssistantMessage::query()->where('user_id', $request->user()?->id)->delete();

        return redirect()->route('assistant.show');
    }

    /**
     * @return list<array{id: int, role: string, body: string}>
     */
    private function messages(User $user): array
    {
        return AssistantMessage::query()
            ->where('user_id', $user->id)
            ->orderBy('id')
            ->get(['id', 'role', 'body'])
            ->map(fn (AssistantMessage $message) => [
                'id' => $message->id,
                'role' => $message->role,
                'body' => $message->body,
            ])
            ->all();
    }

    private function trim(User $user): void
    {
        $keep = AssistantMessage::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(40)
            ->pluck('id');
        AssistantMessage::query()
            ->where('user_id', $user->id)
            ->whereNotIn('id', $keep)
            ->delete();
    }
}
