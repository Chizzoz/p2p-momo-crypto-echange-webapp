import React, { useMemo, useState } from 'react';

export type RatePoint = {
  at: string;
  rate: string;
  is_valid: boolean;
};

export type RatePair = {
  pair: string;
  base: string;
  quote: string;
  quote_name: string;
  rate: string;
  fetched_at: string;
  is_valid: boolean;
  series: RatePoint[];
};

type Props = {
  fetchedAt: string | null;
  pairs: RatePair[];
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(date);
}

function RateChart({ pair }: { pair: RatePair }) {
  const width = 640;
  const height = 240;
  const pad = { top: 16, right: 16, bottom: 32, left: 72 };
  const points = pair.series
    .map(point => ({ ...point, value: Number(point.rate) }))
    .filter(point => Number.isFinite(point.value));

  const geometry = useMemo(() => {
    if (points.length === 0) {
      return null;
    }
    const values = points.map(point => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || Math.max(Math.abs(max) * 0.02, 0.01);
    const low = min - span * 0.15;
    const high = max + span * 0.15;
    const plotWidth = width - pad.left - pad.right;
    const plotHeight = height - pad.top - pad.bottom;
    const coords = points.map((point, index) => {
      const x =
        points.length === 1
          ? pad.left + plotWidth / 2
          : pad.left + (index / (points.length - 1)) * plotWidth;
      const y = pad.top + ((high - point.value) / (high - low)) * plotHeight;

      return { ...point, x, y };
    });

    return { low, high, coords };
  }, [points]);

  if (!geometry) {
    return (
      <p className="text-sm text-ink-muted">
        No observations yet for {pair.pair}.
      </p>
    );
  }

  const line = geometry.coords.map(point => `${point.x},${point.y}`).join(' ');
  const first = geometry.coords[0];
  const last = geometry.coords[geometry.coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${pair.pair} reference rate over time`}
      className="h-60 w-full"
    >
      <line
        x1={pad.left}
        y1={pad.top}
        x2={pad.left}
        y2={height - pad.bottom}
        stroke="rgba(11,31,26,0.15)"
      />
      <line
        x1={pad.left}
        y1={height - pad.bottom}
        x2={width - pad.right}
        y2={height - pad.bottom}
        stroke="rgba(11,31,26,0.15)"
      />
      <text x={pad.left - 8} y={pad.top + 4} textAnchor="end" fill="#3d524b" fontSize="11">
        {geometry.high.toLocaleString('en-GB', { maximumFractionDigits: 4 })}
      </text>
      <text
        x={pad.left - 8}
        y={height - pad.bottom}
        textAnchor="end"
        fill="#3d524b"
        fontSize="11"
      >
        {geometry.low.toLocaleString('en-GB', { maximumFractionDigits: 4 })}
      </text>
      {geometry.coords.length > 1 && (
        <polyline
          fill="none"
          stroke="#0d7a5f"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={line}
        />
      )}
      {geometry.coords.map(point => (
        <circle
          key={point.at}
          cx={point.x}
          cy={point.y}
          r={geometry.coords.length === 1 ? 5 : 3.5}
          fill={point.is_valid ? '#0d7a5f' : '#ffffff'}
          stroke="#0d7a5f"
          strokeWidth="2"
        >
          <title>
            {formatWhen(point.at)} · {point.rate} {pair.quote}
          </title>
        </circle>
      ))}
      <text
        x={first.x}
        y={height - 8}
        textAnchor={geometry.coords.length === 1 ? 'middle' : 'start'}
        fill="#3d524b"
        fontSize="11"
      >
        {formatWhen(first.at)}
      </text>
      {last.at !== first.at && (
        <text x={last.x} y={height - 8} textAnchor="end" fill="#3d524b" fontSize="11">
          {formatWhen(last.at)}
        </text>
      )}
    </svg>
  );
}

export default function ReferenceRates({ fetchedAt, pairs }: Props) {
  const [selectedPair, setSelectedPair] = useState(pairs[0]?.pair ?? '');
  const selected = pairs.find(pair => pair.pair === selectedPair) ?? pairs[0];

  return (
    <div>
        {pairs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--line)] bg-paper px-6 py-16 text-center">
            <p className="font-display text-xl font-semibold text-ink">
              No reference prices yet
            </p>
            <p className="mt-2 text-ink-muted">
              Prices appear here after the first hourly capture.
            </p>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="overflow-x-auto rounded-2xl border border-[var(--line)] bg-white">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-paper text-ink-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Pair</th>
                    <th className="px-4 py-3 font-medium">Per 1 USDT</th>
                    <th className="px-4 py-3 font-medium">Fetched</th>
                  </tr>
                </thead>
                <tbody>
                  {pairs.map(pair => {
                    const active = pair.pair === selected?.pair;

                    return (
                      <tr
                        key={pair.pair}
                        className={`cursor-pointer ${active ? 'bg-mint/60' : ''}`}
                        onClick={() => setSelectedPair(pair.pair)}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            className="font-display font-semibold text-ink"
                            aria-pressed={active}
                            onClick={() => setSelectedPair(pair.pair)}
                          >
                            {pair.pair}
                          </button>
                          <p className="text-xs text-ink-muted">{pair.quote_name}</p>
                        </td>
                        <td className="px-4 py-3 font-medium text-ink">
                          {pair.rate} {pair.quote}
                          {!pair.is_valid && (
                            <p className="text-xs font-normal text-ink-muted">Single source</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ink-muted">{formatWhen(pair.fetched_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selected && (
              <div className="rounded-2xl border border-[var(--line)] bg-white px-4 py-5 sm:px-6">
                <p className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-emerald">
                  {selected.pair}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-ink">
                  {selected.rate}{' '}
                  <span className="text-lg font-semibold text-ink-muted">{selected.quote}</span>
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  {selected.quote_name} for 1 {selected.base}
                  {selected.series.length < 2
                    ? '. One observation so far — the line fills in each hour.'
                    : `. ${selected.series.length} observations.`}
                </p>
                <div className="mt-4">
                  <RateChart pair={selected} />
                </div>
              </div>
            )}
          </div>
        )}

        <p className="mt-4 text-xs text-ink-muted">
          {fetchedAt
            ? `Last fetched ${formatWhen(fetchedAt)}. `
            : 'Not fetched yet. '}
          Reference prices only. FX data includes{' '}
          <a
            href="https://www.exchangerate-api.com"
            className="underline hover:text-ink"
          >
            ExchangeRate-API
          </a>
          .
        </p>
    </div>
  );
}
