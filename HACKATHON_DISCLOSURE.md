# Hackathon disclosure — e-Mpiya webapp

**Event:** [ETHGlobal Agentic Markets](https://ethglobal.com/events/agenticmarkets) (3–10 December 2026, async)  
**Track:** Continuity. This repository already exists and is public. The submission will be new work on top of it (Extend Open Source or Ship a Feature — named at submission).  
**Status of this file:** Sections 1–6 are the **baseline**, the product as it stood before Agentic Markets. Section 7 lists the work done during the event, checked against `edcc4c8` on 5 December 2026. The demo video and the two sandbox runs are not recorded yet.

**Repository:** [Chizzoz/p2p-momo-crypto-echange-webapp](https://github.com/Chizzoz/p2p-momo-crypto-echange-webapp)  
**Companion contracts:** [Chizzoz/p2p-momo-crypto-exchange](https://github.com/Chizzoz/p2p-momo-crypto-exchange)  
**Baseline commit:** [`645ba5ad8b3c41a3a8256fc7f8000187d347ed13`](https://github.com/Chizzoz/p2p-momo-crypto-echange-webapp/commit/645ba5ad8b3c41a3a8256fc7f8000187d347ed13) (`main`, 16 November 2026 — merge of pull request #12)  
**Baseline prepared:** 4 December 2026  
**Live demo of this baseline:** https://p2p.oneziko.com/  
**Product:** e-Mpiya — P2P USDT ↔ mobile money (MoMo) exchange

Judges should treat **everything through `645ba5a` as pre-existing**. Only commits after this baseline that are listed in section 7 are Agentic Markets work.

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

- **Pre-existing (this entire repository through `645ba5a`):** the Laravel/Jetstream application, MetaMask login, all three product loops (Sell USDT, Sell MoMo, Pay with USDT), PawaPay wiring, operator settlement, fiat wallets, marketplace and dashboard, production deploy, tests and walkthrough tooling, and the Sepolia contracts it calls.
- **Not claimed as invented here:** Laravel, Jetstream, MetaMask, PawaPay, or the smart-contract platform those loops sit on.
- **Agentic Markets work:** section 7 only. The three MoMo loops, the operator, and the live site are not part of it.

Please judge the event on section 7, checked against `git diff 645ba5a..HEAD`. Do not treat the live demo or the three MoMo loops as work done during Agentic Markets.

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

### New functionality

- Package `@empiya/agent` (`packages/empiya-agent`). An MCP server an agent can call. It holds no wallet key and no operator key.
- Reference rates and quotes. Two sources must agree within 150 bps. A stale or single source cannot be submitted as a trade. Quotes are reference prices, not an on-chain oracle.
- `prepare_pay_with_usdt` and `request_buy`. Both return a proposal. Dry run is the default. Spending limits, a recipient allowlist, and idempotency are enforced before a proposal is stored.
- `get_trade_status` for a proposal, a Pay with USDT transfer, or a Sell USDT listing. Phone numbers are masked.
- Human approval at `/agent/proposals/{id}`. The person who approves is logged in. Pay approval signs the existing `EmpiyaPayments.pay` in the browser, then the app calls the existing payout. Buy approval uses the same checks as a normal buy request and only sets `reserved_buyer`.
- `suggest_list_price` suggests a Sell USDT price from the reference rate. It does not create a listing.
- `diagnose_settlements` and `GET /api/agent/v1/settlements/stuck` report completed mobile-money transfers that have not been released or settled. They do not call the operator.
- `/agent/proposals` lists prepared quotes and the rate sources for a logged-in person. `GET /api/agent/v1/interface` tells a second agent where the public offers are and that a human still approves.

### What changed in pre-existing flows

- `POST /trades/{transaction}/request-buy` now goes through `BuyRequestService`. The checks and the result are unchanged: the buyer must have a bound mobile-money profile, the wallet must match, the listing must be open, and the buyer cannot be the seller. It sets `reserved_buyer` only.
- The Dockerfile sets `IPE_GD_WITHOUTAVIF=1` when installing PHP extensions. No payment, listing, or settlement behaviour changes.
- EmpiyaP2P, EmpiyaPayments, the PawaPay client, and the operator signer are untouched.

### Demo of the new work

Not recorded yet. The shot list is in [packages/empiya-agent/README.md](./packages/empiya-agent/README.md) under “Demo to record”. The two sandbox runs (pay a Zambian number in kwacha from USDT, and buy USDT with mobile money through release) have not been executed for this submission.

The baseline demo remains https://p2p.oneziko.com/. That site is the pre-existing product.

---

## 8. Related disclosure

On-chain pre-existing work is disclosed separately in the contracts repo: [`HACKATHON_DISCLOSURE.md`](https://github.com/Chizzoz/p2p-momo-crypto-exchange/blob/main/HACKATHON_DISCLOSURE.md).
