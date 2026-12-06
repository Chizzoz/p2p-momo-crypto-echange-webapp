# Playwright video walkthroughs

The demo video is one file, 2 to 4 minutes, at least 720p, with no music. Every amount is in ZMW. `e2e/04-demo-video.spec.ts` records all five chapters in one 1280×720 take:

1. **Connect with MetaMask** — wallet prompt and the connected account.
2. **List USDT** — listing modal and the ZMW unit price. The chain deposit is not sent.
3. **List MoMo** — offer modal, ZMW amount, and the suggested USDT. The collect is not sent.
4. **Pay with USDT** — ZMW amount to the Zambia sandbox MTN number `+260763456789`. The chain payment is not sent.
5. **Assistant** — ask for the ZMW reference price and show the quote in the reply.

The webm is written under `e2e-results/`. `e2e-videos/empiya-walkthrough.mp4` is the local file and is gitignored.

Specs `01`–`03` still record List USDT, List MoMo, and Pay with USDT on their own. They mock the wallet and do not open the assistant. `npm run e2e:walkthrough` runs those three, and `npm run e2e:combine` joins them. Do not add a music track.

Videos land in `e2e-results/**/*.webm`. After a successful run they are also copied to:

- `e2e-videos/01-sell-usdt.webm`
- `e2e-videos/02-sell-momo.webm`
- `e2e-videos/03-pay-with-usdt.webm`
- `e2e-videos/empiya-walkthrough.mp4` — all three with chapter markers

HTML report: `e2e-report/` (`npm run e2e:report`).

Combine only (after videos exist): `npm run e2e:combine`.

## Setup

```bash
cd p2p-momo-crypto-echange-webapp
npm install -D @playwright/test
npx playwright install chromium
ddev exec php scripts/setup-walkthrough-users.php
```

Demo logins (password `password`):

- `seller@empiya.test` — Sell USDT / Pay with USDT
- `buyer@empiya.test` — Sell MoMo (MoMo-bound profile)

## Record

```bash
# Ensure DDEV is up and Vite assets are available (npm run build or npm run dev)
npm run e2e:walkthrough
```

Optional:

```bash
PLAYWRIGHT_SLOWMO=500 PLAYWRIGHT_BASE_URL=http://empiya-p2p-webapp.ddev.site npm run e2e:walkthrough
npx playwright show-report e2e-report
```

## Notes

- Specs `01`–`03` use a wallet mock (`eth_requestAccounts` and Sepolia `chainId`). `04-demo-video.spec.ts` signs the login with an in-page MetaMask provider.
- On-chain `deposit` / `pay` / `depositAndReserve` are not sent in these videos.
- Use Zambian Kwacha (ZMW) for tests. Keep the listing country and the pay currency on ZMW.
- Use a Zambia sandbox mobile number from the [PawaPay test numbers](https://docs.pawapay.io/v2/docs/test_numbers#zambia): Airtel `+260973456789`, MTN `+260763456789`, Zamtel `+260953456700`. The walkthrough pay step uses the MTN number.
- The demo file must stay between 2 and 4 minutes and at least 720p. `04-demo-video.spec.ts` records at 1280×720. Do not add a music track.
