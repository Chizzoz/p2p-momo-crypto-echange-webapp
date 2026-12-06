# e-Mpiya P2P MoMo Crypto eXchange (Web App)

Laravel + Inertia/React frontend for the e-Mpiya P2P mobile-money crypto exchange.

**Hackathon judges (ETHGlobal Agentic Markets, Continuity track):** the submission is https://p2p.oneziko.com/. [HACKATHON_DISCLOSURE.md](./HACKATHON_DISCLOSURE.md) separates what the project already was through `645ba5a` (16 November 2026) from what section 7 added during the event. Setup for the agent interface is in [packages/empiya-agent/README.md](./packages/empiya-agent/README.md).  
**Investors:** [docs/INVESTOR_MEMORANDUM.md](./docs/INVESTOR_MEMORANDUM.md) · pitch deck [docs/e-mpiya-pitchdeck.html](./docs/e-mpiya-pitchdeck.html)

1. Frontend repository: https://github.com/Chizzoz/p2p-momo-crypto-echange-webapp  
   Demo DApp: https://p2p.oneziko.com/
2. Smart contracts (Hardhat): https://github.com/Chizzoz/p2p-momo-crypto-exchange

## Stack

| Piece | Choice |
| --- | --- |
| App | Laravel 13, Jetstream 5, Inertia 2, React (TypeScript), Tailwind, MySQL |
| Chain | ethers.js v5, MetaMask, Alchemy Sepolia RPC |
| Fiat | Bundled [laravel-pawapay](https://github.com/Chizzoz/laravel-pawapay) (`packages/laravel-pawapay`) |
| Operator | Server-only `EMPIYA_OPERATOR_PRIVATE_KEY` via `scripts/empiya-operator.mjs` |
| Deploy | Dokploy + FrankenPHP PHP 8.3 (`Dockerfile`) |

## Current network (Sepolia)

Chain ID `11155111`. Addresses must match the contracts repo deploy:

| Role | Env (browser build) | Env (server) | Current address |
| --- | --- | --- | --- |
| EmpiyaP2P | `VITE_EMPIYA_P2P_ADDRESS` | `EMPIYA_P2P_ADDRESS` | `0x76E69285D4dED0E5959F219014D4a64fc612d9Be` |
| EmpiyaPayments | `VITE_EMPIYA_PAYMENTS_ADDRESS` | `EMPIYA_PAYMENTS_ADDRESS` | `0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de` |
| Mock USDT (6 dp) | `VITE_USDT_ADDRESS` | `EMPIYA_USDT_ADDRESS` | `0x2A51b5d05bbbDAB5A5746ed35C1A7708f7ADe6eD` |

**Important:** `VITE_*` values are baked in at **image/Vite build time**. Setting them only as runtime env in Dokploy will leave the browser bundle empty and surface `Set VITE_EMPIYA_P2P_ADDRESS…`. See [DOKPLOY.md](./DOKPLOY.md).

Never put operator or PawaPay private keys in `VITE_*`.

ABIs: `resources/js/abis/`. Helpers: `resources/js/lib/chain.ts`, `contracts.ts`, `units.ts`.

## Product surfaces

| Route | Purpose |
| --- | --- |
| `/` | Marketing landing + markets + **USDT offers** preview |
| `/listings` | Full open **Sell USDT** marketplace |
| `/momo-offers` | Full open **Sell MoMo** marketplace |
| `/dashboard` | USDT balance, per-currency fiat wallets, my listings, purchases (auth) |
| `/pay` | **Pay with USDT** · redeem as MoMo |
| `/exchange-rates` | Hourly USDT reference series |
| `/assistant` | In-app assistant, after a model key is saved on the profile |
| `/agent/proposals` | Prepared trades waiting for that person's approval |

List USDT and List MoMo open from header / Welcome as **modals** (same pattern).

### Three services

1. **Sell USDT** — MetaMask → approve USDT → EmpiyaP2P `deposit` → listing. Buyer requests → seller `reserve(buyer)` → PawaPay MoMo collect → operator `releaseToBuyer` → seller **fiat wallet credit** (per currency) → optional MoMo withdraw later.
2. **Sell MoMo** — List MoMo modal → PawaPay collect at seller rate → open offer on `/momo-offers`. Filler `depositAndReserve` → operator `releaseToBuyer` → MoMo seller’s fiat proceeds credited / USDT to the MoMo seller’s wallet address.
3. **Pay with USDT** — Client `EmpiyaPayments.pay` → PawaPay payout to recipient MoMo (country → currency/network) → operator `settle` on success; **`refund` on payout REJECTED/FAILED**. Amounts rounded to provider precision before PawaPay.

## Agent interface

`packages/empiya-agent` is the Agentic Markets MCP server and reference-rate service. It does not hold a wallet key or the operator key, and it does not move money. A prepared trade waits for a logged-in person to approve it. Setup, tools, and the judge notes are in [packages/empiya-agent/README.md](packages/empiya-agent/README.md). From the checkout root, an MCP client starts it with `npm --prefix packages/empiya-agent start`.

A signed-in person can also save their own model key and talk to the assistant at `/assistant`, or from the corner panel on other pages. The assistant reads rates, offers, and markets, resolves a mainnet ENS name, and can prepare a listing. It cannot approve or pay. Links it gives to pages on this site open in the same tab, and the corner panel stays open.

Wallet addresses show a mainnet primary ENS name when that address has one. The stored value is still the `0x` address. Completed chain steps that stored a transaction hash link to Sepolia Etherscan. Older completed trades have no hash and no link.

Read API for that server:

| Route | Purpose |
| --- | --- |
| `GET /api/agent/v1/offers` | Open Sell USDT and Sell MoMo offers |
| `GET /api/agent/v1/markets` | Countries, currencies, and mobile-money networks |
| `GET /api/agent/v1/contracts` | Chain id and contract addresses for this deployment |
| `GET /api/agent/v1/interface` | What a second agent can call, and that a human still approves |
| `GET /api/agent/v1/ens?name=` | Resolve an ASCII mainnet ENS name to an address |
| `GET /api/agent/v1/settlements/stuck` | Completed mobile-money transfers not yet released or settled. Read-only |

Webhooks: `POST /webhooks/pawapay/deposits` and `/webhooks/pawapay/payouts` (plus scheduled status poller). Prefer `QUEUE_CONNECTION=database` (or redis) in production — `sync` can nest status jobs awkwardly.

USDT reference rates for the PawaPay currencies are captured hourly into `exchange_rates` (`php artisan empiya:capture-reference-rates`). Each hour stores the USDT/USD prints, the USD/fiat prints, and the crossed USDT/fiat composite. The container runs `schedule:work` unless `START_SCHEDULER=false`.

## Local setup (DDEV)

**Laravel 13 / PHP 8.3.** DDEV: PHP 8.3, nginx, MySQL 8.

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/), [DDEV](https://ddev.readthedocs.io/).

```bash
cd p2p-momo-crypto-echange-webapp
cp .env.example .env   # set VITE_* and PAWAPAY_* / EMPIYA_* as needed
ddev start
ddev composer install
ddev exec php artisan key:generate
ddev exec php artisan migrate
ddev npm install
ddev npm run build    # or: ddev npm run dev
ddev launch
```

Site: `http://empiya-p2p-webapp.ddev.site`  
DB (in container): host `db`, user/password/database `db`.

PHP **gmp** is enabled for MetaMask SIWE (`simplito/elliptic-php`).

**Always use `ddev npm …`** for installs/builds. Container `node_modules` is a Linux Docker volume; a Mac host `npm install` can break esbuild for DDEV. After clone: `ddev npm ci && ddev npm run build`.

Sellers need Sepolia ETH for gas and Mock USDT for deposits (mint from the contracts repo).

### Useful env (local)

```env
VITE_CHAIN_ID=11155111
VITE_ALCHEMY_API_KEY=
VITE_EMPIYA_P2P_ADDRESS=0x76E69285D4dED0E5959F219014D4a64fc612d9Be
VITE_EMPIYA_PAYMENTS_ADDRESS=0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de
VITE_USDT_ADDRESS=0x2A51b5d05bbbDAB5A5746ed35C1A7708f7ADe6eD
VITE_USDT_DECIMALS=6

PAWAPAY_API_KEY=
PAWAPAY_BASE_URL=https://api.sandbox.pawapay.io/v2
PAWAPAY_MODE=sandbox

EMPIYA_RPC_URL=
EMPIYA_CHAIN_ID=11155111
EMPIYA_OPERATOR_PRIVATE_KEY=
EMPIYA_P2P_ADDRESS=0x76E69285D4dED0E5959F219014D4a64fc612d9Be
EMPIYA_PAYMENTS_ADDRESS=0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de
```

## Production (Dokploy)

Deploys to **https://p2p.oneziko.com** via FrankenPHP. Full steps, build-args, and runtime env: **[DOKPLOY.md](./DOKPLOY.md)**.

After changing contract addresses: update Dokploy **Build args** for all `VITE_*`, then **rebuild** the image.

## PawaPay sandbox

Set `PAWAPAY_API_KEY` before live MoMo tests.

Use **Zambian Kwacha (ZMW)** for tests. Use these Zambia sandbox mobile numbers from the [PawaPay test numbers](https://docs.pawapay.io/v2/docs/test_numbers#zambia). They are the COMPLETED numbers for that market:

| Network | Code | Test number |
| --- | --- | --- |
| Airtel | `AIRTEL_OAPI_ZMB` | `+260973456789` |
| MTN | `MTN_MOMO_ZMB` | `+260763456789` |
| Zamtel | `ZAMTEL_ZMB` | `+260953456700` |

Fiat amounts sent to PawaPay are formatted to the provider’s allowed decimals (e.g. Airtel ZMW ≤ 2 places). Do not pass Eloquent `decimal:8` padding into payout payloads.

Smoke checks:

```bash
ddev exec php scripts/smoke-integration.php      # config + RPC + PawaPay auth
ddev exec php scripts/smoke-pawapay-sandbox.php  # deposit + payout COMPLETED numbers
```

## Playwright walkthroughs

Records **Sell USDT**, **Sell MoMo**, and **Pay with USDT**:

```bash
ddev exec php scripts/setup-walkthrough-users.php
npm run e2e:walkthrough   # records videos + combines chapters
```

See [e2e/README.md](./e2e/README.md). Combined video: `e2e-videos/empiya-walkthrough.mp4` (chapter markers for each service).

## Related contracts docs

See the Hardhat repo README for EmpiyaP2P / EmpiyaPayments roles, caps, and backend settlement rules.
