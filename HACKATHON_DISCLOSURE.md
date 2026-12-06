# Hackathon disclosure — e-Mpiya webapp

**Event:** [ETHGlobal Agentic Markets](https://ethglobal.com/events/agenticmarkets) (3–10 December 2026, async)  
**Track:** Continuity. This is an existing public project. The submission is the deployed product at https://p2p.oneziko.com/, extended during the event.  
**Status of this file:** Sections 1–6 are the **baseline**, the product as it stood before Agentic Markets. Section 7 lists what was added during the event, checked against `df88401` on 6 December 2026. The two end-to-end runs below were completed by the maintainer on localhost and on production, including when started from the assistant. The demo spec is `e2e/04-demo-video.spec.ts`. The mp4 is local and is not in the repository.

**Repository:** [Chizzoz/p2p-momo-crypto-echange-webapp](https://github.com/Chizzoz/p2p-momo-crypto-echange-webapp)  
**Companion contracts:** [Chizzoz/p2p-momo-crypto-exchange](https://github.com/Chizzoz/p2p-momo-crypto-exchange)  
**Baseline commit:** [`645ba5ad8b3c41a3a8256fc7f8000187d347ed13`](https://github.com/Chizzoz/p2p-momo-crypto-echange-webapp/commit/645ba5ad8b3c41a3a8256fc7f8000187d347ed13) (`main`, 16 November 2026 — merge of pull request #12)  
**Baseline prepared:** 4 December 2026  
**Submission:** https://p2p.oneziko.com/  
**Product:** e-Mpiya — P2P USDT ↔ mobile money (MoMo) exchange

This entry is on the Continuity track, so the submission is that live site. Everything through `645ba5a` is what the project already was. Section 7 is what was added to it during Agentic Markets. Judges can open the site and check the extension with `git diff 645ba5a..HEAD`.

---

## 1. How to check the boundary

Product history on `main` runs from the first commit (`6983b1d`, 29 November 2022) through `645ba5a` (16 November 2026). There are no product commits between the hackathon open (3 December 2026) and this baseline.

After hackathon commits land, the diff against the baseline is:

```bash
git diff 645ba5ad8b3c41a3a8256fc7f8000187d347ed13..HEAD
git log --oneline 645ba5ad8b3c41a3a8256fc7f8000187d347ed13..HEAD
```

This file’s own update is disclosure, not product work. Section 7 is the list that counts.

---

## 2. What the product already is

e-Mpiya is a working **three-service MoMo ↔ USDT exchange** on Ethereum Sepolia, with PawaPay sandbox as the mobile-money rail and a server-side operator that settles on-chain after fiat succeeds.

| Journey | Status at baseline |
| --- | --- |
| MetaMask login (SIWE) | Working |
| Sell USDT — list | Working. Approve Mock USDT and `deposit` on EmpiyaP2P from the list modal |
| Browse USDT offers | Working. Home preview and `/listings` |
| Sell USDT — buy | Wired. Request → seller `reserve` → PawaPay MoMo collect → operator `releaseToBuyer` → seller fiat-wallet credit |
| Sell MoMo | Wired. List modal collects MoMo at the seller’s rate → open offer on `/momo-offers` → filler `depositAndReserve` → operator `releaseToBuyer` |
| Pay with USDT | Wired. `EmpiyaPayments.pay` → PawaPay payout to the recipient’s MoMo → operator `settle`; **`refund` on REJECTED or FAILED** |
| Dashboard | Working. USDT balance, per-currency fiat wallets and withdraw, my listings, purchase history |
| Production | Live at https://p2p.oneziko.com/. `VITE_*` contract addresses are baked in at image build time |

Sepolia (chain id `11155111`) addresses in this baseline:

| Contract | Address |
| --- | --- |
| EmpiyaP2P | `0x76E69285D4dED0E5959F219014D4a64fc612d9Be` |
| EmpiyaPayments | `0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de` |
| Mock USDT (6 decimals) | `0x2A51b5d05bbbDAB5A5746ed35C1A7708f7ADe6eD` |

Those contracts live in the companion repo. They are pre-existing for this event. See that repo’s `HACKATHON_DISCLOSURE.md` for the on-chain history; it will get the same baseline treatment.

---

## 3. Pre-existing inventory

Everything in this section ships in `645ba5a`. None of it is Agentic Markets work.

### Application

| Area | What exists |
| --- | --- |
| App shell | Laravel 13, Jetstream, Inertia, React (TypeScript), Tailwind, MySQL. Upgraded from Laravel 9 / PHP to PHP 8.3 |
| Auth | MetaMask SIWE (`Web3AuthController`), session user with `eth_address` |
| Profile | Country, mobile-network operator, and MSISDN bound on the user before buy or pay |
| Marketing | Landing with three pillars (Sell USDT, Sell MoMo, Pay with USDT) and a markets directory (flags and MNO logos) |
| Deploy | Dokploy + FrankenPHP. Multi-stage Dockerfile passes `VITE_*` as build args. Runtime env holds DB, PawaPay, and the operator key |

### Surfaces

| Route | What exists |
| --- | --- |
| `/` | Landing, markets directory, preview of open USDT offers and open MoMo offers |
| `/listings` | Sell USDT marketplace |
| `/momo-offers` | Sell MoMo marketplace. Create and cancel from the list modal |
| `/dashboard` | USDT balance, fiat wallets, withdraw, my listings, purchases (authenticated) |
| `/pay` and `/pay/history` | Pay with USDT, then redeem as MoMo |
| `/metamask-login`, `/eth/signature`, `/eth/authenticate` | Wallet login |
| `POST /webhooks/pawapay/deposits` and `/payouts` | PawaPay status webhooks, plus a scheduled poll job |

List USDT and List MoMo open as modals from the header and the landing page.

### Settlement and fiat

| Piece | What exists |
| --- | --- |
| [laravel-pawapay](https://github.com/Chizzoz/laravel-pawapay) | Bundled at `packages/laravel-pawapay`. Deposits, payouts, and status checks. Illuminate support extended for Laravel 13 |
| `momo_transfers`, `buy_orders`, `fiat_wallets`, `wallet_ledger_entries` | Persistence for PawaPay ids, MoMo offers, and per-currency seller balances |
| `MomoSettlementService` | Reads the PawaPay status envelope and drives release, payout, and settle |
| `EmpiyaOperatorService` + `scripts/empiya-operator.mjs` | Server-side signing of `releaseToBuyer`, `settle`, and `refund`. The operator key is never in `VITE_*` |
| `RetryEmpiyaOperatorSettlement` | Console command for settlements stuck after MoMo already completed |
| Smoke scripts | `scripts/smoke-integration.php`, `scripts/smoke-pawapay-sandbox.php` |
| Playwright | Walkthroughs for list, buy, and pay. Combined video path documented in `e2e/README.md` |

Chain calls from the browser use ethers.js v5 and MetaMask. ABIs are in `resources/js/abis/`. Helpers are `resources/js/lib/chain.ts`, `contracts.ts`, and `units.ts`.

### What this repo grew out of

The app started in November 2022 as a Laravel + Jetstream + Inertia/React shell (MetaMask login, early deposit and dashboard reconciliation, countries and payment methods). Through 16 November 2026 that shell became the three-service demo above: Sepolia listing foundation, MoMo profile binding, PawaPay wiring, operator settlement, fiat wallets, marketplace and dashboard, and the Dokploy production path.

An earlier version of this file (committed 14 November 2026 in `7d89dc5`, covering work merged through `645ba5a`) described that November 2026 completion for judges. **That completion is closed.** It is pre-existing for Agentic Markets, not work done at this event.

---

## 4. Not in the baseline

Confirmed against `645ba5a`. These are absent so later hackathon work is easy to tell apart from the exchange that already shipped:

- No autonomous or AI agents, agent wallets, or agent-to-agent payments
- No x402, ERC-8004, ENS, Hedera, or Uniswap integration
- No natural-language or model-driven trading, listing, or payout flow
- No new chain besides the existing Sepolia deployment

The baseline product is a human-operated P2P exchange: a person connects MetaMask, lists or pays, and PawaPay plus the operator settle the fiat leg.

---

## 5. Third-party building blocks

Used as dependencies, not as hackathon work: Laravel, Jetstream, Inertia, React, Vite, Tailwind, ethers.js, Alchemy or a public Sepolia RPC, PawaPay Merchant API (sandbox), Dokploy, FrankenPHP, Playwright.

---

## 6. Honest attribution

- **The submission:** https://p2p.oneziko.com/. Continuity means this existing project is the entry. The three product loops, the operator, and the production deploy are part of that project.
- **Already in the project through `645ba5a`:** the Laravel/Jetstream application, MetaMask login, Sell USDT, Sell MoMo, Pay with USDT, PawaPay wiring, operator settlement, fiat wallets, marketplace and dashboard, the production deploy, tests and walkthrough tooling, and the Sepolia contracts it calls. Those pieces were not written during this event.
- **Not claimed as invented here:** Laravel, Jetstream, MetaMask, PawaPay, or the smart-contract platform those loops sit on.
- **Added during Agentic Markets:** section 7, on this same site. Check it with `git diff 645ba5a..HEAD`.

---

## 7. Work during Agentic Markets

This section is the list that counts. A later commit that only edits this file, or the agent README, is disclosure rather than a new feature. Confirm with `git log --oneline 645ba5a..HEAD`.

### Commits after the baseline

| Commit | Date | What changed |
| --- | --- | --- |
| `9718774` | 4 Dec 2026 | This disclosure, written as the baseline. Not product work. |
| `faab900` | 4 Dec 2026 | Read-only agent interface. MCP tools for rates, quotes, offers, and recipient checks. Public `GET /api/agent/v1/offers`, `/markets`, and `/contracts`. |
| `1fc35d4` | 5 Dec 2026 | Deploy fix. The image build skips compiling AVIF for `gd`, so it fits the Dokploy disk. Profile photos still use JPEG, PNG, and WebP. Not agent functionality. |
| `bf8d181` | 5 Dec 2026 | Safety layer and prepare tools. A proposal is stored as `awaiting_approval` with `moves_money: false`. No mobile-money send and no signature. |
| `edcc4c8` | 5 Dec 2026 | A logged-in wallet approves a stored proposal. Pay uses the existing payout. A buy only sets `reserved_buyer`. The agent service token cannot approve. |
| `3607c31` | 5 Dec 2026 | Judge notes in this file and the agent README, through the approval work. Not product work. |
| `f187ebf` | 5 Dec 2026 | `suggest_list_price` and a read-only check for stuck settlements. `/agent/proposals` lists one person's proposals. Public `GET /api/agent/v1/interface`. |
| `0be8931` | 6 Dec 2026 | Hourly USDT reference series in `exchange_rates`, shown in the app. Live MCP quotes still fetch on demand and do not read that table. |
| `96d39f2` | 6 Dec 2026 | Listing and Pay with USDT forms suggest amounts from the latest valid reference rate. |
| `81e860a` | 6 Dec 2026 | Pay with USDT calculates the USDT amount from the mobile-money amount at the reference price. That amount field is not editable. |
| `ee95ce1` | 6 Dec 2026 | In-app assistant with the person's own model key. It can prepare a Sell MoMo or Sell USDT listing for approval, and completed chain steps keep the mined transaction hash for an explorer link. |
| `39646a3` | 6 Dec 2026 | `.cursor/mcp.json` is gitignored. That local file holds agent credentials. Not product work. |
| `f1ecd76` | 6 Dec 2026 | A wallet's mainnet primary ENS name is shown beside the address. A typed name is resolved to an address before a buy proposal is stored. |
| `df88401` | 6 Dec 2026 | The assistant is also a collapsible corner panel. A link on this site opens in the same tab, and the panel stays open. |

### New functionality

- Package `@empiya/agent` (`packages/empiya-agent`). An MCP server an agent can call. It holds no wallet key and no operator key. From the checkout root the client runs `npm --prefix packages/empiya-agent start`. A relative `cwd` is the wrong launch: some clients ignore it, and `npm start` at the root is the web app.
- Reference rates and quotes. Two sources must agree within 150 bps. A stale or single source cannot be submitted as a trade. Quotes are reference prices, not an on-chain oracle.
- An hourly series of those rates is stored in `exchange_rates` and shown on `/exchange-rates`. The MCP quote tools do not read that table. They still fetch when called.
- `prepare_pay_with_usdt` and `request_buy`. Both return a proposal. Dry run is the default. Spending limits, a recipient allowlist, and idempotency are enforced before a proposal is stored. `request_buy` accepts a `0x` address or a mainnet ENS name and stores the resolved address.
- `prepare_listing` prepares a Sell MoMo or Sell USDT listing for the profile that owns the agent key. It returns `approval_url`. It does not collect mobile money or deposit USDT. The service token cannot prepare a listing.
- `get_trade_status` for a proposal, a Pay with USDT transfer, or a Sell USDT listing. Phone numbers are masked. This tool stays on the service token. The in-app assistant does not have it.
- Human approval at `/agent/proposals/{id}`. The person who approves is logged in. Pay approval signs the existing `EmpiyaPayments.pay` in the browser, then the app calls the existing payout. Buy approval uses the same checks as a normal buy request and only sets `reserved_buyer`.
- `suggest_list_price` suggests a Sell USDT price from the reference rate. It does not create a listing.
- `diagnose_settlements` and `GET /api/agent/v1/settlements/stuck` report completed mobile-money transfers that have not been released or settled. They do not call the operator. The in-app assistant does not have this tool.
- `/agent/proposals` lists prepared quotes and the rate sources for a logged-in person. `GET /api/agent/v1/interface` tells a second agent where the public offers are and that a human still approves.
- In-app assistant at `/assistant`. The person saves an encrypted model key on their profile and chooses an OpenAI-compatible provider. The assistant can read the stored reference rate, offers, and markets, resolve an ENS name, and prepare a listing. It cannot approve, pay, or sign.
- The same conversation is a collapsible panel in the corner of other pages, for a signed-in person who has saved a key. A link in a reply that points at this site opens in the same tab and the panel stays open. The full `/assistant` page hides the panel so the conversation is not shown twice.
- `GET /api/agent/v1/ens?name=` resolves an ASCII mainnet name to an address. Names people already own are read from Ethereum mainnet. The app and the contracts stay on Sepolia. No ENS name was registered for e-Mpiya.

Section 4 records that the baseline had no ENS. The name display and the name-to-address resolution above are the event work. There is no ENS agent profile, no owned-account record, no ERC-8004 registration, and no use of ENS permissions as a spending limit.

### What changed in pre-existing flows

- `POST /trades/{transaction}/request-buy` now goes through `BuyRequestService`. The checks and the result are unchanged: the buyer must have a bound mobile-money profile, the wallet must match, the listing must be open, and the buyer cannot be the seller. It sets `reserved_buyer` only.
- Sell USDT and Sell MoMo forms show the reference price and suggest the matching amount. A person can still edit a suggested listing field.
- Pay with USDT sets the USDT amount from the mobile-money amount at that reference price. The USDT field is read-only. If that currency has no valid reference price, the amount is not calculated.
- A completed deposit, reserve, release, settle, refund, fill, or pay stores the latest mined transaction hash for that trade. The page links a `0x` plus 64 hex hash to Sepolia Etherscan. Trades completed before this change have no hash and no link. `transaction_number` is the listing id, not a transaction hash.
- Where a wallet address is shown, the page looks up that address's primary ENS name on Ethereum mainnet and shows the name, and an https avatar when one verifies. The profile still stores the `0x` address. A Sepolia-only name is not shown. Logging in does not write the name.
- The Dockerfile sets `IPE_GD_WITHOUTAVIF=1` when installing PHP extensions. No payment, listing, or settlement behaviour changes.
- EmpiyaP2P, EmpiyaPayments, the PawaPay client, and the operator signer are untouched.

### Demo of the new work

The maintainer has run both flows through to the end on localhost and on production:

1. Pay a Zambian mobile-money number in kwacha from USDT, through settlement.
2. Buy USDT with mobile money, through release.

Each flow was also started from the assistant and carried through. The demo spec is `e2e/04-demo-video.spec.ts`: one 2–4 minute, 1280×720 take with no music, covering connect MetaMask, then List USDT, List MoMo, and Pay with USDT in ZMW, then the assistant quoting the ZMW price. The mp4 is not in the repository (`e2e-videos/` is gitignored). The shot list is in [packages/empiya-agent/README.md](./packages/empiya-agent/README.md) under “Demo”.

Those production runs were on the submission, https://p2p.oneziko.com/.

---

## 8. Related disclosure

On-chain pre-existing work is disclosed separately in the contracts repo: [`HACKATHON_DISCLOSURE.md`](https://github.com/Chizzoz/p2p-momo-crypto-exchange/blob/main/HACKATHON_DISCLOSURE.md).
