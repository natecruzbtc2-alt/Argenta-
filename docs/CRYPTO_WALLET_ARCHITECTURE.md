# InteNegra self-custody wallet architecture

## Non-negotiable decision

The only approved wallet applications are MetaMask and Trust Wallet. InteNegra does not operate a hosted wallet, hold private keys, custody crypto, or provide an exchange/on-off-ramp.

## Trust boundaries

- Wallet app: creates/imports wallet, stores keys, displays signing prompts, signs and broadcasts transactions.
- InteNegra frontend: connects to the approved wallet provider, reads public addresses and balances, constructs transaction requests, displays chain status.
- Blockchain RPC: returns public chain data and transaction receipts.
- InteNegra backend: may store a customer's public wallet address and transaction metadata only where needed and with consent. It must never receive seed phrases, private keys or wallet passwords.

## First supported connection scope

The first connection layer uses only the EIP-1193 providers exposed directly by MetaMask and Trust Wallet. It supports their browser extensions and in-app browsers. Do not add WalletConnect, a third-party relay, QR aggregator, another wallet connector or any additional wallet application. If a direct mobile connection path is not available, instruct the customer to open InteNegra inside the approved wallet's own browser.

## Transaction safety

- Chain and token allowlists must be reviewed before enabling send/receive.
- Display chain name, asset contract, destination, amount and fee before requesting wallet confirmation.
- Use integer/base-unit arithmetic. Never use floating-point arithmetic for token amounts.
- Check destination format and chain compatibility.
- The wallet remains the final authority for transaction signing.
- Track the transaction hash and verify receipt/status from the relevant chain.
- Do not claim finality based only on a successful wallet prompt.
- Do not fabricate prices, balances, confirmations or transaction history.
- Disconnecting a wallet clears local connection state; it does not delete or alter the wallet.

## Buy / sell scope

Buy, sell and swap are wallet-native features controlled by MetaMask or Trust Wallet. InteNegra may deep-link customers to the wallet application but must not represent the wallet's third-party services as InteNegra-operated execution.

## Production gate

Before mainnet use, define and review supported chains, token contract allowlists, RPC availability, fee estimation, transaction simulation, address validation, phishing protections, analytics/privacy, error handling and legal/regulatory disclosures. Mainnet send capability must remain disabled until the owner approves the chain and asset allowlist and all safety tests pass.
