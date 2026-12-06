import { Link } from '@inertiajs/react';
import React from 'react';
import ListingCard from '@/Components/ListingCard';
import MarketsDirectory from '@/Components/MarketsDirectory';
import MoMoListingCard, {
  MoMoOrderRow,
} from '@/Components/MoMoListingCard';
import MarketingLayout from '@/Layouts/MarketingLayout';
import useRoute from '@/Hooks/useRoute';
import useTypedPage from '@/Hooks/useTypedPage';
import { CountryOption, PaymentMethodOption } from '@/types';

function WelcomeContent() {
  const page = useTypedPage();
  const route = useRoute();

  const listings = (page.props.all_transactions as any[]) || [];
  const momoOffers = (page.props.momo_offers as MoMoOrderRow[]) || [];
  const countries = (page.props.countries as CountryOption[]) || [];
  const paymentMethods =
    (page.props.payment_methods as PaymentMethodOption[]) || [];
  const rateSummary = (page.props.reference_rate_summary as {
    fetched_at: string | null;
    count: number;
    quotes: { pair: string; quote: string; quote_name: string; rate: string }[];
  }) || { fetched_at: null, count: 0, quotes: [] };

  return (
    <>
      <section className="relative overflow-hidden">
        <div
          className="hero-atmosphere pointer-events-none absolute inset-0 -z-10"
          aria-hidden="true"
        >
          <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-mint/80 blur-3xl" />
          <div className="absolute right-0 top-0 h-[28rem] w-[28rem] rounded-full bg-accent/30 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-emerald/10 blur-3xl" />
        </div>

        <div className="mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:pb-28 lg:pt-24">
          <div>
            <p className="hero-rise font-display text-sm font-semibold uppercase tracking-[0.18em] text-emerald">
              e-Mpiya
            </p>
            <h1 className="hero-rise-delay mt-4 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-ink text-balance sm:text-5xl lg:text-6xl">
              Trade or pay with USDT and mobile money
            </h1>
            <p className="hero-rise-delay-2 mt-5 max-w-xl text-lg text-ink-muted">
              Escrow when you exchange, redeem when you pay — built for African
              wallets you already use.
            </p>
            <div className="hero-rise-delay-2 mt-8 flex flex-wrap gap-3">
              <Link
                href={route('listings')}
                className="inline-flex items-center justify-center rounded-lg bg-emerald px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-deep"
              >
                Sell USDT
              </Link>
              <Link
                href={route('buy_orders.index')}
                className="inline-flex items-center justify-center rounded-lg border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:border-emerald hover:text-emerald-deep"
              >
                Sell MoMo
              </Link>
              <Link
                href={route('pay')}
                className="inline-flex items-center justify-center rounded-lg border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink transition hover:border-emerald hover:text-emerald-deep"
              >
                Pay with USDT
              </Link>
            </div>
          </div>

          <div className="hero-rise-delay relative min-h-[18rem] overflow-hidden rounded-[2rem] border border-[var(--line)] bg-ink shadow-soft">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(200,245,66,0.35),transparent_45%),radial-gradient(circle_at_80%_70%,rgba(13,122,95,0.55),transparent_50%)]" />
            <div className="relative flex h-full flex-col justify-between p-6 text-white sm:p-8">
              <div>
                <p className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-accent">
                  Escrow protected
                </p>
                <p className="mt-3 max-w-sm font-display text-2xl font-bold leading-snug sm:text-3xl">
                  USDT stays locked until mobile money lands.
                </p>
              </div>
              <div className="grid gap-3 text-sm text-white/80 sm:grid-cols-3">
                <div className="rounded-xl bg-white/10 px-3 py-3 backdrop-blur">
                  Sell USDT
                </div>
                <div className="rounded-xl bg-white/10 px-3 py-3 backdrop-blur">
                  Sell MoMo
                </div>
                <div className="rounded-xl bg-white/10 px-3 py-3 backdrop-blur">
                  Pay with USDT
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="use-cases" className="border-t border-[var(--line)] bg-white/60 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            Three ways to move value
          </h2>
          <p className="mt-3 max-w-2xl text-ink-muted">
            Pick the path that matches your intent. Same rails: wallet, MoMo, and escrow.
          </p>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            <Link
              href={route('listings')}
              className="group rounded-2xl border border-[var(--line)] bg-paper p-6 transition hover:border-emerald"
            >
              <p className="font-display text-xl font-bold text-ink">Sell USDT</p>
              <p className="mt-3 text-sm text-ink-muted">
                Exchange USDT for mobile money. Lock USDT in escrow at your rate.
                When someone pays MoMo, you receive fiat.
              </p>
              <span className="mt-6 inline-flex text-sm font-semibold text-emerald group-hover:underline">
                Browse USDT offers →
              </span>
            </Link>
            <Link
              href={route('buy_orders.index')}
              className="group rounded-2xl border border-[var(--line)] bg-paper p-6 transition hover:border-emerald"
            >
              <p className="font-display text-xl font-bold text-ink">Sell MoMo</p>
              <p className="mt-3 text-sm text-ink-muted">
                Exchange mobile money for USDT. Deposit MoMo first at your rate.
                When someone fills with USDT, it reserves to your wallet.
              </p>
              <span className="mt-6 inline-flex text-sm font-semibold text-emerald group-hover:underline">
                Browse MoMo offers →
              </span>
            </Link>
            <Link
              href={route('pay')}
              className="group rounded-2xl border border-[var(--line)] bg-paper p-6 transition hover:border-emerald"
            >
              <p className="font-display text-xl font-bold text-ink">
                Pay with USDT
              </p>
              <p className="mt-3 text-sm text-ink-muted">
                Pay someone in USDT; they get MoMo. Not a peer trade — you fund a
                payment, the recipient redeems as mobile money.
              </p>
              <span className="mt-6 inline-flex text-sm font-semibold text-emerald group-hover:underline">
                Send payment →
              </span>
            </Link>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            How it works
          </h2>
          <p className="mt-3 max-w-2xl text-ink-muted">
            One clear path whether you list, buy, or pay for redemption.
          </p>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Connect wallet',
                body: 'Sign in with MetaMask on Sepolia and bind your MoMo profile.',
              },
              {
                step: '02',
                title: 'List, take, or pay',
                body: 'Create an offer, pick a live listing, or start a pay & redeem.',
              },
              {
                step: '03',
                title: 'MoMo settles fiat',
                body: 'Local mobile money moves between people while crypto stays locked.',
              },
              {
                step: '04',
                title: 'Confirm & release',
                body: 'When payment is confirmed, escrow releases USDT or completes redeem.',
              },
            ].map(item => (
              <li key={item.step} className="border-t border-emerald/30 pt-5">
                <p className="font-display text-sm font-semibold text-emerald">
                  {item.step}
                </p>
                <h3 className="mt-2 font-display text-xl font-bold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-ink-muted">{item.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-[var(--line)] bg-ink py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold sm:text-4xl">
            Escrow you can verify
          </h2>
          <p className="mt-4 max-w-2xl text-white/75">
            Seller USDT is locked in the Empiya P2P contract until the MoMo side
            of the trade is confirmed. No middleman custody theater — on-chain
            state is the source of truth.
          </p>
        </div>
      </section>

      <section id="markets" className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            Supported markets
          </h2>
          <p className="mt-3 max-w-2xl text-ink-muted">
            Every country we support today, with the mobile money networks available for that market.
          </p>
          <div className="mt-10">
            <MarketsDirectory
              countries={countries}
              paymentMethods={paymentMethods}
            />
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--line)] bg-white/70 py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 rounded-2xl border border-[var(--line)] bg-paper px-6 py-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-sm">
              <p className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-emerald">
                Exchange rates
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold text-ink">
                Reference prices
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                {rateSummary.count > 0 && rateSummary.fetched_at
                  ? `${rateSummary.count} USDT pairs, last fetched ${new Intl.DateTimeFormat('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                      timeZoneName: 'short',
                    }).format(new Date(rateSummary.fetched_at))}.`
                  : 'Local prices for 1 USDT appear after the first hourly capture.'}
              </p>
            </div>
            {rateSummary.quotes.length > 0 && (
              <dl className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-4">
                {rateSummary.quotes.map(quote => (
                  <div key={quote.pair}>
                    <dt className="text-xs text-ink-muted">{quote.pair}</dt>
                    <dd className="mt-1 font-display text-lg font-bold text-ink">
                      {quote.rate}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <Link
              href={route('exchange-rates')}
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-deep"
            >
              See all rates
            </Link>
          </div>
        </div>
      </section>

      <section id="marketplace" className="border-t border-[var(--line)] bg-white/70 py-20">
        <div className="mx-auto max-w-6xl space-y-16 px-4 sm:px-6 lg:px-8">
          <div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                  Sell USDT offers
                </h2>
                <p className="mt-3 max-w-xl text-ink-muted">
                  Open USDT listings waiting for MoMo buyers.
                </p>
              </div>
              <Link
                href={route('listings')}
                className="inline-flex items-center justify-center rounded-lg bg-emerald px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-deep"
              >
                All USDT offers
              </Link>
            </div>

            {listings.length > 0 ? (
              <>
                <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {listings.map((listing: any) => (
                    <ListingCard
                      listing={listing}
                      key={listing.listing_id || listing.transaction_number}
                    />
                  ))}
                </div>
                <div className="mt-8 text-center">
                  <Link
                    href={route('listings')}
                    className="text-sm font-semibold text-emerald hover:underline"
                  >
                    View all USDT offers →
                  </Link>
                </div>
              </>
            ) : (
              <div className="mt-10 rounded-2xl border border-dashed border-[var(--line)] bg-paper px-6 py-16 text-center">
                <p className="font-display text-xl font-semibold text-ink">
                  No open USDT offers yet
                </p>
                <p className="mt-2 text-ink-muted">
                  Browse the marketplace or list from the USDT offers page.
                </p>
                <Link
                  href={route('listings')}
                  className="mt-6 inline-flex rounded-lg bg-emerald px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-deep"
                >
                  Go to USDT offers
                </Link>
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
                  Sell MoMo offers
                </h2>
                <p className="mt-3 max-w-xl text-ink-muted">
                  Open MoMo listings waiting for USDT fillers.
                </p>
              </div>
              <Link
                href={route('buy_orders.index')}
                className="inline-flex items-center justify-center rounded-lg bg-emerald px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-deep"
              >
                All MoMo offers
              </Link>
            </div>

            {momoOffers.length > 0 ? (
              <>
                <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {momoOffers.map(order => (
                    <MoMoListingCard key={order.id} order={order} />
                  ))}
                </div>
                <div className="mt-8 text-center">
                  <Link
                    href={route('buy_orders.index')}
                    className="text-sm font-semibold text-emerald hover:underline"
                  >
                    View all MoMo offers →
                  </Link>
                </div>
              </>
            ) : (
              <div className="mt-10 rounded-2xl border border-dashed border-[var(--line)] bg-paper px-6 py-16 text-center">
                <p className="font-display text-xl font-semibold text-ink">
                  No open MoMo offers yet
                </p>
                <p className="mt-2 text-ink-muted">
                  Browse the marketplace or list from the MoMo offers page.
                </p>
                <Link
                  href={route('buy_orders.index')}
                  className="mt-6 inline-flex rounded-lg bg-emerald px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-deep"
                >
                  Go to MoMo offers
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold text-ink sm:text-4xl">
            Ready to move USDT with MoMo?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-muted">
            Sell USDT, sell MoMo, or pay someone who redeems in mobile money.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={route('listings')}
              className="inline-flex rounded-lg bg-emerald px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-deep"
            >
              Sell USDT
            </Link>
            <Link
              href={route('buy_orders.index')}
              className="inline-flex rounded-lg border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink hover:border-emerald"
            >
              Sell MoMo
            </Link>
            <Link
              href={route('pay')}
              className="inline-flex rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-deep"
            >
              Pay with USDT
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export default function Welcome() {
  return (
    <MarketingLayout title="Trade USDT with Mobile Money">
      <WelcomeContent />
    </MarketingLayout>
  );
}
