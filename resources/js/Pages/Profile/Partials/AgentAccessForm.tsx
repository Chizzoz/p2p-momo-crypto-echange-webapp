import { router, useForm } from '@inertiajs/react';
import React, { useState } from 'react';
import useRoute from '@/Hooks/useRoute';
import ActionMessage from '@/Components/ActionMessage';
import FormSection from '@/Components/FormSection';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';
import TextInput from '@/Components/TextInput';

type AgentKeyRow = {
  id: number;
  name: string;
  prefix: string;
  allowlist: string[];
  created_at: string | null;
  last_used_at: string | null;
};

type IssuedKey = {
  name: string;
  token: string;
  mcp_json: string;
};

type Props = {
  keys: AgentKeyRow[];
  issued: IssuedKey | null;
};

export default function AgentAccessForm({ keys, issued }: Props) {
  const route = useRoute();
  const form = useForm({ name: 'My agent' });
  const [copied, setCopied] = useState<'token' | 'json' | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  function createKey() {
    form.post(route('user.agent-keys.store'), {
      preserveScroll: true,
      onSuccess: () => form.setData('name', 'My agent'),
    });
  }

  function markCopied(kind: 'token' | 'json') {
    setCopyFailed(false);
    setCopied(kind);
    window.setTimeout(() => {
      setCopied(current => (current === kind ? null : current));
    }, 2000);
  }

  function copyField(kind: 'token' | 'json') {
    const id = kind === 'token' ? 'issued_agent_key' : 'issued_mcp_json';
    const el = document.getElementById(id);
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      setCopyFailed(true);
      return;
    }

    // The page is often served over plain HTTP, where navigator.clipboard is missing.
    // Selecting the field and copying stays inside the click, so it works there.
    el.focus();
    el.select();
    try {
      el.setSelectionRange(0, el.value.length);
    } catch {
      // A few input types reject a programmatic selection.
    }

    if (document.execCommand('copy')) {
      markCopied(kind);
      return;
    }

    const value = el.value;
    if (!navigator.clipboard?.writeText) {
      setCopied(null);
      setCopyFailed(true);
      return;
    }

    void navigator.clipboard.writeText(value).then(
      () => markCopied(kind),
      () => {
        setCopied(null);
        setCopyFailed(true);
      },
    );
  }

  return (
    <div>
      {issued ? (
        <div className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-gray-900">
            {issued.name} is ready. Copy this key now. It is not shown again.
          </p>
          <div className="mt-3">
            <InputLabel htmlFor="issued_agent_key" value="API key" />
            <div className="mt-1 flex gap-2">
              <TextInput
                id="issued_agent_key"
                className="block w-full font-mono text-xs"
                value={issued.token}
                readOnly
              />
              <SecondaryButton type="button" onClick={() => copyField('token')}>
                {copied === 'token' ? 'Copied' : 'Copy'}
              </SecondaryButton>
            </div>
          </div>
          <div className="mt-4">
            <InputLabel htmlFor="issued_mcp_json" value="MCP client configuration" />
            <textarea
              id="issued_mcp_json"
              readOnly
              className="mt-1 block w-full rounded-md border-gray-300 font-mono text-xs shadow-sm"
              rows={16}
              value={issued.mcp_json}
            />
            <div className="mt-2 flex justify-end">
              <SecondaryButton type="button" onClick={() => copyField('json')}>
                {copied === 'json' ? 'Copied' : 'Copy JSON'}
              </SecondaryButton>
            </div>
            {copyFailed ? (
              <p className="mt-2 text-xs text-red-600">
                Copy failed. Select the text and copy it manually.
              </p>
            ) : null}
            <p className="mt-2 text-xs text-gray-600">
              Paste this into the MCP client for this project. It runs{' '}
              <span className="font-mono">npm --prefix packages/empiya-agent start</span> from the checkout root. The key is sent to
              this site. Prepared trades still wait for your approval in the browser.
            </p>
          </div>
        </div>
      ) : null}

      <FormSection
        onSubmit={createKey}
        title="Agent access"
        description="Create a key for one MCP client. It can read markets, quote a price, and prepare a trade for you to approve. Payouts are limited to the mobile number on your profile, 25 USDT at a time and 50 USDT in a UTC day."
        renderActions={() => (
          <>
            <ActionMessage on={form.recentlySuccessful} className="mr-3">
              Key created.
            </ActionMessage>
            <PrimaryButton
              className={form.processing ? 'opacity-25' : ''}
              disabled={form.processing}
            >
              Create API key
            </PrimaryButton>
          </>
        )}
      >
        <div className="col-span-6 sm:col-span-4">
          <InputLabel htmlFor="agent_key_name" value="Key name" />
          <TextInput
            id="agent_key_name"
            className="mt-1 block w-full"
            value={form.data.name}
            onChange={e => form.setData('name', e.currentTarget.value)}
            required
          />
          <InputError message={form.errors.name} className="mt-2" />
        </div>
      </FormSection>

      {keys.length > 0 ? (
        <div className="mt-6 md:grid md:grid-cols-3 md:gap-6">
          <div className="md:col-start-2 md:col-span-2">
            <ul className="divide-y divide-gray-200 overflow-hidden rounded-md bg-white shadow">
              {keys.map(key => (
                <li key={key.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{key.name}</p>
                    <p className="font-mono text-xs text-gray-500">{key.prefix}…</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {key.allowlist.length > 0
                        ? `Payouts to ${key.allowlist.join(', ')}`
                        : 'No profile mobile number, so payouts are refused.'}
                    </p>
                  </div>
                  <SecondaryButton
                    type="button"
                    onClick={() =>
                      router.delete(route('user.agent-keys.destroy', key.id), {
                        preserveScroll: true,
                      })
                    }
                  >
                    Revoke
                  </SecondaryButton>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
