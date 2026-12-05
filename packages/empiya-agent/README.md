# e-Mpiya agent interface

MCP server and reference-rate service for [ETHGlobal Agentic Markets](https://ethglobal.com/events/agenticmarkets).

An agent can discover liquidity, price a trade against a reference rate, and check a mobile-money number. Anything that would move money is not in this package yet. When it is added, it will return a proposal for a human to approve. This process never holds a wallet key or the operator key.

The baseline product (Sell USDT, Sell MoMo, Pay with USDT, PawaPay, operator settlement) stays in the Laravel app. See the repo root [HACKATHON_DISCLOSURE.md](../../HACKATHON_DISCLOSURE.md). Commit `645ba5a` is that baseline.

## Where the code lives

| Piece | Place | Role |
| --- | --- | --- |
| Rate engine, quotes, MCP tools | `packages/empiya-agent` | New. Agents talk to this process |
| Read API | `GET /api/agent/v1/*` | Small addition. Public offers, markets, and contract addresses |
| Trades, PawaPay, operator | Existing Laravel services | Unchanged. The MCP server does not call them yet |

Rates are reference pricing. They are not written on-chain and they are not an oracle.

## Phase plan

### Phase 1 — started

Read-only MCP tools and the rate service.

| Tool or resource | Behaviour |
| --- | --- |
| `get_reference_rate` | USDT/USD from CoinGecko and Coinbase, local FX from open.er-api and the fawazahmed0 currency API, crossed into local currency per USDT |
| `get_quote` | One direction (`pay_with_usdt` or `buy_usdt`) and one amount. Stored in memory with a 60 second expiry, source list, and as-of time |
| `list_offers` | Open offers from the app, or a bundled fixture when `EMPIYA_API_BASE_URL` is unset |
| `compare_offer_to_market` | Premium of an offer versus the reference, in basis points, inside or outside a band |
| `validate_recipient` | Country check for supported markets. Zambia numbers also resolve MTN, Airtel, or Zamtel. A valid result is not permission to pay |
| Resources `empiya://flows`, `empiya://markets`, `empiya://contracts` | State machines, markets, and addresses |

Rate rules, covered by tests:

- Two fresh sources must agree within 150 bps. If they do not, the quote fails.
- A source older than its limit is ignored. Crypto prints expire after 5 minutes. Fiat prints expire after 50 hours, because the free FX feeds are daily.
- If one source is down or stale and the other is usable, the rate is returned with `degraded: true` and `validated: false`.
- If USDT/USD is outside 0.95–1.05, no rate is returned.
- Quotes disappear after `expires_at`. Restarting the process drops them. Persisting a quote on a trade is phase 2.

### Phase 2 — next

Safety layer, then the tools that prepare money movement.

- Scoped API keys, per-action and daily limits, recipient allowlist, idempotency keys, dry-run by default, audit log.
- `prepare_pay_with_usdt` and `request_buy` return a proposal. A human approves it with a wallet signature or an explicit confirmation. The existing Laravel settlement path performs the move.
- `get_trade_status` combines on-chain state, the PawaPay transfer, and settlement.
- Store the quote id, sources, and as-of time on the trade.

### Phase 3

Two sandbox demos.

1. Pay a Zambian mobile-money number in kwacha from USDT: validate, quote, prepare, human approves, track through settlement.
2. Buy USDT with mobile money: quote, compare open offers, request the purchase, track the deposit through release.

### Phase 4

Tests already cover rate agreement, failover, staleness, quote expiry, and the offer normalizer. Still to add before submission: spending-limit tests, setup notes for a judge, the demo video, and section 7 of `HACKATHON_DISCLOSURE.md`.

### Stretch, only after the demos pass

Lister pricing assistant, a read-only settlement watchdog, an Agent Console page, and machine-readable offers for a second agent. No contract rewrite, no PawaPay replacement, no mainnet, no key custody, no spending without approval, no on-chain oracle.

## Run

```bash
cd packages/empiya-agent
npm install
npm test
EMPIYA_API_BASE_URL=http://empiya-p2p-webapp.ddev.site npm start
```

Without `EMPIYA_API_BASE_URL`, offer and market reads use the bundled Zambia fixture. Rates still come from the public price sources.

MCP client entry (stdio):

```json
{
  "mcpServers": {
    "empiya": {
      "command": "npm",
      "args": ["start"],
      "cwd": "packages/empiya-agent"
    }
  }
}
```

Optional environment:

| Variable | Default | Meaning |
| --- | --- | --- |
| `EMPIYA_API_BASE_URL` | unset | Laravel origin. Unset uses the fixture |
| `EMPIYA_QUOTE_TTL_MS` | `60000` | Quote lifetime |
| `EMPIYA_RATE_TOLERANCE_BPS` | `150` | Maximum gap between two sources |
| `EMPIYA_CRYPTO_MAX_AGE_MS` | `300000` | USDT/USD staleness limit |
| `EMPIYA_FIAT_MAX_AGE_MS` | `180000000` | FX staleness limit (50 hours) |
