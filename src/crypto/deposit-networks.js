// Mainnet deposit support is deliberately disabled until treasury custody,
// receiving-address ownership, RPC monitoring and security controls are approved.
export const CRYPTO_DEPOSIT_NETWORKS = Object.freeze([
  Object.freeze({
    networkCode: 'btc-bitcoin',
    asset: 'BTC',
    network: 'Bitcoin',
    chainFamily: 'utxo',
    mainnet: true,
    decimals: 8,
    assetStandard: 'Native BTC',
    walletProviders: Object.freeze(['trustwallet']),
    transactionHashPattern: /^[a-fA-F0-9]{64}$/,
    receivingAddress: null,
    receivingAddressStatus: 'unconfigured',
    requiredConfirmations: null,
    enabled: false
  }),
  Object.freeze({
    networkCode: 'eth-ethereum',
    asset: 'ETH',
    network: 'Ethereum',
    chainFamily: 'evm',
    chainId: 1,
    mainnet: true,
    decimals: 18,
    assetStandard: 'Native ETH',
    walletProviders: Object.freeze(['metamask', 'trustwallet']),
    transactionHashPattern: /^0x[a-fA-F0-9]{64}$/,
    receivingAddress: null,
    receivingAddressStatus: 'unconfigured',
    requiredConfirmations: null,
    enabled: false
  }),
  Object.freeze({
    networkCode: 'usdt-ethereum',
    asset: 'USDT',
    network: 'Ethereum',
    chainFamily: 'evm',
    chainId: 1,
    mainnet: true,
    decimals: 6,
    assetStandard: 'ERC-20',
    tokenContractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    tokenContractStatus: 'must_be_verified_before_enablement',
    walletProviders: Object.freeze(['metamask', 'trustwallet']),
    transactionHashPattern: /^0x[a-fA-F0-9]{64}$/,
    receivingAddress: null,
    receivingAddressStatus: 'unconfigured',
    requiredConfirmations: null,
    enabled: false
  }),
  Object.freeze({
    networkCode: 'sol-solana',
    asset: 'SOL',
    network: 'Solana',
    chainFamily: 'account',
    mainnet: true,
    decimals: 9,
    assetStandard: 'Native SOL',
    walletProviders: Object.freeze(['trustwallet']),
    transactionHashPattern: /^[1-9A-HJ-NP-Za-km-z]{64,88}$/,
    receivingAddress: null,
    receivingAddressStatus: 'unconfigured',
    requiredConfirmations: null,
    enabled: false
  })
]);

export function getCryptoDepositNetwork(networkCode) {
  return CRYPTO_DEPOSIT_NETWORKS.find(network => network.networkCode === networkCode) || null;
}
