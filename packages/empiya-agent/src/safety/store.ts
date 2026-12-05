export type QuoteSnapshot = {
  id: string;
  rate: string;
  as_of: string;
  expires_at: string;
  validated: boolean;
  degraded: boolean;
  sources: unknown;
};

export type AgentProposal = {
  id: string;
  kind: 'pay_with_usdt' | 'buy_usdt';
  status: 'awaiting_approval' | 'approving' | 'approved';
  dry_run: boolean;
  moves_money: false;
  approvable: boolean;
  blocked_reason: string | null;
  agent_key_id: string;
  idempotency_key: string;
  fingerprint: string;
  usdt_amount: string;
  fiat_amount: string;
  currency: string;
  quote: QuoteSnapshot;
  recipient: {
    e164: string;
    country_iso3: string | null;
    network_slug: string | null;
    network_label: string | null;
  } | null;
  offer_id: string | null;
  buyer_address: string | null;
  comparison: unknown;
  approval: string;
  created_at: string;
  approval_url?: string;
  momo_transfer_id?: number | null;
  transaction_id?: number | null;
};

export type StoredProposal = {
  proposal: AgentProposal;
  replay: boolean;
};

export interface ProposalStore {
  save(proposal: AgentProposal): Promise<StoredProposal>;
  find(id: string): Promise<AgentProposal | null>;
}

export class MemoryProposalStore implements ProposalStore {
  private readonly rows = new Map<string, AgentProposal>();

  save(proposal: AgentProposal): Promise<StoredProposal> {
    this.rows.set(proposal.id, proposal);
    return Promise.resolve({ proposal, replay: false });
  }

  find(id: string): Promise<AgentProposal | null> {
    return Promise.resolve(this.rows.get(id) ?? null);
  }
}

export const APPROVAL_TEXT =
  'A human must approve this proposal with a wallet signature or an explicit confirmation in the e-Mpiya app. This tool does not submit a mobile-money payment or an on-chain transaction.';
