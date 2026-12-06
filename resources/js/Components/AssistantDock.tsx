import axios from 'axios';
import React, { useEffect, useRef, useState } from 'react';
import AssistantReply from '@/Components/AssistantReply';
import Checkbox from '@/Components/Checkbox';
import useRoute from '@/Hooks/useRoute';
import useTypedPage from '@/Hooks/useTypedPage';
import { assistantDockOpen, setAssistantDockOpen } from '@/lib/assistantDock';

type Message = {
  id: number;
  role: string;
  body: string;
};

function errorText(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return 'The assistant could not reply.';
  }
  const body = error.response?.data?.errors?.body;
  if (Array.isArray(body) && typeof body[0] === 'string') {
    return body[0];
  }
  if (typeof body === 'string') {
    return body;
  }
  if (typeof error.response?.data?.message === 'string') {
    return error.response.data.message;
  }
  return 'The assistant could not reply.';
}

export default function AssistantDock() {
  const page = useTypedPage();
  const route = useRoute();
  const user = page.props.user;
  const assistant = page.props.assistant;
  const enabled = Boolean(user && assistant?.enabled);
  const onAssistantPage = route().current('assistant.show');
  const [open, setOpen] = useState(assistantDockOpen);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enterSends, setEnterSends] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEnterSends(window.localStorage.getItem('assistant-enter-sends') === '1');
  }, []);

  useEffect(() => {
    if (!open || !enabled || onAssistantPage) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    axios
      .get(route('assistant.messages.index'))
      .then(response => {
        if (!cancelled) {
          setMessages(response.data.messages ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('The assistant could not load this conversation.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, enabled, onAssistantPage]);

  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) {
      return;
    }
    thread.scrollTop = thread.scrollHeight;
  }, [messages, open, sending]);

  if (!enabled || onAssistantPage) {
    return null;
  }

  function toggle(next: boolean) {
    setOpen(next);
    setAssistantDockOpen(next);
  }

  function setEnterToSend(checked: boolean) {
    setEnterSends(checked);
    window.localStorage.setItem('assistant-enter-sends', checked ? '1' : '0');
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      const response = await axios.post(route('assistant.messages.store'), { body });
      setMessages(response.data.messages ?? []);
      setDraft('');
    } catch (sendError) {
      setError(errorText(sendError));
    } finally {
      setSending(false);
    }
  }

  async function clear() {
    setSending(true);
    setError(null);
    try {
      const response = await axios.delete(route('assistant.messages.destroy'));
      setMessages(response.data.messages ?? []);
    } catch (clearError) {
      setError(errorText(clearError));
    } finally {
      setSending(false);
    }
  }

  const label = [assistant?.provider_label, assistant?.model].filter(Boolean).join(' · ');

  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end">
      {open ? (
        <section
          className="mb-3 flex h-[min(32rem,calc(100vh-8rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-xl"
          aria-label="Assistant"
        >
          <header className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
            <div className="min-w-0">
              <p className="font-semibold text-ink">Assistant</p>
              {label ? <p className="truncate text-xs text-ink-muted">{label}</p> : null}
            </div>
            <button
              type="button"
              className="shrink-0 text-sm font-medium text-ink-muted hover:text-ink"
              onClick={() => toggle(false)}
            >
              Hide
            </button>
          </header>
          <div ref={threadRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {loading && messages.length === 0 ? (
              <p className="text-sm text-ink-muted">Loading the conversation.</p>
            ) : null}
            {!loading && messages.length === 0 ? (
              <p className="text-sm text-ink-muted">
                Ask about a rate, an offer, or a payment. Links in a reply open here, and this chat stays in the corner.
              </p>
            ) : null}
            {messages.map(message => (
              <div
                key={message.id}
                className={
                  message.role === 'user'
                    ? 'ml-6 rounded-lg bg-sand px-3 py-2 text-sm text-ink whitespace-pre-wrap'
                    : 'assistant-reply prose prose-sm mr-2 max-w-none text-ink prose-p:my-2 prose-headings:my-2 prose-ul:my-2 prose-ol:my-2 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0'
                }
              >
                {message.role === 'assistant' ? <AssistantReply body={message.body} /> : message.body}
              </div>
            ))}
            {sending ? <p className="text-sm text-ink-muted">Sending</p> : null}
          </div>
          <form
            className="border-t border-[var(--line)] px-4 py-3"
            onSubmit={event => {
              event.preventDefault();
              void send();
            }}
          >
            <label htmlFor="assistant_dock_body" className="sr-only">
              Message
            </label>
            <textarea
              id="assistant_dock_body"
              className="block w-full rounded-md border-gray-300 text-sm shadow-sm focus:border-emerald focus:ring focus:ring-emerald/30"
              rows={2}
              value={draft}
              onChange={event => setDraft(event.currentTarget.value)}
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
                void send();
              }}
              placeholder="What is the Zambia reference rate?"
              disabled={sending}
            />
            {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
            <div className="mt-2 flex items-center justify-between gap-2">
              <label htmlFor="assistant_dock_enter_sends" className="inline-flex items-center gap-2 text-xs text-ink-muted">
                <Checkbox
                  id="assistant_dock_enter_sends"
                  checked={enterSends}
                  onChange={event => setEnterToSend(event.currentTarget.checked)}
                />
                Enter sends
              </label>
              <div className="flex items-center gap-2">
                {messages.length > 0 ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-ink-muted hover:text-ink"
                    onClick={() => void clear()}
                    disabled={sending}
                  >
                    Clear
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="rounded-lg bg-emerald px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                  disabled={sending || draft.trim() === ''}
                >
                  Send
                </button>
              </div>
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          className="rounded-full bg-emerald px-4 py-3 text-sm font-semibold text-white shadow-lg"
          aria-expanded={false}
          onClick={() => toggle(true)}
        >
          Assistant
        </button>
      )}
    </div>
  );
}
