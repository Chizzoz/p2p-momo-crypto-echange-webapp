import { router, useForm } from '@inertiajs/react';
import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import useRoute from '@/Hooks/useRoute';
import AppLayout from '@/Layouts/AppLayout';
import Checkbox from '@/Components/Checkbox';
import InputError from '@/Components/InputError';
import PrimaryButton from '@/Components/PrimaryButton';
import SecondaryButton from '@/Components/SecondaryButton';

type Message = {
  id: number;
  role: string;
  body: string;
};

type Props = {
  enabled: boolean;
  provider_label: string | null;
  model: string | null;
  key_last4: string | null;
  messages: Message[];
};

export default function Show({ enabled, provider_label, model, key_last4, messages }: Props) {
  const route = useRoute();
  const form = useForm({ body: '' });
  const [enterSends, setEnterSends] = useState(false);

  useEffect(() => {
    setEnterSends(window.localStorage.getItem('assistant-enter-sends') === '1');
  }, []);

  function setEnterToSend(checked: boolean) {
    setEnterSends(checked);
    window.localStorage.setItem('assistant-enter-sends', checked ? '1' : '0');
  }

  function send() {
    form.post(route('assistant.messages.store'), {
      preserveScroll: true,
      onSuccess: () => form.reset('body'),
    });
  }

  return (
    <AppLayout
      title="Assistant"
      renderHeader={() => (
        <h2 className="font-semibold text-xl text-gray-800 leading-tight">Assistant</h2>
      )}
    >
      {() => (
      <div className="py-10">
        <div className="max-w-3xl mx-auto sm:px-6 lg:px-8">
          <div className="bg-white shadow sm:rounded-md p-6">
            {enabled ? (
              <p className="text-sm text-gray-600">
                {provider_label} · {model} · key ending {key_last4}.{' '}
                <a href={route('profile.show') + '#assistant-model'} className="text-indigo-600">
                  Change it on your profile.
                </a>
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                Save a Grok, ChatGPT, DeepSeek, Qwen, or other OpenAI-compatible key on your{' '}
                <a href={route('profile.show') + '#assistant-model'} className="text-indigo-600">
                  profile
                </a>{' '}
                to use the assistant. It can look up rates and offers. Paying or listing still happens on those pages.
              </p>
            )}

            <div className="mt-6 space-y-4">
              {messages.map(message => (
                <div
                  key={message.id}
                  className={
                    message.role === 'user'
                      ? 'ml-8 rounded-md bg-gray-100 px-4 py-3 text-sm text-gray-900 whitespace-pre-wrap'
                      : 'assistant-reply prose prose-sm max-w-none mr-8 rounded-md border border-gray-200 px-4 py-3 text-gray-800 prose-p:my-2 prose-headings:my-2 prose-ul:my-2 prose-ol:my-2 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0'
                  }
                >
                  {message.role === 'assistant' ? (
                    <ReactMarkdown
                      components={{
                        a: ({ href, children }) =>
                          href && /^https?:\/\//i.test(href) ? (
                            <a href={href} target="_blank" rel="noreferrer">
                              {children}
                            </a>
                          ) : (
                            <span>{children}</span>
                          ),
                      }}
                    >
                      {message.body}
                    </ReactMarkdown>
                  ) : (
                    message.body
                  )}
                </div>
              ))}
            </div>

            {enabled ? (
              <form
                className="mt-6"
                onSubmit={event => {
                  event.preventDefault();
                  send();
                }}
              >
                <label htmlFor="assistant_body" className="sr-only">
                  Message
                </label>
                <textarea
                  id="assistant_body"
                  className="block w-full border-gray-300 focus:border-indigo-300 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 rounded-md shadow-sm"
                  rows={3}
                  value={form.data.body}
                  onChange={event => form.setData('body', event.currentTarget.value)}
                  onKeyDown={event => {
                    if (
                      !enterSends ||
                      event.key !== 'Enter' ||
                      event.shiftKey ||
                      event.nativeEvent.isComposing
                    ) {
                      return;
                    }
                    event.preventDefault();
                    if (!form.processing && form.data.body.trim() !== '') {
                      send();
                    }
                  }}
                  placeholder="What is the Zambia reference rate?"
                  required
                />
                <InputError message={form.errors.body} className="mt-2" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor="assistant_enter_sends" className="inline-flex items-center gap-2 text-sm text-gray-600">
                    <Checkbox
                      id="assistant_enter_sends"
                      checked={enterSends}
                      onChange={event => setEnterToSend(event.currentTarget.checked)}
                    />
                    Enter sends
                    <span className="text-gray-400">Shift+Enter for a new line</span>
                  </label>
                  <div className="flex items-center gap-3">
                    {messages.length > 0 ? (
                      <SecondaryButton
                        type="button"
                        onClick={() => router.delete(route('assistant.messages.destroy'))}
                      >
                        Clear
                      </SecondaryButton>
                    ) : null}
                    <PrimaryButton className={form.processing ? 'opacity-25' : ''} disabled={form.processing}>
                      {form.processing ? 'Sending' : 'Send'}
                    </PrimaryButton>
                  </div>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>
      )}
    </AppLayout>
  );
}
