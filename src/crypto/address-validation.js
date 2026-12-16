export function isValidCryptoDestinationAddress(networkCode, address) {
  if (typeof address !== 'string' || !address.trim()) return false;
  const value = address.trim();
  if (networkCode === 'eth-ethereum' || networkCode === 'usdt-ethereum') {
    return /^0x[a-fA-F0-9]{40}$/.test(value);
  }
  if (networkCode === 'btc-bitcoin') {
    return /^bc1[ac-hj-np-z02-9]{11,71}$/.test(value);
  }
  if (networkCode === 'sol-solana') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
  }
  return false;
}
