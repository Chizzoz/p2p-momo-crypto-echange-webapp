<?php

return [
    'rpc_url' => env('EMPIYA_RPC_URL', env('VITE_ALCHEMY_API_KEY')
        ? 'https://eth-sepolia.g.alchemy.com/v2/'.env('VITE_ALCHEMY_API_KEY')
        : 'https://ethereum-sepolia-rpc.publicnode.com'),

    'chain_id' => (int) env('EMPIYA_CHAIN_ID', env('VITE_CHAIN_ID', 11155111)),

    'explorer_url' => env('EMPIYA_EXPLORER_URL', 'https://sepolia.etherscan.io'),

    // ENS names people already own live on Ethereum mainnet, not on the Sepolia registry.
    'mainnet_rpc_url' => env('EMPIYA_MAINNET_RPC_URL', env('VITE_ALCHEMY_API_KEY')
        ? 'https://eth-mainnet.g.alchemy.com/v2/'.env('VITE_ALCHEMY_API_KEY')
        : 'https://ethereum-rpc.publicnode.com'),

    'operator_private_key' => env('EMPIYA_OPERATOR_PRIVATE_KEY'),

    'p2p_address' => env('EMPIYA_P2P_ADDRESS', env('VITE_EMPIYA_P2P_ADDRESS')),

    'payments_address' => env('EMPIYA_PAYMENTS_ADDRESS', env('VITE_EMPIYA_PAYMENTS_ADDRESS')),

    'usdt_address' => env('EMPIYA_USDT_ADDRESS', env('VITE_USDT_ADDRESS', '0x7169D38820dfd117C3FA1f22a697dBA58d90BA06')),

    'usdt_decimals' => (int) env('EMPIYA_USDT_DECIMALS', env('VITE_USDT_DECIMALS', 6)),

    // Shared by the MCP process and this app. Not a wallet key and not the operator key.
    'agent_service_token' => env('EMPIYA_AGENT_SERVICE_TOKEN'),
];
