/**
 * Read-only description of the flows that already exist in the Laravel app.
 * The agent tools do not advance these states.
 */
export const flows = {
  reference_only: true,
  flows: [
    {
      id: 'sell_usdt',
      summary: 'A seller escrows USDT. A buyer pays by mobile money. The operator releases USDT to the buyer.',
      states: [
        'Seller approves Mock USDT and calls EmpiyaP2P.deposit. Listing status is Open (0).',
        'Buyer calls request-buy. reserved_buyer is set. Listing stays Open.',
        'Seller calls reserve(buyer) on-chain. Status becomes Processing (1) and reservation_id is set.',
        'Buyer pays a PawaPay deposit (momo_transfers.purpose = p2p_buy).',
        'On COMPLETED, the operator calls releaseToBuyer. Status becomes Complete (2) and the seller fiat wallet is credited.',
      ],
    },
    {
      id: 'sell_momo',
      summary: 'A lister pays mobile money at their rate. A filler escrows USDT. The operator releases it to the lister.',
      states: [
        'Lister starts a PawaPay collect. Buy order status is pending_momo.',
        'Deposit COMPLETED. Status becomes open and the offer is visible on /momo-offers.',
        'Filler calls depositAndReserve. Status becomes filling.',
        'Operator calls releaseToBuyer. Status becomes complete. USDT goes to the MoMo lister and fiat proceeds are credited.',
      ],
    },
    {
      id: 'pay_with_usdt',
      summary: 'A wallet pays USDT into EmpiyaPayments. PawaPay pays the recipient mobile-money number. The operator settles or refunds.',
      states: [
        'Client calls EmpiyaPayments.pay.',
        'Laravel starts a PawaPay payout (momo_transfers.purpose = pay_redeem).',
        'COMPLETED: operator calls settle.',
        'REJECTED or FAILED: operator calls refund. USDT returns to the payer.',
      ],
    },
  ],
} as const;
