import { Link, router } from '@inertiajs/react';
import axios from 'axios';
import { ethers } from 'ethers';
import React, { useEffect, useRef, useState } from 'react';
import ExplorerTxLink from '@/Components/ExplorerTxLink';
import EnsAddress from '@/Components/EnsAddress';
import WaitingIndicator from '@/Components/WaitingIndicator';
import useRoute from '@/Hooks/useRoute';
import AppLayout from '@/Layouts/AppLayout';
import {
  assertDepositAllowed,
  assertUsdtBalance,
  ensureSepoliaChain,
  ensureUsdtAllowance,
  formatTxError,
  getBrowserSigner,
  getEmpiyaP2P,
  getEmpiyaPayments,
} from '@/lib/contracts';
import { chainConfig } from '@/lib/chain';
import { parseUsdt } from '@/lib/units';

type ProposalView = {
  id: string;
  kind: string;
  status: string;
  usdt_amount: string;
  fiat_amount: string;
  currency: string;
  unit_price?: string;
  token_id?: number | null;
  momo_payment?: string | null;
  mobile_number?: string | null;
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
  explorer_url?: string | null;
};

type Props = {
  proposal: ProposalView;
  canApprove: boolean;
  rejection: string | null;
};

const PIN_WAIT =
  'Approve the MoMo PIN prompt on your phone. Waiting for deposit confirmation…';

function watchingMomoDeposit(proposal: ProposalView): boolean {
  return (
    proposal.kind === 'sell_momo' &&
    proposal.status === 'approved' &&
    Boolean(proposal.momo_transfer_id)
  );
}

export default function AgentProposal({ proposal, canApprove, rejection }: Props) {
  const route = useRoute();
  const [current, setCurrent] = useState(proposal);
  const [allowed, setAllowed] = useState(canApprove);
  const [notice, setNotice] = useState(watchingMomoDeposit(proposal) ? PIN_WAIT : rejection || '');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(watchingMomoDeposit(proposal));
  const pollTimerRef = useRef<number | null>(null);

  const pay = current.kind === 'pay_with_usdt';
  const listing = current.kind === 'sell_momo' || current.kind === 'sell_usdt';
  const watchDeposit = watchingMomoDeposit(current);

  useEffect(() => {
    if (!watchDeposit || !current.momo_transfer_id) {
      return;
    }

    const transferId = current.momo_transfer_id;
    let cancelled = false;

    async function poll(first: boolean) {
      try {
        const { data } = await axios.get(route('momo_transfers.status', transferId), {
          timeout: first ? 60000 : 15000,
        });
        if (cancelled) {
          return;
        }
        const status = String(data.transfer?.status || '').toUpperCase();
        if (status === 'COMPLETED') {
          setWaiting(false);
          setNotice('Deposit confirmed. The MoMo offer is open.');
          return;
        }
        if (status === 'FAILED') {
          setWaiting(false);
          setNotice('The mobile-money deposit failed. The offer was not opened.');
          return;
        }
        setWaiting(true);
        setNotice(PIN_WAIT);
        pollTimerRef.current = window.setTimeout(() => void poll(false), 8000);
      } catch {
        if (cancelled) {
          return;
        }
        setWaiting(true);
        setNotice(PIN_WAIT);
        pollTimerRef.current = window.setTimeout(() => void poll(false), 8000);
      }
    }

    setWaiting(true);
    setNotice(PIN_WAIT);
    void poll(true);

    return () => {
      cancelled = true;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [watchDeposit, current.momo_transfer_id, route]);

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

  async function approveSellMomo() {
    setBusy(true);
    setWaiting(true);
    setNotice('Starting MoMo deposit — approve the prompt on your phone…');
    try {
      const { data } = await axios.post(
        route('agent.proposals.approve', current.id),
        {},
        { timeout: 60000 },
      );
      setCurrent(data.proposal);
      setAllowed(false);
      if (!data.proposal?.momo_transfer_id) {
        setWaiting(false);
        setNotice(data.message || 'Mobile-money request sent.');
      }
    } catch (error: any) {
      const timedOut =
        error?.code === 'ECONNABORTED' ||
        String(error?.message || '').toLowerCase().includes('timeout');
      if (timedOut) {
        setNotice('Still waiting for the mobile-money request. Checking again…');
        router.reload({
          only: ['proposal', 'canApprove', 'rejection'],
          onSuccess: page => {
            const next = page.props.proposal as ProposalView;
            setCurrent(next);
            setAllowed(Boolean(page.props.canApprove));
            if (!next?.momo_transfer_id) {
              setWaiting(false);
            }
          },
        });
      } else {
        setWaiting(false);
        setNotice(
          error?.response?.data?.message || 'Could not start the mobile-money request.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function approveSellUsdt() {
    setBusy(true);
    setNotice('Confirm the USDT deposit in MetaMask…');
    try {
      const amount = parseUsdt(current.usdt_amount);
      if (amount.lte(0)) {
        throw new Error('This proposal has no USDT amount.');
      }
      const price = Number(current.unit_price);
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('This proposal has no unit price.');
      }
      const tokenId = Number(current.token_id);
      if (!Number.isInteger(tokenId) || tokenId <= 0) {
        throw new Error('USDT is not configured for this listing.');
      }
      if (!current.momo_payment) {
        throw new Error('Your profile mobile network is missing.');
      }

      await ensureSepoliaChain();
      const signer = await getBrowserSigner();
      const sellerAddress = await signer.getAddress();
      const empiyaP2P = getEmpiyaP2P(signer);
      const p2pAddress = chainConfig.empiyaP2P();
      if (!p2pAddress) {
        throw new Error('EmpiyaP2P address is not configured.');
      }

      await assertUsdtBalance(sellerAddress, amount, signer);
      await assertDepositAllowed(amount, signer);
      await ensureUsdtAllowance(sellerAddress, p2pAddress, amount, signer);

      const tx = await empiyaP2P.deposit(amount);
      await tx.wait();

      const txs = await empiyaP2P.getUserTransactions();
      const lastKey = txs.length > 0 ? txs.length - 1 : undefined;
      const last = lastKey !== undefined ? txs[lastKey] : undefined;
      if (lastKey === undefined || !last?.transactionNumber) {
        throw new Error('Deposit confirmed, but the listing key could not be read.');
      }

      const saved = await axios.post(route('store_transaction'), {
        transaction_key: lastKey,
        transaction_number: String(last.transactionNumber),
        amount: Number(current.usdt_amount),
        status: Number(last.status ?? 0),
        recipient: String(last.recipient || sellerAddress),
        tx_hash: tx.hash,
        momo_payment: current.momo_payment,
        token_id: tokenId,
        price,
        currency: current.currency,
      });

      const { data } = await axios.post(route('agent.proposals.approve', current.id), {
        transaction_id: saved.data?.id,
      });
      setCurrent(data.proposal);
      setAllowed(false);
      setNotice(data.message || 'Sell USDT listing saved.');
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message || null;
      setNotice(apiMessage || formatTxError(error) || 'Could not deposit the listing.');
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
        tx_hash: payTx.hash,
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
            <Link
              href={route('agent.proposals.index')}
              className="mb-4 inline-flex text-sm font-semibold text-emerald-deep hover:underline"
            >
              Proposals
            </Link>
            <div className="rounded-2xl border border-[var(--line)] bg-white p-6 shadow-soft">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {kindLabel(current.kind)} · {current.status.replaceAll('_', ' ')}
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
                ) : listing ? (
                  <>
                    <Row
                      label="Unit price"
                      value={current.unit_price ? `${current.unit_price} ${current.currency} per USDT` : '—'}
                    />
                    {current.kind === 'sell_momo' ? (
                      <Row label="Mobile number" value={current.mobile_number || '—'} />
                    ) : null}
                  </>
                ) : (
                  <>
                    <Row label="Offer" value={current.offer_id || '—'} />
                    <Row
                      label="Buyer"
                      value={
                        current.buyer_address ? (
                          <EnsAddress address={current.buyer_address} />
                        ) : (
                          '—'
                        )
                      }
                    />
                  </>
                )}
              </dl>
              {current.approval ? (
                <p className="mt-4 text-sm text-ink-muted">{current.approval}</p>
              ) : null}

              {waiting ? (
                <div className="mt-4">
                  <WaitingIndicator message={notice || PIN_WAIT} />
                </div>
              ) : notice ? (
                <p className="mt-4 rounded-lg bg-paper px-3 py-2 text-sm text-ink">{notice}</p>
              ) : null}
              {current.explorer_url ? (
                <div className="mt-3">
                  <ExplorerTxLink href={current.explorer_url} />
                </div>
              ) : null}

              {current.status === 'approved' ? (
                <div className="mt-5 flex flex-wrap gap-3">
                  {current.kind === 'sell_momo' ? (
                    <Link
                      href={route('buy_orders.index')}
                      className="rounded-lg bg-emerald px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-deep"
                    >
                      Open MoMo offers
                    </Link>
                  ) : null}
                  {current.kind === 'sell_usdt' || current.transaction_id ? (
                    <Link
                      href={route('listings')}
                      className="rounded-lg bg-emerald px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-deep"
                    >
                      Open the listing
                    </Link>
                  ) : null}
                  {current.kind === 'pay_with_usdt' && current.momo_transfer_id ? (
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
                  onClick={
                    current.kind === 'sell_usdt'
                      ? approveSellUsdt
                      : current.kind === 'sell_momo'
                        ? approveSellMomo
                        : pay
                          ? approvePay
                          : approveBuy
                  }
                  className="mt-5 w-full rounded-lg bg-emerald px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-deep disabled:opacity-60"
                >
                  {buttonLabel(current.kind, busy)}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

function kindLabel(kind: string): string {
  if (kind === 'pay_with_usdt') return 'Pay with USDT';
  if (kind === 'buy_usdt') return 'Buy USDT';
  if (kind === 'sell_momo') return 'Sell MoMo';
  if (kind === 'sell_usdt') return 'Sell USDT';
  return kind;
}

function buttonLabel(kind: string, busy: boolean): string {
  if (busy) return 'Waiting…';
  if (kind === 'pay_with_usdt') return 'Approve and lock USDT';
  if (kind === 'sell_momo') return 'Approve and request MoMo';
  if (kind === 'sell_usdt') return 'Approve and deposit USDT';
  return 'Approve buy request';
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="max-w-[16rem] break-all text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}
