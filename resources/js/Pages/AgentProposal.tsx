import { Link } from '@inertiajs/react';
import axios from 'axios';
import { ethers } from 'ethers';
import React, { useState } from 'react';
import useRoute from '@/Hooks/useRoute';
import AppLayout from '@/Layouts/AppLayout';
import {
  ensureSepoliaChain,
  ensureUsdtAllowance,
  formatTxError,
  getBrowserSigner,
  getEmpiyaPayments,
} from '@/lib/contracts';
import { chainConfig } from '@/lib/chain';
import { parseUsdt } from '@/lib/units';

type ProposalView = {
  id: string;
  kind: 'pay_with_usdt' | 'buy_usdt';
  status: string;
  usdt_amount: string;
  fiat_amount: string;
  currency: string;
  quote: { rate: string; expires_at: string };
  recipient: {
    e164: string;
    network_slug: string | null;
    network_label: string | null;
  } | null;
  offer_id: string | null;
  buyer_address: string | null;
  approval: string;
  momo_transfer_id: number | null;
  transaction_id: number | null;
};

type Props = {
  proposal: ProposalView;
  canApprove: boolean;
  rejection: string | null;
};

export default function AgentProposal({ proposal, canApprove, rejection }: Props) {
  const route = useRoute();
  const [current, setCurrent] = useState(proposal);
  const [allowed, setAllowed] = useState(canApprove);
  const [notice, setNotice] = useState(rejection || '');
  const [busy, setBusy] = useState(false);

  const pay = current.kind === 'pay_with_usdt';

  async function approveBuy() {
    setBusy(true);
    setNotice('');
    try {
      const { data } = await axios.post(route('agent.proposals.approve', current.id), {});
      setCurrent(data.proposal);
      setAllowed(false);
      setNotice(data.message || 'Buy requested.');
    } catch (error: any) {
      setNotice(error?.response?.data?.message || 'Could not approve this buy request.');
    } finally {
      setBusy(false);
    }
  }

  async function approvePay() {
    setBusy(true);
    setNotice('Approving USDT and calling EmpiyaPayments.pay…');
    try {
      await ensureSepoliaChain();
      const signer = await getBrowserSigner();
      const payer = await signer.getAddress();
      const payments = getEmpiyaPayments(signer);
      const paymentsAddress = chainConfig.empiyaPayments();
      if (!paymentsAddress) {
        throw new Error('EmpiyaPayments address is not configured.');
      }

      const amountBn = parseUsdt(current.usdt_amount);
      await ensureUsdtAllowance(payer, paymentsAddress, amountBn, signer);

      const paymentId = ethers.utils.hexlify(ethers.utils.randomBytes(32));
      const payTx = await payments.pay(paymentId, amountBn);
      await payTx.wait();

      setNotice('On-chain pay confirmed. Starting the mobile-money payout…');
      const { data } = await axios.post(route('agent.proposals.approve', current.id), {
        payment_id: paymentId,
      });
      setCurrent(data.proposal);
      setAllowed(false);
      setNotice(data.message || 'MoMo payout started.');
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message || null;
      setNotice(apiMessage || formatTxError(error) || 'Approval failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppLayout
      title="Approve agent proposal"
      renderHeader={() => (
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Approve agent proposal</h2>
          <p className="text-sm text-ink-muted">
            An agent prepared this trade. Confirming it is the step that starts the existing payment path.
          </p>
        </div>
      )}
    >
      {() => (
        <div className="py-8">
          <div className="mx-auto max-w-xl px-4 sm:px-6">
            <div className="rounded-2xl border border-[var(--line)] bg-white p-6 shadow-soft">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {pay ? 'Pay with USDT' : 'Buy USDT'} · {current.status.replaceAll('_', ' ')}
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <Row label="USDT" value={current.usdt_amount} />
                <Row label={current.currency || 'Fiat'} value={current.fiat_amount} />
                <Row label="Rate" value={current.quote.rate ? `${current.quote.rate} ${current.currency} per USDT` : '—'} />
                {pay ? (
                  <>
                    <Row label="Recipient" value={current.recipient?.e164 || '—'} />
                    <Row
                      label="Network"
                      value={current.recipient?.network_label || current.recipient?.network_slug || '—'}
                    />
                  </>
                ) : (
                  <>
                    <Row label="Offer" value={current.offer_id || '—'} />
                    <Row label="Buyer" value={current.buyer_address || '—'} />
                  </>
                )}
              </dl>
              {current.approval ? (
                <p className="mt-4 text-sm text-ink-muted">{current.approval}</p>
              ) : null}

              {notice ? (
                <p className="mt-4 rounded-lg bg-paper px-3 py-2 text-sm text-ink">{notice}</p>
              ) : null}

              {current.status === 'approved' ? (
                <div className="mt-5 flex flex-wrap gap-3">
                  {current.transaction_id ? (
                    <Link
                      href={route('listings')}
                      className="rounded-lg bg-emerald px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-deep"
                    >
                      Open the listing
                    </Link>
                  ) : null}
                  {current.momo_transfer_id ? (
                    <Link
                      href={route('pay.history')}
                      className="rounded-lg bg-emerald px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-deep"
                    >
                      Payout history
                    </Link>
                  ) : null}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!allowed || busy}
                  onClick={pay ? approvePay : approveBuy}
                  className="mt-5 w-full rounded-lg bg-emerald px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-deep disabled:opacity-60"
                >
                  {busy ? 'Waiting…' : pay ? 'Approve and lock USDT' : 'Approve buy request'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="max-w-[16rem] break-all text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}
