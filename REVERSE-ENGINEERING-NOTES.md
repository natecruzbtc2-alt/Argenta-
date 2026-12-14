# Argenta public-site reverse-engineering notes

**Reviewed:** 14 December 2026  
**Primary source:** https://www.argenta.eu/investor-relations/about-argenta.html

## Scope interpretation

The supplied URL is an institutional / investor-relations profile page, not a retail customer online-banking interface. The implementation models the corporate information architecture and public company profile. It does not attempt to reproduce a logged-in account dashboard.

## What the source says

Argenta Bank- en Verzekeringsgroep provides retail financial services for families in Belgium and the Netherlands through Argenta Spaarbank (banking) and Argenta Assuranties (insurance). The page states that Argenta was founded in 1956, has over 1.7 million customers, and focuses on four pillars: savings, lending, insurance and investments.

Its mission is to help families and individuals live financially healthy lives in a simple, honest and close-at-hand way. The five stated values are:
1. Simple, 'no frills'
2. Clean & honest
3. Human and close-at-hand
4. Enterprising and independent
5. Future-oriented and secure

## Business model and geography

- Belgium: local self-employed tied agents and digital retail banking / insurance.
- Netherlands: digital and independent distribution, with a focus on savings and housing loans.
- Luxembourg: Argenta manages investment funds.
- Customer proposition: internet banking and a high degree of self-service; the source says payment services and securities custody are free; it also describes mortgage lending, savings and insurance solutions.
- Organisational strategy includes employee development, process excellence, efficient organisation and reliable digitisation.

## Group structure (simplified in the UI)

- Investar nv: mixed financial holding and core Belgian founding-family shareholder with a long-term investment view.
- Argen-Co cv: cooperative capital held by around 67,000 cooperative shareholders (employees and clients).
- Argenta Bank- en Verzekeringsgroep nv: group control functions and shared services.
- Insurance pool: Argenta Assuranties nv as the main Belgian entity.
- Bank pool: Argenta Spaarbank nv as the main entity, with the Dutch branch and Argenta Asset Management nv.

The front-end chart is explanatory only, not a precise legal ownership chart.

## History milestones

- 1956 — founded by Karel Van Rompuy as a personal-loan specialist.
- 1966 — Argenta Spaarbank nv established; savings accounts and independent-agent network.
- 1974 — Argenta Assuranties nv established; life and fire insurance.
- 1997 — starts selling mortgage loans in the Netherlands.
- 2010 — Argen-Co founded; public share issue in 2010 and 2011.
- 2016 — wholesale funding begins; first Tier 2, followed by RMBS, EMTN and covered-bond programmes.

## Governance and risk

The page describes integrated executive committees for the holding company, bank and insurer, with common CEO, CFO and CRO roles. It identifies the Board Risk Committee, Group Risk Committee, ALCO and VRC as key risk committees. The implementation summarises these responsibilities without inferring mandates beyond the source.

Executive committee names and roles reflect the page as reviewed and should not be treated as timeless.

## Design translation

- Editorial investor-relations information hierarchy.
- Sticky navigation and an “on this page” index.
- Clear explanatory content blocks rather than dashboard widgets.
- Simplified group diagram and interactive history timeline.
- Restrained green / warm-neutral / orange visual language and original abstract architectural artwork.
- Responsive navigation and content grids.

## Deliberate exclusions

No login, payments, transfers, card controls, customer data, product rates, financial ratios, regulatory claims or invented performance figures. The site is explicitly labelled an independent design study and not an official Argenta service.
