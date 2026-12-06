<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\UserLlmCredential;
use App\Services\Llm\LlmEndpoint;
use App\Services\Llm\LlmProviders;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class UserLlmCredentialController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $existing = UserLlmCredential::query()->where('user_id', $user->id)->first();

        $data = $request->validate([
            'provider' => ['required', 'string', 'in:'.implode(',', LlmProviders::ids())],
            'model' => ['required', 'string', 'regex:/^[A-Za-z0-9._:-]{1,80}$/'],
            'base_url' => ['nullable', 'string', 'max:200'],
            'api_key' => [$existing ? 'nullable' : 'required', 'string', 'min:12', 'max:400'],
        ]);

        if (! LlmProviders::allowsModel($data['provider'], $data['model'])) {
            return back()->withErrors(['model' => 'Choose a model id using letters, numbers, and . _ : -']);
        }

        $baseUrl = null;
        if ($data['provider'] === 'custom') {
            try {
                $baseUrl = LlmEndpoint::assertResolvesPublic((string) ($data['base_url'] ?? ''));
            } catch (InvalidArgumentException $error) {
                return back()->withErrors(['base_url' => $error->getMessage()]);
            }
        }

        $apiKey = trim((string) ($data['api_key'] ?? ''));
        if ($apiKey === '') {
            $apiKey = (string) $existing?->api_key;
        }
        if (preg_match('/\s/', $apiKey)) {
            return back()->withErrors(['api_key' => 'The key cannot contain spaces.']);
        }

        UserLlmCredential::query()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'provider' => $data['provider'],
                'model' => $data['model'],
                'base_url' => $baseUrl,
                'api_key' => $apiKey,
                'key_last4' => substr($apiKey, -4),
            ],
        );

        return redirect()->route('profile.show');
    }

    public function destroy(Request $request): RedirectResponse
    {
        UserLlmCredential::query()->where('user_id', $request->user()?->id)->delete();

        return redirect()->route('profile.show');
    }
}
