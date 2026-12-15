/**
 * Proposed treasury destinations supplied by the account owner.
 *
 * These are configuration records only. They are deliberately NOT active:
 * no deposit or withdrawal code may use them until a trusted backend,
 * network-specific validation, admin approval, and transaction monitoring
 * are implemented and reviewed.
 *
 * ETH is the native Ethereum Mainnet asset (not an ERC-20 token).
 * USDT is designated on TRON (TRC-20), not Ethereum (ERC-20).
 */
export const TREASURY_WALLET_ROTATION_HOURS = 3;

export const TREASURY_DESTINATIONS = Object.freeze({
  eth: Object.freeze({
    asset: 'ETH',
    network: 'ethereum-mainnet',
    standard: 'native',
    address: '0xa2686D0a1D9E03d180fd9569cc8577A5d9dEfda6',
    status: 'pending_admin_activation',
    transfersEnabled: false,
  }),
  btc: Object.freeze({
    asset: 'BTC',
    network: 'bitcoin-mainnet',
    standard: 'native-segwit',
    address: 'bc1qwtlzcy24t2xe3k7q607k4myttanspdwlmsvhes',
    status: 'pending_admin_activation',
    transfersEnabled: false,
  }),
  usdt: Object.freeze({
    asset: 'USDT',
    network: 'tron-mainnet',
    standard: 'trc20',
    address: 'TEp4wYZcYtyGCMyr28f9bYovNYpcpWX9cU',
    status: 'pending_admin_activation',
    transfersEnabled: false,
  }),
});

export const TREASURY_DESTINATIONS_REQUIRE_APPROVAL = true;
