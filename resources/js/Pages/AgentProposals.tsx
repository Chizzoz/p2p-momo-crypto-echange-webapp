import { Link } from '@inertiajs/react';
import React from 'react';
import useRoute from '@/Hooks/useRoute';
import AppLayout from '@/Layouts/AppLayout';

type ProposalRow = {
  id: string;
  kind: 'pay_with_usdt' | 'buy_usdt';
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
};

export default function AgentProposals({ proposals }: Props) {
  const route = useRoute();

  return (
    <AppLayout
      title="Agent proposals"
      renderHeader={() => (
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Agent proposals</h2>
          <p className="text-sm text-ink-muted">
            Quotes an agent prepared. The rate sources are the provenance. Approving one still happens on its own page.
          </p>
        </div>
      )}
    >
      {() => (
        <div className="py-8">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            {proposals.length === 0 ? (
              <p className="rounded-2xl border border-[var(--line)] bg-white p-6 text-sm text-ink-muted">
                No proposals stored yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {proposals.map(proposal => (
                  <li key={proposal.id} className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-soft">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        {proposal.kind === 'pay_with_usdt' ? 'Pay with USDT' : 'Buy USDT'} · {proposal.status.replaceAll('_', ' ')}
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
                      {proposal.recipient_hint ? ` · recipient ${proposal.recipient_hint}` : ''}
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
