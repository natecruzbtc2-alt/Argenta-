# InteNegra wallet connection contract

Only MetaMask and Trust Wallet are approved. This document replaces the earlier generic custodial-provider adapter design.

## Supported wallet applications

- MetaMask — EIP-1193 provider via browser extension or MetaMask mobile/in-app browser.
- Trust Wallet — EIP-1193 provider via Trust Wallet browser extension or Trust Wallet in-app dApp browser.

No other wallet connector, custody provider, exchange, fiat ramp or hosted wallet is authorised.

## Responsibilities

- Wallet apps create/import wallets, hold private keys, present transaction approval and sign transactions.
- InteNegra requests public account access, reads chain/account information, prepares transaction requests and displays independently verified chain status.
- InteNegra never asks for or stores recovery phrases, private keys, wallet passwords or signing credentials.
- Customers must approve every signature and transaction inside their chosen wallet.

## Connection behaviour

- Identify MetaMask by its EIP-1193 `isMetaMask` provider flag.
- Identify Trust Wallet using `window.trustwallet.ethereum` or its documented EIP-1193 provider flag.
- Do not silently connect a different injected wallet.
- Handle account changes, chain changes, rejected permissions and disconnects.
- Do not add external QR pairing, WalletConnect relays, wallet aggregators or any third-party wallet connection service.

## Buy / sell / swap

These functions remain inside MetaMask or Trust Wallet. InteNegra does not route orders, quote exchange rates, receive fiat, execute swaps or claim to provide exchange services. Links into wallet-native functionality must be clearly labelled as opening the wallet application.

## Transaction safety

- Chain and token allowlists must be reviewed and owner-approved.
- Display asset, network, destination, amount and fee before requesting wallet confirmation.
- Use atomic integer amounts; never use floating-point arithmetic for token quantities.
- Verify transaction receipt/status from the relevant blockchain after broadcast.
- A wallet prompt or returned transaction hash is not proof of final settlement.
- Persist only public wallet addresses and transaction metadata where necessary and with customer consent.
