import { test, expect } from '@playwright/test';
import { ethers } from 'ethers';
import { login } from './helpers/auth';
import { caption, installCaptions } from './helpers/captions';

test.use({
  channel: 'chrome',
  viewport: { width: 1280, height: 720 },
  video: { mode: 'on', size: { width: 1280, height: 720 } },
});

test.describe('Demo video', () => {
  test('ZMW walkthrough, 2 to 4 minutes', async ({ page }) => {
    test.setTimeout(300_000);
    const wallet = ethers.Wallet.createRandom();

    await page.exposeFunction('__empiyaSign', async (hexMessage: string) => {
      const text = ethers.utils.toUtf8String(hexMessage);
      return wallet.signMessage(text);
    });

    await installCaptions(page);
    await page.addInitScript(address => {
      const provider = {
        isMetaMask: true,
        selectedAddress: address,
        chainId: '0xaa36a7',
        request: async ({
          method,
          params,
        }: {
          method: string;
          params?: unknown[];
        }) => {
          switch (method) {
            case 'eth_requestAccounts':
            case 'eth_accounts':
              return [address];
            case 'eth_chainId':
              return '0xaa36a7';
            case 'net_version':
              return '11155111';
            case 'wallet_switchEthereumChain':
            case 'wallet_addEthereumChain':
              return null;
            case 'eth_getBalance':
              return '0x56bc75e2d63100000';
            case 'eth_call':
              return '0x000000000000000000000000000000000000000000000000000000003b9aca00';
            case 'eth_getCode':
              return '0x01';
            case 'personal_sign':
            case 'eth_sign':
              return await (window as any).__empiyaSign(String(params?.[0] ?? ''));
            default:
              throw new Error(`Demo wallet stops before ${method}.`);
          }
        },
        on() {},
        removeListener() {},
      };
      Object.defineProperty(window, 'ethereum', {
        configurable: true,
        get: () => provider,
      });
    }, wallet.address);

    await page.goto('/');
    await caption(
      page,
      'Connect with MetaMask',
      'Sepolia account. The site asks the wallet to sign in.',
    );
    await page.waitForTimeout(8_000);
    await page.getByRole('button', { name: 'MetaMask' }).click();
    await expect(page.getByRole('button', { name: 'List USDT' }).first()).toBeVisible({
      timeout: 30_000,
    });
    await caption(
      page,
      'Wallet connected',
      'MetaMask signed the login. This account is now signed in.',
    );
    await page.waitForTimeout(18_000);

    await page.context().clearCookies();
    await login(page, 'seller@empiya.test');
    await page.goto('/dashboard');
    await caption(
      page,
      'List USDT',
      'Zambia. The unit price is kwacha per USDT.',
    );
    await page.getByRole('button', { name: 'List USDT' }).first().click();
    await expect(page.getByText(/List USDT \(get MoMo\)/i)).toBeVisible();
    await page.locator('#amount').fill('10');
    await page.waitForTimeout(1200);
    const unitPrice = await page.locator('#price').inputValue();
    await caption(
      page,
      'ZMW unit price',
      unitPrice
        ? `${unitPrice} ZMW per USDT, from the reference rate.`
        : 'Enter the kwacha price per USDT.',
    );
    await expect(
      page.getByRole('button', { name: /Deposit|Create|List|Confirm/i }).first(),
    ).toBeVisible();
    await page.waitForTimeout(22_000);

    await page.context().clearCookies();
    await login(page, 'buyer@empiya.test');
    await page.goto('/momo-offers');
    await caption(
      page,
      'List MoMo',
      'Deposit kwacha first. USDT follows the ZMW reference price.',
    );
    await page.getByRole('button', { name: 'List MoMo' }).first().click();
    await expect(page.getByText(/List MoMo \(get USDT\)/i)).toBeVisible();
    await expect(page.getByText(/Currency:/)).toContainText('ZMW');
    await page.locator('#momo_fiat_amount').fill('250');
    await expect(page.locator('#momo_usdt_amount')).not.toHaveValue('', {
      timeout: 10_000,
    });
    const suggested = await page.locator('#momo_usdt_amount').inputValue();
    await caption(
      page,
      '250 ZMW',
      suggested
        ? `Suggested ${suggested} USDT at the reference price.`
        : 'USDT amount follows the reference price.',
    );
    await page.waitForTimeout(22_000);

    await page.context().clearCookies();
    await login(page, 'seller@empiya.test');
    await page.goto('/pay');
    await expect(page.getByRole('heading', { name: /Pay with USDT/i })).toBeVisible();
    await caption(
      page,
      'Pay with USDT',
      'Send kwacha to a Zambian mobile-money number.',
    );
    const zambia = await page
      .locator('#country option')
      .filter({ hasText: /Zambia/i })
      .getAttribute('value');
    await page.locator('#country').selectOption(zambia ?? '');
    const mtn = page.getByRole('button', { name: /MTN/i }).first();
    if (await mtn.count()) {
      await mtn.click();
    }
    await page.locator('#mobile').fill('260763456789');
    await page.locator('#fiat_amount').fill('100');
    await expect(page.locator('#amount')).not.toHaveValue('', { timeout: 10_000 });
    const usdt = await page.locator('#amount').inputValue();
    await caption(
      page,
      '100 ZMW',
      usdt
        ? `${usdt} USDT, calculated from the reference price.`
        : 'USDT is calculated from the reference price.',
    );
    await page.getByRole('button', { name: /Review payment/i }).click();
    await expect(page.getByRole('button', { name: /Pay USDT/i }).first()).toBeVisible();
    await page.waitForTimeout(22_000);

    await page.context().clearCookies();
    await login(page, 'buyer@empiya.test');
    await page.goto('/assistant');
    const clear = page.getByRole('button', { name: 'Clear' });
    if (await clear.isVisible()) {
      await clear.click();
      await expect(page.locator('.assistant-reply')).toHaveCount(0);
    }
    await caption(
      page,
      'Assistant',
      'Ask for the ZMW reference price. The reply quotes that rate.',
    );
    await page.locator('#assistant_body').fill(
      'What is the current Zambia ZMW reference price for one USDT? Reply with the rate only.',
    );
    const reply = page.waitForResponse(
      response =>
        response.url().includes('/assistant/messages') &&
        response.request().method() === 'POST',
      { timeout: 90_000 },
    );
    await page.getByRole('button', { name: 'Send' }).click();
    await reply;
    await expect(page.locator('.assistant-reply').last()).toBeVisible({
      timeout: 20_000,
    });
    await caption(
      page,
      'ZMW quote',
      'The assistant quoted the reference price. A person still approves before money moves.',
    );
    await page.waitForTimeout(20_000);
  });
});
