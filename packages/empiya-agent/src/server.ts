import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { flows } from './flows.ts';
import { FixtureMarketClient } from './markets/fixture.ts';
import { HttpMarketClient } from './markets/httpClient.ts';
import type { MarketClient } from './markets/types.ts';
import { RateEngine } from './rates/engine.ts';
import { defaultRateSources } from './rates/httpSources.ts';
import { QuoteService } from './rates/quotes.ts';
import { AgentApi } from './safety/agentApi.ts';
import { loadAgentKeys, SafetyGate } from './safety/gate.ts';
import { fetchWhoami } from './safety/remoteKey.ts';
import { MemoryProposalStore, type ProposalStore } from './safety/store.ts';
import { getTradeStatus, preparePayWithUsdt, requestBuy } from './tools/prepareTools.ts';
import { suggestListPriceTool } from './tools/pricing.ts';
import { diagnoseSettlements } from './tools/watch.ts';
import {
  compareOfferToMarket,
  getQuote,
  getReferenceRate,
  listOffers,
  validateRecipientTool,
  type ToolResult,
} from './tools/readTools.ts';

const readOnly = { readOnlyHint: true, openWorldHint: true } as const;

function integerEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }
  return value;
}

function marketsFromEnv(): MarketClient {
  const baseUrl = process.env.EMPIYA_API_BASE_URL?.trim();
  if (!baseUrl) {
    return new FixtureMarketClient();
  }
  return new HttpMarketClient(baseUrl);
}

function asCallResult(result: ToolResult) {
  const body = result.ok
    ? result.data
    : { code: result.code, error: result.error, details: result.details };
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(body, null, 2) }],
    isError: !result.ok,
  };
}

async function resourceJson(load: () => Promise<unknown> | unknown): Promise<string> {
  try {
    return JSON.stringify(await load(), null, 2);
  } catch (error) {
    return JSON.stringify(
      { ok: false, error: error instanceof Error ? error.message : 'Resource read failed.' },
      null,
      2,
    );
  }
}

const sources = defaultRateSources();
const rates = new RateEngine({
  ...sources,
  toleranceBps: integerEnv('EMPIYA_RATE_TOLERANCE_BPS', 150),
  cryptoMaxAgeMs: integerEnv('EMPIYA_CRYPTO_MAX_AGE_MS', 5 * 60 * 1000),
  fiatMaxAgeMs: integerEnv('EMPIYA_FIAT_MAX_AGE_MS', 50 * 60 * 60 * 1000),
});
const quotes = new QuoteService(rates, {
  ttlMs: integerEnv('EMPIYA_QUOTE_TTL_MS', 60_000),
});
const markets = marketsFromEnv();
const context = { rates, quotes, markets };
const configuredKeys = loadAgentKeys(process.env.EMPIYA_AGENT_KEYS_JSON);
const apiKey = process.env.EMPIYA_AGENT_API_KEY?.trim();
const apiBaseUrl = process.env.EMPIYA_API_BASE_URL?.trim();
const serviceToken = process.env.EMPIYA_AGENT_SERVICE_TOKEN?.trim();
const userKey = configuredKeys.length === 0 && apiKey && apiBaseUrl
  ? await fetchWhoami(apiBaseUrl, apiKey)
  : null;
const safety = new SafetyGate(userKey ? [userKey] : configuredKeys);
const remoteToken = serviceToken || (userKey ? apiKey : undefined);
const remote = apiBaseUrl && remoteToken ? new AgentApi(apiBaseUrl, remoteToken) : null;
const store: ProposalStore = remote ?? new MemoryProposalStore();
const prepare = {
  ...context,
  safety,
  store,
  agentSecret: process.env.EMPIYA_AGENT_API_KEY,
  resolveEnsName: remote ? (name: string) => remote.resolveEns(name) : undefined,
  remoteStatus: serviceToken && remote
    ? (subject: 'pay' | 'listing', id: string) => remote.tradeStatus(subject, id)
    : undefined,
  remoteWatch: serviceToken && remote ? () => remote.stuckSettlements() : undefined,
};

const server = new McpServer({
  name: 'empiya',
  version: '0.3.0',
});

server.registerTool(
  'get_reference_rate',
  {
    description:
      'Reference price for 1 USDT in a local currency. Combines two USDT/USD sources and two USD/fiat sources. This is not an on-chain oracle and it does not move money.',
    inputSchema: { currency: z.string() },
    annotations: readOnly,
  },
  async ({ currency }) => asCallResult(await getReferenceRate(context, currency)),
);

server.registerTool(
  'get_quote',
  {
    description:
      'Build an expiring quote for pay_with_usdt or buy_usdt. Pass exactly one of usdt_amount or fiat_amount. The quote is stored in this process until it expires. It does not reserve liquidity or move money.',
    inputSchema: {
      direction: z.enum(['pay_with_usdt', 'buy_usdt']),
      currency: z.string(),
      usdt_amount: z.string().optional(),
      fiat_amount: z.string().optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  async ({ direction, currency, usdt_amount, fiat_amount }) =>
    asCallResult(
      await getQuote(context, {
        direction,
        currency,
        usdtAmount: usdt_amount,
        fiatAmount: fiat_amount,
      }),
    ),
);

server.registerTool(
  'list_offers',
  {
    description: 'List open Sell USDT and Sell MoMo offers. Read-only.',
    inputSchema: {
      currency: z.string().optional(),
      kind: z.enum(['sell_usdt', 'sell_momo']).optional(),
    },
    annotations: readOnly,
  },
  async ({ currency, kind }) => asCallResult(await listOffers(context, { currency, kind })),
);

server.registerTool(
  'compare_offer_to_market',
  {
    description:
      'Compare an offer unit price (local currency per 1 USDT) with the reference rate. Returns the premium in basis points and whether it sits inside the band. Default band is 300 bps.',
    inputSchema: {
      kind: z.enum(['sell_usdt', 'sell_momo']),
      currency: z.string(),
      unit_price: z.string(),
      max_distance_bps: z.number().int().nonnegative().optional(),
    },
    annotations: readOnly,
  },
  async ({ kind, currency, unit_price, max_distance_bps }) =>
    asCallResult(
      await compareOfferToMarket(context, {
        kind,
        currency,
        unitPrice: unit_price,
        maxDistanceBps: max_distance_bps,
      }),
    ),
);

server.registerTool(
  'validate_recipient',
  {
    description:
      'Check a mobile-money number against supported markets. Zambia numbers resolve MTN, Airtel, or Zamtel. A valid number is not approval to pay it.',
    inputSchema: {
      phone: z.string(),
      country_iso3: z.string().optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ phone, country_iso3 }) => asCallResult(validateRecipientTool(phone, country_iso3)),
);

const proposalAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

server.registerTool(
  'suggest_list_price',
  {
    description:
      'Suggest a Sell USDT list price at a spread over the reference rate, from -500 to 1000 basis points. Requires a validated two-source rate. This does not create a listing, spend the daily limit, or move money.',
    inputSchema: {
      currency: z.string(),
      usdt_amount: z.string(),
      spread_bps: z.number().int().min(-500).max(1000),
    },
    annotations: readOnly,
  },
  async ({ currency, usdt_amount, spread_bps }) =>
    asCallResult(
      await suggestListPriceTool(prepare, {
        currency,
        usdtAmount: usdt_amount,
        spreadBps: spread_bps,
      }),
    ),
);

server.registerTool(
  'prepare_listing',
  {
    description:
      'Prepare a Sell MoMo or Sell USDT listing for the profile that owns this agent key. Returns approval_url. Does not collect mobile money or deposit USDT. Requires EMPIYA_API_BASE_URL and a user agent key. A service token cannot prepare a listing.',
    inputSchema: {
      kind: z.enum(['sell_momo', 'sell_usdt']),
      fiat_amount: z.string().optional(),
      usdt_amount: z.string().optional(),
      unit_price: z.string().optional(),
    },
    annotations: proposalAnnotations,
  },
  async (input) => {
    if (!remote) {
      return asCallResult({
        ok: false,
        code: 'unavailable',
        error: 'Set EMPIYA_API_BASE_URL and a user agent key before preparing a listing.',
      });
    }
    try {
      const data = await remote.prepareListing(input);
      return asCallResult({ ok: true, data });
    } catch (error) {
      return asCallResult({
        ok: false,
        code: 'rejected',
        error: error instanceof Error ? error.message : 'Could not prepare the listing.',
      });
    }
  },
);

server.registerTool(
  'prepare_pay_with_usdt',
  {
    description:
      'Prepare a USDT payment to a mobile-money number. Dry-run by default. A submitted proposal waits for a human to approve it. This tool never sends mobile money or signs a transaction.',
    inputSchema: {
      quote_id: z.string(),
      phone: z.string(),
      country_iso3: z.string().optional(),
      idempotency_key: z.string(),
      dry_run: z.boolean().optional(),
    },
    annotations: proposalAnnotations,
  },
  async ({ quote_id, phone, country_iso3, idempotency_key, dry_run }) =>
    asCallResult(
      await preparePayWithUsdt(prepare, {
        quoteId: quote_id,
        phone,
        countryIso3: country_iso3,
        idempotencyKey: idempotency_key,
        dryRun: dry_run !== false,
      }),
    ),
);

server.registerTool(
  'request_buy',
  {
    description:
      'Prepare a request to buy an open Sell USDT offer at a quoted rate. The offer must sit inside 300 bps of that quote. buyer_address may be a 0x address or a mainnet ENS name; a name is resolved before the proposal is stored. Dry-run by default. This tool does not reserve the listing or take mobile money.',
    inputSchema: {
      offer_id: z.string(),
      quote_id: z.string(),
      buyer_address: z.string(),
      idempotency_key: z.string(),
      dry_run: z.boolean().optional(),
    },
    annotations: proposalAnnotations,
  },
  async ({ offer_id, quote_id, buyer_address, idempotency_key, dry_run }) =>
    asCallResult(
      await requestBuy(prepare, {
        offerId: offer_id,
        quoteId: quote_id,
        buyerAddress: buyer_address,
        idempotencyKey: idempotency_key,
        dryRun: dry_run !== false,
      }),
    ),
);

server.registerTool(
  'get_trade_status',
  {
    description:
      'Read a proposal, a Pay with USDT transfer, or a Sell USDT listing. A stored proposal includes approval_url for a person to open. After they approve, the proposal includes momo_transfer_id or transaction_id; read that pay or listing id to follow settlement. This tool does not change the trade.',
    inputSchema: {
      subject: z.enum(['proposal', 'pay', 'listing']),
      id: z.string(),
    },
    annotations: readOnly,
  },
  async ({ subject, id }) => asCallResult(await getTradeStatus(prepare, { subject, id })),
);

server.registerTool(
  'diagnose_settlements',
  {
    description:
      'List mobile-money transfers that completed without the matching on-chain release or settle. Read only. It does not call the operator and it does not include phone numbers.',
    inputSchema: {},
    annotations: readOnly,
  },
  async () => asCallResult(await diagnoseSettlements(prepare)),
);

server.registerResource(
  'flows',
  'empiya://flows',
  {
    description: 'State machines for Sell USDT, Sell MoMo, and Pay with USDT.',
    mimeType: 'application/json',
  },
  async uri => ({
    contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(flows, null, 2) }],
  }),
);

server.registerResource(
  'markets',
  'empiya://markets',
  {
    description: 'Countries, currencies, and mobile-money networks. Does not include prices.',
    mimeType: 'application/json',
  },
  async uri => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: await resourceJson(() => markets.markets()),
      },
    ],
  }),
);

server.registerResource(
  'contracts',
  'empiya://contracts',
  {
    description: 'Chain id and contract addresses for the connected deployment.',
    mimeType: 'application/json',
  },
  async uri => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: await resourceJson(() => markets.contracts()),
      },
    ],
  }),
);

server.registerResource(
  'audit',
  'empiya://audit',
  {
    description: 'Recent agent tool decisions. Contains key ids and outcomes, never key secrets.',
    mimeType: 'application/json',
  },
  async uri => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify({ entries: safety.auditEntries().slice(-100) }, null, 2),
      },
    ],
  }),
);

server.registerResource(
  'zmw-reference-rate',
  'empiya://rates/zmw',
  {
    description: 'Latest ZMW reference rate, with sources and as-of time. Other currencies use get_reference_rate.',
    mimeType: 'application/json',
  },
  async uri => ({
    contents: [
      {
        uri: uri.href,
        mimeType: 'application/json',
        text: await resourceJson(async () => {
          const result = await getReferenceRate(context, 'ZMW');
          return result.ok ? result.data : { code: result.code, error: result.error, details: result.details };
        }),
      },
    ],
  }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('empiya agent MCP server listening on stdio');
