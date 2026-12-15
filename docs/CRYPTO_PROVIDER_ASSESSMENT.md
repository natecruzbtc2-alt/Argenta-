# InteNegra crypto infrastructure provider assessment

Status: preliminary research only. No provider has been selected, contracted, approved or integrated.
Review date: 15 December 2026.

## Product capabilities required

InteNegra's crypto product requires more than a price feed or a static wallet screen. The selected operating model must support the required combination of:

- Customer wallet provisioning and custody model.
- Supported asset and blockchain/network allowlists.
- Customer deposits with unique address or deposit-reference assignment.
- Withdrawal orchestration, destination validation, policy controls and screening.
- Buy/sell or fiat/crypto conversion with executable quotes, fees and order lifecycle.
- Provider-signed webhooks, idempotency keys, event replay and reconciliation.
- Transaction history and customer support evidence.
- Business onboarding, KYC/AML, sanctions and Travel Rule responsibilities.
- UK and/or EEA coverage for the exact InteNegra legal entity and target customers.
- Contractual SLAs, incident response, safeguarding/custody disclosures, insurance and insolvency treatment.

A custody/wallet provider and an exchange/on-off-ramp provider may be separate counterparties. A technology licence or API account does not itself authorise InteNegra to offer regulated services.

## Preliminary provider landscape

| Provider | Apparent role from public materials | Relevant evidence | Key diligence before selection |
|---|---|---|---|
| Zero Hash | B2B2C crypto-as-a-service infrastructure; custody/liquidity and trading services depending on entity/product | Describes itself as a back-office B2B2C crypto infrastructure provider. Its current jurisdiction page says UK activity may be supported where compliant with the Financial Promotions framework, and its European affiliate has MiCA and EMI permissions. | Obtain written confirmation of InteNegra's legal-entity eligibility, UK and target EEA countries, product scope, custody, asset/network coverage, account model, fees and API access. |
| Bridge | Crypto infrastructure with custody, exchange and transfer capabilities through its EEA entity | Bridge Building S.A. states that it holds a Luxembourg CASP authorisation covering custody, exchange for funds, exchange crypto-to-crypto and transfers. | Confirm commercial onboarding, target country passporting, UK permissions separately, customer sub-account model, fiat rails, supported assets, pricing and API/webhook documentation. |
| Banxa | Fiat-to-crypto / crypto-to-fiat ramps and crypto exchange/transfer services | EU Internet Ventures B.V. is listed by the French AMF as MiCA-authorised for exchange for funds, exchange crypto-to-crypto and transfer services. | Confirm custody model (the cited service list does not itself establish custody), UK entity/permissions, target country coverage, deposit/withdrawal flows, asset/network coverage and fees. |
| BVNK | Stablecoin and fiat payment infrastructure, wallets, on/off-ramp and business payment flows | BVNK describes fiat and crypto wallets, on/off-ramp and stablecoin infrastructure; its Malta entity states it is authorised as a MiCA CASP and EMI. | Confirm whether the consumer product needs broader non-stablecoin spot trading, customer custody model, retail onboarding, target-country coverage, settlement, fee model and API contract. |
| Fireblocks | Institutional wallet/custody technology, key management, policy controls and connectivity to external exchanges/fiat providers | Fireblocks documents API-based wallet/trading infrastructure and connections to separate exchange and fiat providers. | Treat as infrastructure rather than assuming it supplies the entire retail brokerage/ramp service. Identify and contract each required liquidity, ramp and compliance partner. |

## Regulatory and jurisdiction gate

- The UK FCA states that firms providing in-scope cryptoasset services by way of business must register before beginning those activities. Its published page says the new UK cryptoasset regime starts on 25 October 2027; the existing MLR registration requirements still matter before then.
- The UK financial-promotion regime applies to crypto promotions. A provider's UK support statement does not automatically authorise InteNegra's own promotions or customer activity.
- For EEA customers, verify the exact CASP entity, authorised services and passporting status for each country and each product. A provider's MiCA authorisation does not automatically authorise InteNegra itself to perform regulated activities.
- Obtain specialist legal/compliance review of the proposed InteNegra business model, customer journey, custody structure, marketing and outsourcing before any live service is enabled.

## Primary references

- [FCA — Cryptoassets: who needs to register](https://www.fca.org.uk/firms/cryptoassets/who-needs-register)
- [Zero Hash — permitted and restricted jurisdictions](https://docs.zerohash.com/docs/permitted-and-restricted-jurisdictions)
- [Zero Hash — what is Zero Hash?](https://zerohash.zendesk.com/hc/en-us/articles/360021350753-What-is-zerohash)
- [Bridge — non-US licences](https://bridge.xyz/legal/licenses/non-us-licenses)
- [AMF — EU Internet Ventures B.V. MiCA listing](https://www.amf-france.org/en/warnings/white-lists/casp/eu-internet-ventures-bv)
- [BVNK — EU commercial policy](https://www.bvnk.com/eu/commercial-policy)
- [BVNK — on-ramp documentation](https://docs.bvnk.com/bvnk/use-cases/on-off-ramp/on-ramp-overview/)
- [Fireblocks — connect to exchanges and fiat providers](https://fireblocks.readme.io/docs/connect-to-exchanges-and-fiat-providers)
- [Fireblocks — trading API overview](https://fireblocks.readme.io/docs/trading-api-overview)

## Decision

No provider is selected. Before implementing a live adapter, InteNegra must confirm the contracting legal entity, intended customer jurisdictions, custody model, provider account and commercial/API access. Until then, the application may implement provider-neutral domain contracts and clearly labelled integration-pending screens only.
