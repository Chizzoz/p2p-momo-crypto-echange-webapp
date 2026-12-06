# e-Mpiya agent interface

MCP server and reference-rate service for [ETHGlobal Agentic Markets](https://ethglobal.com/events/agenticmarkets).

An agent can discover liquidity, price a trade against a reference rate, and prepare a pay or a buy. Preparing a trade returns a proposal. It does not send mobile money or sign a transaction. A logged-in person approves that proposal in the Laravel app, and only then does the existing settlement path run. This process never holds a wallet key or the operator key.

The baseline product (Sell USDT, Sell MoMo, Pay with USDT, PawaPay, operator settlement) stays in the Laravel app. See the repo root [HACKATHON_DISCLOSURE.md](../../HACKATHON_DISCLOSURE.md). Commit `645ba5a` is that baseline.

## Where the code lives

| Piece | Place | Role |
| --- | --- | --- |
| Rate engine, quotes, MCP tools | `packages/empiya-agent` | New. Agents talk to this process |
| Read API | `GET /api/agent/v1/*` | Small addition. Public offers, markets, and contract addresses |
| Trades, PawaPay, operator | Existing Laravel services | The MCP server does not call them. Approval in the app uses the existing payout and reserve paths |

Rates are reference pricing. They are not written on-chain and they are not an oracle.

## Phase plan

### Phase 1 — done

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
- Quotes disappear after `expires_at`. Restarting the process drops the quote cache. A submitted proposal copies the quote id, rate, sources, and as-of time onto the stored row.

Provider limits, checked 5 December 2026. A quote calls each leg once, so a demo is unlikely to hit these. The code does not send an API key.

| Source | URL this package calls | Limit |
| --- | --- | --- |
| CoinGecko | `api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=usd` | Keyless calls are about 5–15 per minute per IP, and that IP is shared with other keyless callers. A free Demo key is 100 calls per minute and 10,000 calls per month. Responses may be cached for 30–60 seconds. |
| Coinbase | `api.coinbase.com/v2/prices/USDT-USD/spot` | A key or a logged-in user is limited to 10,000 requests per hour, then HTTP 429. This spot URL needs no key, and Coinbase does not publish a separate number for that keyless call. The 10-requests-per-second cap is the Exchange API on a different host. |
| open.er-api | `open.er-api.com/v6/latest/USD` | One request an hour is never limited. The table changes once a day. Too many requests from one IP get HTTP 429 for 20 minutes. Responses may be cached for 1 hour. Attribution is required where the rate is shown. |
| fawazahmed0 | `cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json` | No request quota for an ordinary fetch. jsDelivr does not cap normal request counts. The CDN may serve a cached copy of the daily file. |

CoinGecko `vs_currencies=zmw` and Coinbase `USDT-ZMW` answered on 5 December 2026 (about 21.08 and 21.09). They are the same two hosts, so they use the CoinGecko and Coinbase rows above. This package still crosses USDT/USD with a USD/fiat table.

A historical series is stored separately by `php artisan empiya:capture-reference-rates`, hourly, in `exchange_rates`. One row is one pair, one source, and one UTC hour. The composite USDT/fiat rate points at the leg rows it was crossed from. The job covers the 24 PawaPay countries as 18 currency codes, because XOF and XAF are shared and Zimbabwe uses USD. Live quotes from this package still fetch on demand and do not read that table.

### Phase 2 — done

Safety layer and proposal tools. Nothing here sends mobile money or signs a transaction.

- Scoped API keys (`EMPIYA_AGENT_KEYS_JSON` plus `EMPIYA_AGENT_API_KEY` for this process), a per-action USDT limit, a UTC-day USDT limit, a recipient allowlist, and idempotency keys. A dry run is the default and does not reserve the daily limit.
- `prepare_pay_with_usdt` and `request_buy` return a proposal with `moves_money: false`. Set `dry_run` to false to store it as `awaiting_approval`. The stored proposal includes `approval_url`. A logged-in wallet opens that page to approve it. The service token cannot approve.
- A degraded or single-source quote cannot be submitted. A buy is refused when the offer is more than 300 bps from the quote.
- `get_trade_status` reads a stored proposal, or (when the app URL and service token are set) a Pay with USDT transfer or a Sell USDT listing. The listing and pay views join on-chain state, mobile-money state, and settlement. Phone numbers are masked.
- The quote id, rate, sources, and as-of time are stored on the proposal. Laravel keeps submitted proposals in `agent_proposals` behind `EMPIYA_AGENT_SERVICE_TOKEN`.
- Recent decisions are on the `empiya://audit` resource. Secrets are not included.

| Variable | Purpose |
| --- | --- |
| `EMPIYA_AGENT_KEYS_JSON` | Array of `{id, secret, scopes, maxUsdtPerAction, maxUsdtPerDay, allowlist}`. Snake-case `max_usdt_per_action` and `max_usdt_per_day` are accepted too |
| `EMPIYA_AGENT_API_KEY` | Secret this process acts as. Scopes used: `prepare_pay`, `prepare_buy`, `status` |
| `EMPIYA_AGENT_SERVICE_TOKEN` | Bearer token the app requires before it stores a proposal or returns a trade |

### Phase 3 — approval is in the app; both end-to-end runs have been completed

A logged-in person approves a stored proposal at `/agent/proposals/{id}`. The agent service token cannot call that page.

- Pay with USDT: the page signs `EmpiyaPayments.pay` in the wallet, then the app calls the existing `startPayRedeemPayout`. Seller release and operator settle stay on the current path.
- Buy USDT: approval only sets `reserved_buyer`, using the same checks as the existing buy request. The seller still reserves on-chain, and the buyer still pays mobile money through the listing.
- The quote can be approved until 10 minutes after `expires_at`, so a wallet prompt can finish. After that the agent must prepare a new quote.
- Once approved, `get_trade_status` on the proposal returns `momo_transfer_id` or `transaction_id`. Status for that pay or listing is the existing trade-status tool.

As of 6 December 2026 the maintainer has run both flows through to the end on localhost and on production. Each was also started from the assistant:

1. Pay a Zambian mobile-money number in kwacha from USDT, then track the payout through settlement.
2. Buy USDT with mobile money, then track the deposit through release.

Raise `EMPIYA_QUOTE_TTL_MS` if a demo needs a longer quote than the 60 second default. The 10 minute grace starts from `expires_at`.

### Phase 4 — judge notes and disclosure

Spending limits are covered in `src/safety/gate.test.ts`: per-action cap, UTC-day cap, no double spend on replay, dry run spends nothing, the day resets, and a released reservation returns to the budget. Rate agreement, failover, staleness, quote expiry, and the offer normalizer are covered too.

What a judge should read, and the shot list for the demo video, are below. Section 7 of [HACKATHON_DISCLOSURE.md](../../HACKATHON_DISCLOSURE.md) lists the commits. The two phase 3 flows have been run on localhost and on production, including from the assistant. The recording spec is `e2e/04-demo-video.spec.ts`. The mp4 is local and is not committed.

## Judge setup

Check the boundary first:

```bash
git log --oneline 645ba5ad8b3c41a3a8256fc7f8000187d347ed13..HEAD
```

The Continuity submission is the live site https://p2p.oneziko.com/. Everything through `645ba5a` is what that exchange already was. What this event added is this package, the Laravel agent routes, the in-app assistant, the stored reference series, and the ENS and explorer additions in section 7 of the disclosure.

### What you can check without a wallet

From `packages/empiya-agent`, with Node 22 or newer:

```bash
npm install
npm test
```

That does not call PawaPay and does not need a key. To talk to the server, point an MCP client at stdio:

```json
{
  "mcpServers": {
    "empiya": {
      "command": "npm",
      "args": ["--prefix", "packages/empiya-agent", "start"],
      "env": {
        "EMPIYA_AGENT_API_KEY": "local-demo-secret",
        "EMPIYA_AGENT_KEYS_JSON": "[{\"id\":\"judge\",\"secret\":\"local-demo-secret\",\"scopes\":[\"read\",\"quote\",\"prepare_pay\",\"prepare_buy\",\"status\"],\"maxUsdtPerAction\":\"25\",\"maxUsdtPerDay\":\"50\",\"allowlist\":[\"+260763456789\"]}]"
      }
    }
  }
}
```

Run that JSON from the checkout root. A relative `cwd` is ignored by some clients, and `npm start` at the root is the web app, so the agent script is missing. From inside `packages/empiya-agent`, `npm start` is enough for the inspector.

Leave `EMPIYA_API_BASE_URL` unset. Offers then come from the bundled Zambia fixture. Rates still come from the public price sources. `prepare_pay_with_usdt` and `request_buy` default to a dry run. On this fixture path a stored proposal (`dry_run: false`) stays in memory and has `moves_money: false`. An empty `allowlist` refuses every payout. This process has no wallet key and no operator key.

### What needs the app

Set both `EMPIYA_API_BASE_URL` (the Laravel origin) and `EMPIYA_AGENT_SERVICE_TOKEN` to the same value as the app’s `EMPIYA_AGENT_SERVICE_TOKEN`. The server then stores proposals in `agent_proposals` and can read pay and listing status. Run `php artisan migrate` so that table and its approval columns exist.

The approval page is `GET /agent/proposals/{id}`, named on the proposal as `approval_url`. It requires a logged-in, verified user. The service token cannot open it. Pay approval signs `EmpiyaPayments.pay` in MetaMask on Sepolia, then calls the existing payout. Buy approval only sets `reserved_buyer`.

For tests, use Zambian Kwacha (ZMW) and a Zambia sandbox mobile number from the [PawaPay test numbers](https://docs.pawapay.io/v2/docs/test_numbers#zambia): Airtel `+260973456789`, MTN `+260763456789`, Zamtel `+260953456700`. The example allowlist above is the MTN number.

### Demo

`e2e/04-demo-video.spec.ts` records the walkthrough in one take. The mp4 stays local at `e2e-videos/empiya-walkthrough.mp4` and is not committed. Details are in [e2e/README.md](../../e2e/README.md).

- Length 2 to 4 minutes.
- At least 720p. Record at 1280×720 or larger.
- No music. The picture can stay silent, or a voice can narrate. Do not add a soundtrack.
- Every amount is in ZMW. The wallet, the listing country, and the pay recipient are Zambia. Use a Zambia sandbox number from the [PawaPay test numbers](https://docs.pawapay.io/v2/docs/test_numbers#zambia): Airtel `+260973456789`, MTN `+260763456789`, or Zamtel `+260953456700`. Prices come from the ZMW reference rate.

Chapters, in this order:

1. Connect with MetaMask. Show the wallet prompt and the connected account.
2. List USDT. Open the listing, show the ZMW unit price, and submit.
3. List MoMo. Open the offer, show the ZMW amount and the suggested USDT, and submit.
4. Pay with USDT. Enter a ZMW amount for the Zambian number and show the USDT amount calculated from the reference price.
5. Assistant. Ask for the ZMW reference price and show the quoted rate in the reply.

Playwright records the five chapters in one 1280×720 take, with no music. Specs `01`–`03` still cover List USDT, List MoMo, and Pay with USDT only. `npm run e2e:combine` joins those three clips.

### Stretch — in the package as 0.3.0

The two end-to-end flows have been run, as noted in phase 3. These additions still do not move money by themselves.

- `suggest_list_price` proposes a Sell USDT unit price from 500 bps under the reference to 1000 bps over it. It requires the `quote` scope and a validated two-source rate. It does not create a listing and it does not spend the daily limit. A person still lists from the app.
- `diagnose_settlements` lists completed mobile-money transfers whose on-chain release or settle has not happened. It needs the app URL and the service token. It does not call the operator and it does not return phone numbers. The same check is `GET /api/agent/v1/settlements/stuck`.
- Logged-in people can review prepared quotes at `/agent/proposals`. Each row shows the rate, the sources that were used, and a link to approve. Phone numbers are masked.
- `GET /api/agent/v1/interface` is a public description for a second agent: the offer URLs, the tool names, and the rule that a human still approves. It is not a payment route.

No contract rewrite, no PawaPay replacement, no mainnet trading, no key custody, no spending without approval, no on-chain oracle.

### In the app on 6 December

The package version is still 0.3.0. These pieces live in the Laravel app and, where noted, in a tool this server already exposes.

- The hourly series from `php artisan empiya:capture-reference-rates` is what the listing and Pay with USDT forms read. Sell USDT and Sell MoMo suggest the reference price, and a person can still edit a suggested listing field. Pay with USDT calculates the USDT amount from the mobile-money amount at that price and does not accept a different amount. Live quotes from this package still do not read `exchange_rates`.
- `prepare_listing` prepares a Sell MoMo or Sell USDT listing for the profile that owns the user agent key. It returns `approval_url`. It does not collect mobile money or deposit USDT. A service token cannot prepare a listing.
- `request_buy` accepts a `0x` address or a mainnet ENS name. The name is resolved through `GET /api/agent/v1/ens` before `buyer_address` is stored.
- `/assistant` is a chat for a person who saved their own model key. It can read the stored rate, offers, and markets, call `resolve_ens`, and prepare a listing. It cannot approve, pay, or sign. `get_trade_status` and `diagnose_settlements` are not in that chat.
- The same conversation is a collapsible corner panel on other pages. A link to this site opens in the same tab and the panel stays open. `/assistant` itself hides the panel.
- A completed chain step stores the mined hash and links it to Sepolia Etherscan. Trades from before that change have no link.
- A shown wallet address uses its Ethereum mainnet primary name when one verifies. The profile still stores the `0x` address. No ENS name was registered for e-Mpiya, and ENS permissions are not a spending control.

## Run

```bash
cd packages/empiya-agent
npm install
npm test
EMPIYA_API_BASE_URL=http://empiya-p2p-webapp.ddev.site npm start
```

Without `EMPIYA_API_BASE_URL`, offer and market reads use the bundled Zambia fixture. Rates still come from the public price sources. A proposal is stored in the app only when `EMPIYA_AGENT_SERVICE_TOKEN` is set as well. The [judge setup](#judge-setup) has the key JSON and the approval steps.

MCP client entry (stdio):

```json
{
  "mcpServers": {
    "empiya": {
      "command": "npm",
      "args": ["--prefix", "packages/empiya-agent", "start"]
    }
  }
}
```

Run it from the checkout root. The same `args` are what the profile copies when a person creates an agent key.

Optional environment:

| Variable | Default | Meaning |
| --- | --- | --- |
| `EMPIYA_API_BASE_URL` | unset | Laravel origin. Unset uses the fixture |
| `EMPIYA_QUOTE_TTL_MS` | `60000` | Quote lifetime |
| `EMPIYA_RATE_TOLERANCE_BPS` | `150` | Maximum gap between two sources |
| `EMPIYA_CRYPTO_MAX_AGE_MS` | `300000` | USDT/USD staleness limit |
| `EMPIYA_FIAT_MAX_AGE_MS` | `180000000` | FX staleness limit (50 hours) |
