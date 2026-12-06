import { router, useForm } from '@inertiajs/react';
import React from 'react';
import useRoute from '@/Hooks/useRoute';
import FormSection from '@/Components/FormSection';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';

type Provider = {
  id: string;
  label: string;
  models: Array<{ id: string; label: string }>;
  needs_base_url: boolean;
};

type Credential = {
  provider: string;
  model: string;
  base_url: string | null;
  key_last4: string;
};

type Props = {
  providers: Provider[];
  credential: Credential | null;
};

const fieldClass =
  'mt-1 block w-full border-gray-300 focus:border-indigo-300 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 rounded-md shadow-sm';

export default function LlmAccessForm({ providers, credential }: Props) {
  const route = useRoute();
  const first = providers[0];
  const form = useForm({
    provider: credential?.provider || first?.id || 'grok',
    model: credential?.model || first?.models[0]?.id || '',
    base_url: credential?.base_url || '',
    api_key: '',
  });

  const selected = providers.find(provider => provider.id === form.data.provider) || first;

  function onProvider(providerId: string) {
    const provider = providers.find(item => item.id === providerId);
    form.setData(data => ({
      ...data,
      provider: providerId,
      model: provider?.models[0]?.id || data.model,
      base_url: provider?.needs_base_url ? data.base_url : '',
    }));
  }

  function save() {
    form.put(route('user.llm-credential.store'), {
      preserveScroll: true,
      onSuccess: () => form.setData('api_key', ''),
    });
  }

  return (
    <div id="assistant-model">
      <FormSection
        onSubmit={save}
        title="Assistant model"
        description="Bring your own model key to open the assistant. The key stays encrypted on this site and is sent only to the provider you choose. The assistant can look up rates, offers, and markets. It cannot move money."
        renderActions={() => (
          <>
            {credential ? (
              <SecondaryButton
                type="button"
                className="mr-3"
                onClick={() => router.delete(route('user.llm-credential.destroy'), { preserveScroll: true })}
              >
                Remove key
              </SecondaryButton>
            ) : null}
            <PrimaryButton className={form.processing ? 'opacity-25' : ''} disabled={form.processing}>
              Save model key
            </PrimaryButton>
          </>
        )}
      >
        <div className="col-span-6 sm:col-span-4">
          <InputLabel htmlFor="llm_provider" value="Provider" />
          <select
            id="llm_provider"
            className={fieldClass}
            value={form.data.provider}
            onChange={event => onProvider(event.currentTarget.value)}
          >
            {providers.map(provider => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-gray-600">
            Grok, ChatGPT, DeepSeek, and Qwen use their public APIs. Cursor does not offer a key this site can call.
            Other is any OpenAI-compatible endpoint, including a China or workspace Qwen address.
          </p>
          <InputError message={form.errors.provider} className="mt-2" />
        </div>

        {selected && selected.models.length > 0 ? (
          <div className="col-span-6 sm:col-span-4">
            <InputLabel htmlFor="llm_model" value="Model" />
            <select
              id="llm_model"
              className={fieldClass}
              value={selected.models.some(model => model.id === form.data.model) ? form.data.model : ''}
              onChange={event => form.setData('model', event.currentTarget.value)}
            >
              {selected.models.some(model => model.id === form.data.model) ? null : (
                <option value={form.data.model}>{form.data.model}</option>
              )}
              {selected.models.map(model => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
            <InputError message={form.errors.model} className="mt-2" />
          </div>
        ) : (
          <div className="col-span-6 sm:col-span-4">
            <InputLabel htmlFor="llm_model" value="Model id" />
            <TextInput
              id="llm_model"
              className="mt-1 block w-full"
              value={form.data.model}
              onChange={event => form.setData('model', event.currentTarget.value)}
              placeholder="gpt-6.2-astra"
              required
            />
            <InputError message={form.errors.model} className="mt-2" />
          </div>
        )}

        {selected?.needs_base_url ? (
          <div className="col-span-6 sm:col-span-4">
            <InputLabel htmlFor="llm_base_url" value="Base URL" />
            <TextInput
              id="llm_base_url"
              className="mt-1 block w-full"
              value={form.data.base_url}
              onChange={event => form.setData('base_url', event.currentTarget.value)}
              placeholder="https://api.example.com/v1"
              required
            />
            <InputError message={form.errors.base_url} className="mt-2" />
          </div>
        ) : null}

        <div className="col-span-6 sm:col-span-4">
          <InputLabel htmlFor="llm_api_key" value="API key" />
          <TextInput
            id="llm_api_key"
            type="password"
            className="mt-1 block w-full"
            value={form.data.api_key}
            onChange={event => form.setData('api_key', event.currentTarget.value)}
            autoComplete="new-password"
            placeholder={credential ? 'Leave blank to keep the saved key' : ''}
            required={!credential}
          />
          {credential ? (
            <p className="mt-2 text-xs text-gray-600">Saved key ends in {credential.key_last4}.</p>
          ) : null}
          <InputError message={form.errors.api_key} className="mt-2" />
        </div>
      </FormSection>
    </div>
  );
}
