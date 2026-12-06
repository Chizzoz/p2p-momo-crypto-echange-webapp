import { Link } from '@inertiajs/react';
import React from 'react';
import useRoute from '@/Hooks/useRoute';
import AppLayout from '@/Layouts/AppLayout';

type ProposalRow = {
  id: string;
  kind: string;
  status: string;
  usdt_amount: string;
  fiat_amount: string;
  currency: string;
  rate: string;
  as_of: string;
  validated: boolean;
  sources: string[];
  recipient_hint: string | null;
  created_at: string | null;
};

type Props = {
  proposals: ProposalRow[];
  status?: 'pending' | 'confirmed' | 'all';
};

const FILTERS = [
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'all', label: 'All' },
] as const;

export default function AgentProposals({ proposals, status = 'pending' }: Props) {
  const route = useRoute();

  return (
    <AppLayout
      title="Agent proposals"
      renderHeader={() => (
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Proposals</h2>
          <p className="text-sm text-ink-muted">
            {status === 'confirmed'
              ? 'Proposals you already confirmed.'
              : status === 'all'
                ? 'Pending and confirmed proposals on this account.'
                : 'Listings and payments waiting for your approval. Opening one is where you confirm it.'}
          </p>
        </div>
      )}
    >
      {() => (
        <div className="py-8">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <div className="mb-4 flex flex-wrap gap-2">
              {FILTERS.map(filter => (
                <Link
                  key={filter.id}
                  href={
                    filter.id === 'pending'
                      ? route('agent.proposals.index')
                      : `${route('agent.proposals.index')}?status=${filter.id}`
                  }
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                    status === filter.id
                      ? 'bg-emerald text-white'
                      : 'border border-[var(--line)] bg-white text-ink hover:border-emerald'
                  }`}
                >
                  {filter.label}
                </Link>
              ))}
            </div>
            {proposals.length === 0 ? (
              <p className="rounded-2xl border border-[var(--line)] bg-white p-6 text-sm text-ink-muted">
                {status === 'confirmed'
                  ? 'No confirmed proposals yet.'
                  : status === 'all'
                    ? 'No proposals yet.'
                    : 'No proposals are waiting for your approval.'}
              </p>
            ) : (
              <ul className="space-y-3">
                {proposals.map(proposal => (
                  <li key={proposal.id} className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-soft">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        {kindLabel(proposal.kind)} · {statusLabel(proposal.status)}
                      </p>
                      <p className="text-sm font-semibold text-ink">
                        {proposal.usdt_amount} USDT
                        {proposal.fiat_amount ? ` · ${proposal.fiat_amount} ${proposal.currency}` : ''}
                      </p>
                    </div>
                    <p className="mt-2 text-sm text-ink">
                      {proposal.rate ? `${proposal.rate} ${proposal.currency} per USDT` : 'No rate stored'}
                      {proposal.validated ? '' : ' · not validated'}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {proposal.sources.length > 0 ? `Sources: ${proposal.sources.join(', ')}` : 'No source list'}
                      {proposal.as_of ? ` · as of ${proposal.as_of}` : ''}
                      {proposal.recipient_hint
                        ? ` · ${proposal.kind === 'sell_momo' ? proposal.recipient_hint : `recipient ${proposal.recipient_hint}`}`
                        : ''}
                      {proposal.created_at ? ` · ${proposal.created_at}` : ''}
                    </p>
                    <Link
                      href={route('agent.proposals.review', proposal.id)}
                      className="mt-3 inline-flex text-sm font-semibold text-emerald-deep hover:underline"
                    >
                      Open proposal
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function statusLabel(status: string): string {
  if (status === 'awaiting_approval') return 'pending';
  if (status === 'approved') return 'confirmed';
  if (status === 'approving') return 'confirming';
  return status.replaceAll('_', ' ');
}

function kindLabel(kind: string): string {
  if (kind === 'pay_with_usdt') return 'Pay with USDT';
  if (kind === 'buy_usdt') return 'Buy USDT';
  if (kind === 'sell_momo') return 'Sell MoMo';
  if (kind === 'sell_usdt') return 'Sell USDT';
  return kind;
}
