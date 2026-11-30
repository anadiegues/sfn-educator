import type { PersonaData, PersonaId, PillarData, PillarId } from './types.js';

export const PILLARS: Record<PillarId, PillarData> = {
  multibanking: {
    id: 'multibanking',
    tabTitle: 'Multibanking Architecture',
    tabSubtitle: 'Retail, Wholesale, Private, Investment, S1–S5 Tiers',
    readingTime: '6 min read',
    badges: [
      { label: 'BACEN', type: 'regulator' },
      { label: 'CMN Res. 4.553', type: 'regulator' },
      { label: 'S1 – S5 Prudential', type: 'tier' },
    ],
    title: 'Multibanking Architecture & Prudential Segmentation',
    subtitle:
      'How Brazilian universal banks (Bancos Múltiplos) structure Retail, Wholesale, Private, and Investment portfolios under BACEN S1–S5 proportionality.',
    notes: [
      {
        heading: 'S1–S5 Prudential Proportionality (Res. 4.553)',
        body: 'BACEN segments institutions by systemic footprint relative to GDP. S1 banks (>10% GDP or international activity) face full Basel III capital buffers, LCR/NSFR intraday liquidity ratios, and strict operational resilience mandates.',
      },
      {
        heading: 'Four-Line Portfolio Topology',
        body: 'A Banco Múltiplo combines at least two portfolios (e.g., Commercial + Investment). Retail demands high-throughput core ledgers, Wholesale requires syndication/FX limits, Private demands wealth aggregation, and Investment relies on low-latency mark-to-market.',
      },
      {
        heading: 'Google Cloud Core Modernization Pattern',
        body: 'Decouple legacy mainframe cores using Apigee API Management and Pub/Sub event streams, anchoring transactional ledgers on Cloud Spanner (zero-RPO, external consistency) while offloading Basel DLO/SCR regulatory reporting to BigQuery.',
      },
    ],
    dichotomy:
      'Bancos Múltiplos operate on Fractional Reserve banking—creating credit from deposits subject to compulsory reserves (Compulsório) and Basel III RWA capital ratios. Fintech Payment Institutions (IPs) cannot lend and must hold 100% of client float escrowed in government bonds or at BACEN.',
    diagramTitle: 'S1 Core Banking & Regulatory Reporting Flow',
    diagramSubtitle:
      'Trace a retail/wholesale credit & deposit event from channel intake to BACEN SCR/DLO compliance.',
    nodes: [
      { id: 'n1', label: 'Channels', sub: 'Retail / Corp', x: 20, y: 75 },
      { id: 'n2', label: 'Apigee', sub: 'mTLS & Rate Limit', x: 165, y: 75 },
      { id: 'n3', label: 'Cloud Spanner', sub: 'Core Ledger', x: 310, y: 75 },
      { id: 'n4', label: 'BigQuery', sub: 'Basel III / RWA', x: 455, y: 75 },
      { id: 'n5', label: 'BACEN', sub: 'SCR / DLO', x: 600, y: 75 },
    ],
    steps: [
      {
        title: 'Omnichannel Origination',
        desc: 'Retail, Wholesale, or Private Banking client initiates a credit or deposit instruction via mobile/treasury portal.',
        metric: 'TLS 1.3',
      },
      {
        title: 'Apigee Policy Enforcement',
        desc: 'Apigee validates OAuth2/FAPI tokens, enforces customer consent scopes, and routes to the domain microservice.',
        metric: 'Latency: 12ms',
      },
      {
        title: 'Spanner ACID Ledger Commit',
        desc: 'Cloud Spanner commits the double-entry journal across multi-zone replicas with external consistency and zero RPO.',
        metric: 'RPO = 0',
      },
      {
        title: 'BigQuery Risk & Liquidity',
        desc: 'Change Data Capture (Datastream) streams ledger mutations to BigQuery for real-time LCR and RWA calculation.',
        metric: 'Streaming SLA',
      },
      {
        title: 'BACEN Regulatory Filing',
        desc: 'Automated CADOC / SCR 3040 and DLO prudential reports are signed with ICP-Brasil and transmitted to BACEN.',
        metric: 'S1 Compliant',
      },
    ],
    flashcards: [
      {
        tag: 'PRUDENTIAL TRIGGER',
        front:
          'When a fast-growing digital bank crosses 0.1% of Brazilian GDP in total exposure, what changes in its architecture mandate?',
        back: 'It graduates from S4/S5 into S3/S2 prudential scrutiny: full IRRBB (interest rate risk), stricter operational risk capital, and mandatory independent cloud exit testing under Res. 4.893.',
        gcp: 'GCP Play: Assured Workloads + GKE Multi-Cluster + Cloud Spanner',
      },
      {
        tag: 'CONSULTING GOTCHA',
        front:
          'Why can’t a pure Payment Institution (IP) simply launch overdrafts or revolving credit on top of its existing Conta de Pagamento?',
        back: 'IPs are legally barred from credit intermediation. Launching credit requires an SCD (Sociedade de Crédito Direto) or Financeira license—or partnering with a licensed Bank-as-a-Service (BaaS) issuer.',
        gcp: 'GCP Play: Apigee BaaS Monetization + Isolated Core Ledger',
      },
      {
        tag: 'DATA RESIDENCY',
        front: 'Does BACEN Res. 4.893 prohibit storing S1 bank customer data outside Brazil?',
        back: 'No—offshore processing is permitted if the institution notifies BACEN 60 days prior, maintains a country-level risk assessment, and guarantees unfettered BACEN audit access. southamerica-east1 (São Paulo) remains the standard default.',
        gcp: 'GCP Play: southamerica-east1 + VPC Service Controls + CMEK',
      },
    ],
    quiz: [
      {
        q: 'Which prudential segment faces the strictest Basel III LCR/NSFR liquidity and systemic capital surcharges in Brazil?',
        options: [
          'S1 (Systemically Important >10% GDP)',
          'S4 (Regional & Small Banks)',
          'S5 (Simplified Regime)',
        ],
        correct: 0,
        rationale:
          'S1 institutions hold >10% of GDP or significant international activity and are subject to full Basel III capital buffers, LCR, NSFR, and G-SIB/D-SIB surcharges.',
      },
      {
        q: 'What is the defining balance-sheet rule for a Fintech Payment Institution (IP) holding user balances?',
        options: [
          '10% fractional reserve',
          '100% escrowed in liquid government bonds/BACEN',
          'Backed by corporate equity only',
        ],
        correct: 1,
        rationale:
          'BACEN requires 100% of payment account balances (Conta de Pagamento) to be segregated and backed by BACEN deposits or federal government bonds.',
      },
      {
        q: 'Which Google Cloud database best replaces a mainframe core ledger requiring strict global serializability and zero RPO?',
        options: ['Cloud SQL', 'Cloud Spanner', 'Firestore'],
        correct: 1,
        rationale:
          'Cloud Spanner provides TrueTime-backed external consistency, horizontal scale, and 99.999% multi-region availability with zero RPO.',
      },
    ],
  },

  'capital-markets': {
    id: 'capital-markets',
    tabTitle: 'Capital Markets',
    tabSubtitle: 'B3, SELIC vs. Cetip, CVM, DVP',
    readingTime: '5 min read',
    badges: [
      { label: 'CVM', type: 'regulator' },
      { label: 'BACEN / SELIC', type: 'regulator' },
      { label: 'B3 Clearing', type: 'tier' },
    ],
    title: 'Capital Markets: B3, SELIC vs. Cetip & DVP Finality',
    subtitle:
      'Understanding Brazil’s centralized exchange, sovereign vs. private fixed-income depositories, and Delivery-versus-Payment (DVP) settlement.',
    notes: [
      {
        heading: 'SELIC vs. Cetip (B3)',
        body: 'SELIC (operated by BACEN) is the central depository for federal sovereign bonds (LFT, LTN, NTN-B). Cetip (now part of B3) registers and settles private fixed income (CDB, LCI, LCA, Debentures) and OTC derivatives.',
      },
      {
        heading: 'CVM Oversight & Suitability',
        body: 'CVM regulates public securities, investment funds (Res. CVM 175), broker-dealers, and market conduct—enforcing strict suitability, mark-to-market pricing, and fiduciary segregation.',
      },
      {
        heading: 'Delivery-versus-Payment (DVP) & STR',
        body: 'To eliminate principal settlement risk, securities title transfer at B3/SELIC occurs atomically against central-bank money settlement in BACEN’s STR (Sistema de Transferência de Reservas).',
      },
    ],
    dichotomy:
      'Traditional Investment Banks act as principal underwriters and market makers using their own balance sheet (VaR & Basel market risk capital). Digital Wealth Fintechs typically operate as Corretoras/DTVMs acting as pure agents—routing orders to B3 without taking proprietary balance-sheet risk.',
    diagramTitle: 'DVP Atomic Clearing: Broker -> B3 -> SELIC / Cetip',
    diagramSubtitle:
      'Trace a fixed-income or equity trade achieving Delivery-versus-Payment finality.',
    nodes: [
      { id: 'n1', label: 'Investor', sub: 'OMS / Wealth App', x: 20, y: 75 },
      { id: 'n2', label: 'Broker', sub: 'Pre-Trade Risk', x: 165, y: 75 },
      { id: 'n3', label: 'B3 Puma', sub: 'Matching Engine', x: 310, y: 75 },
      { id: 'n4', label: 'SELIC / Cetip', sub: 'Title Registry', x: 455, y: 75 },
      { id: 'n5', label: 'STR BACEN', sub: 'DVP Cash Leg', x: 600, y: 75 },
    ],
    steps: [
      {
        title: 'Order Capture & Suitability',
        desc: 'Investor submits buy/sell order; CVM suitability and available collateral margins are verified in real time.',
        metric: 'CVM Res. 175',
      },
      {
        title: 'Pre-Trade Risk Gate',
        desc: 'Broker OMS checks intraday credit limits on GKE low-latency nodes before FIX protocol dispatch.',
        metric: '< 2ms Gate',
      },
      {
        title: 'B3 Matching & CCP Novation',
        desc: 'B3 matches the trade and steps in as Central Counterparty (CCP) to guarantee settlement.',
        metric: 'FIX 4.4 / SBE',
      },
      {
        title: 'Asset Title Lock',
        desc: 'SELIC (sovereign) or Cetip (private credit) locks the security title pending cash confirmation.',
        metric: 'Asset Leg',
      },
      {
        title: 'Atomic DVP Finality',
        desc: 'STR settles central-bank reserves simultaneously with title transfer—zero Herstatt/principal risk.',
        metric: 'DVP Final',
      },
    ],
    flashcards: [
      {
        tag: 'MARKET INFRASTRUCTURE',
        front:
          'A client asks whether corporate Debentures and CDBs settle inside BACEN’s SELIC system. How do you correct them?',
        back: 'SELIC settles exclusively federal government securities. Private fixed-income instruments (CDB, LCI, LCA, Debentures, CRIs) are registered and settled in Cetip (operated by B3).',
        gcp: 'GCP Play: Pub/Sub + Dataflow for Dual-Feed Reconciliation',
      },
      {
        tag: 'REGULATORY TRIGGER',
        front:
          'What architectural requirement does CVM Resolution 175 impose on Investment Fund administrators?',
        back: 'It introduces distinct asset/liability classes within a single fund structure, requiring granular sub-ledger accounting, daily quota calculation, and auditable lineage in BigQuery.',
        gcp: 'GCP Play: BigQuery + Dataplex Data Lineage',
      },
      {
        tag: 'CONSULTING GOTCHA',
        front:
          'Why do Capital Markets clients resist moving OMS/Risk engines to standard multi-tenant cloud VMs?',
        back: 'Jitter and noisy-neighbor latency during B3 market open/close auctions. Pitch sole-tenant nodes, GKE with CPU pinning, and Cloud Interconnect directly to B3 colocation.',
        gcp: 'GCP Play: Dedicated Interconnect + Compute Engine C3',
      },
    ],
    quiz: [
      {
        q: 'Which system is the central depository for Brazilian Federal Government Bonds (LFT, LTN, NTN-B)?',
        options: ['Cetip', 'SELIC (BACEN)', 'DICT'],
        correct: 1,
        rationale:
          'SELIC is operated by BACEN specifically for sovereign federal public securities, whereas Cetip (B3) handles private fixed income.',
      },
      {
        q: 'What risk does Delivery-versus-Payment (DVP) eliminate during B3/STR settlement?',
        options: [
          'Interest rate risk',
          'Principal settlement risk (delivering asset without cash)',
          'Inflation risk',
        ],
        correct: 1,
        rationale:
          'DVP guarantees that title transfer occurs if and only if final central-bank cash settlement occurs simultaneously.',
      },
      {
        q: 'Which regulator oversees public securities, broker-dealers, and investment funds (Res. 175) in Brazil?',
        options: ['CVM', 'SUSEP', 'CADE'],
        correct: 0,
        rationale:
          'CVM (Comissão de Valores Mobiliários) is Brazil’s securities and capital markets regulator.',
      },
    ],
  },

  payments: {
    id: 'payments',
    tabTitle: 'Payments & Open Finance',
    tabSubtitle: 'SPB, RSFN, SPI/DICT, Pix vs. Zelle, Acquirers',
    readingTime: '5 min read',
    badges: [
      { label: 'BACEN / SPI', type: 'regulator' },
      { label: 'RSFN / SPB', type: 'regulator' },
      { label: 'Open Finance', type: 'tier' },
    ],
    title: 'Payments & Open Finance: SPB, RSFN, SPI/DICT & Pix',
    subtitle:
      'Tracing sub-second instant payments across Brazil’s National Financial System Network, comparing Pix vs. Zelle, and scaling acquirer topologies.',
    notes: [
      {
        heading: 'SPB, RSFN & SPI/DICT',
        body: 'The Brazilian Payments System (SPB) runs over RSFN—a private, encrypted MPLS network requiring ICP-Brasil mTLS certificates. Pix clears 24/7 on BACEN’s SPI (Instant Payment System) using DICT for key-to-account alias lookup.',
      },
      {
        heading: 'Pix vs. Zelle Architectural Contrast',
        body: 'Zelle is a bank-consortium overlay riding legacy ACH/debit rails with delayed interbank settlement. Pix is public-infrastructure RTGS at the central bank: every transaction settles irrevocably in <1.2 seconds in Conta PI.',
      },
      {
        heading: 'Open Finance & Acquirers',
        body: 'Brazil’s Open Finance mandates FAPI-compliant APIs (OAuth2 + mTLS) for data and payment initiation (ITP). Acquirers (Cielo, Rede, Stone) bridge card schemes with Pix QR codes, requiring massive horizontal burst capacity.',
      },
    ],
    dichotomy:
      'Direct SPI Participants (Tier-1 Banks) maintain a dedicated Conta PI at BACEN and manage intraday Selic repo buffers 24/7. Indirect Participants (smaller Fintechs) clear through a Direct Sponsor Bank—trading lower fixed infrastructure cost for per-transaction sponsor fees and counterparty dependency.',
    diagramTitle: 'Pix Clearing Packet: App -> DICT -> RSFN -> SPI -> Acquirer',
    diagramSubtitle:
      'Click "Step-by-Step Flow" to watch an ISO 20022 pacs.008 packet clear with sub-second finality.',
    nodes: [
      { id: 'n1', label: 'Payer App', sub: 'QR / Pix Key', x: 20, y: 75 },
      { id: 'n2', label: 'DICT', sub: 'Alias Lookup', x: 165, y: 75 },
      { id: 'n3', label: 'RSFN', sub: 'mTLS Gateway', x: 310, y: 75 },
      { id: 'n4', label: 'SPI BACEN', sub: 'Conta PI Ledger', x: 455, y: 75 },
      { id: 'n5', label: 'Acquirer', sub: 'Merchant Credit', x: 600, y: 75 },
    ],
    steps: [
      {
        title: 'Pix Initiation in Payer App',
        desc: 'User scans dynamic QR code; mobile app authenticates via biometrics and sends payment intent to Apigee.',
        metric: 't = 0ms',
      },
      {
        title: 'DICT Key Resolution',
        desc: 'PSP queries BACEN’s DICT directory (cached in Memorystore/Redis) to resolve CPF/CNPJ/EVP to ISPB & account.',
        metric: 'Latency: 45ms',
      },
      {
        title: 'RSFN mTLS Dispatch',
        desc: 'ISO 20022 pacs.008 XML message is signed with ICP-Brasil HSM keys (Cloud HSM) and sent over RSFN.',
        metric: 'ICP-Brasil HSM',
      },
      {
        title: 'SPI BACEN Ledger Finality',
        desc: 'BACEN SPI debits Payer PSP’s Conta PI and credits Payee PSP’s Conta PI atomically in central-bank money.',
        metric: 'SLA: < 1.2s',
      },
      {
        title: 'Acquirer Webhook & Settlement',
        desc: 'Acquirer receives pacs.002 confirmation and updates merchant POS/e-commerce order status instantaneously.',
        metric: 'Finality: 100%',
      },
    ],
    flashcards: [
      {
        tag: 'CRITICAL GOTCHA',
        front:
          'If a bank’s Cloud HSM or ICP-Brasil certificate expires or loses quorum during a Black Friday Pix spike, what happens?',
        back: 'Every RSFN/SPI message fails mTLS handshake—resulting in an immediate P0 Pix outage and BACEN SLA penalties. Multi-region Cloud HSM with automated cert rotation is mandatory.',
        gcp: 'GCP Play: Cloud HSM + GKE Autopilot + Apigee',
      },
      {
        tag: 'PIX VS. ZELLE',
        front: 'Why does Pix require 24/7 intraday liquidity management while Zelle does not?',
        back: 'Pix settles every single transaction immediately in central-bank money (Conta PI) 24/7/365. Banks must monitor Conta PI balances in real time and auto-trigger Selic repo infusions.',
        gcp: 'GCP Play: BigQuery + Pub/Sub Liquidity Telemetry',
      },
      {
        tag: 'OPEN FINANCE',
        front: 'What security profile does BACEN mandate for Open Finance Brasil APIs?',
        back: 'FAPI (Financial-grade API) 1.0 Advanced with mTLS, signed JWTs (JWS), and strict consent-lifecycle telemetry reported to the Open Finance Directory.',
        gcp: 'GCP Play: Apigee FAPI Accelerator + Cloud Armor',
      },
    ],
    quiz: [
      {
        q: 'Which network carries encrypted ISO 20022 pacs.008 messages between PSPs and BACEN’s SPI?',
        options: [
          'Public Internet',
          'RSFN (Rede do Sistema Financeiro Nacional)',
          'SWIFT FIN',
        ],
        correct: 1,
        rationale:
          'RSFN is the dedicated, private MPLS/encrypted network mandated by BACEN for SPB and SPI communications.',
      },
      {
        q: 'What is the primary architectural difference between Pix (Brazil) and Zelle (US)?',
        options: [
          'Pix settles in central-bank money in <1.2s; Zelle rides legacy ACH/debit rails',
          'Zelle uses ISO 20022; Pix uses CSV',
          'Pix only works on business days',
        ],
        correct: 0,
        rationale:
          'Pix is a central-bank RTGS instant payment rail (SPI) with 24/7 immediate finality, whereas Zelle is an overlay on commercial bank rails.',
      },
      {
        q: 'Which BACEN directory maps a Pix key (CPF, email, EVP) to the recipient’s bank ISPB and account?',
        options: ['STR', 'DICT', 'Cetip'],
        correct: 1,
        rationale:
          'DICT (Diretório de Identificadores de Contas Transacionais) stores and resolves Pix alias keys.',
      },
    ],
  },
};

export const PERSONAS: Record<PersonaId, PersonaData> = {
  treasury: {
    id: 'treasury',
    badge: 'S1 BANK',
    title: 'S1 Bank Treasury Director',
    shortDesc: 'Intraday Pix liquidity & Selic buffer.',
    regBadge: 'BACEN Res. 4.557 / LCR',
    question:
      '“With Pix operating 24/7, our Conta PI drains unpredictably on weekend payrolls and Black Friday spikes. How can Google Cloud help us predict intraday liquidity shortfalls and automate our Selic collateral buffer without over-hoarding idle cash?”',
    constraints: [
      'LCR / NSFR Compliance',
      '24/7 Conta PI Monitoring',
      'Real-Time Selic Repo Triggers',
      'Zero-RPO Ledger',
    ],
    sample:
      'To protect your S1 LCR and Conta PI 24/7, we deploy a real-time liquidity telemetry pipeline using Pub/Sub and Dataflow streaming SPI pacs.008/pacs.002 events directly into BigQuery ML. This forecasts weekend payroll and Black Friday Pix outflows at 5-minute intervals, automatically alerting Treasury or triggering pre-authorized Selic repo collateral infusions when Conta PI crosses your dynamic safety floor—all anchored on Cloud Spanner for zero-RPO reconciliation.',
    keywords: {
      fsi: [
        'conta pi',
        'selic',
        'lcr',
        'nsfr',
        'intraday',
        'liquidity',
        'repo',
        's1',
        'payroll',
        'buffer',
        'collateral',
      ],
      reg: [
        '4.557',
        'bacen',
        'spi',
        'pacs.008',
        'pacs.002',
        'audit',
        'compliance',
        'basel',
        'lcr',
        'reconciliation',
      ],
      gcp: ['bigquery', 'pub/sub', 'dataflow', 'spanner', 'cloud', 'ml', 'monitoring'],
    },
  },
  ciso: {
    id: 'ciso',
    badge: 'RES. 4.893',
    title: 'Tier-1 Bank CISO',
    shortDesc: 'BACEN Res. 4.893 cloud security & multi-vendor exit.',
    regBadge: 'BACEN Res. 4.893',
    question:
      '“BACEN Resolution 4.893 holds our board personally liable for cloud concentration risk and data governance. How do we prove cryptographic sovereignty, satisfy 60-day regulatory notifications, and demonstrate a credible multi-vendor exit strategy?”',
    constraints: [
      'BACEN Res. 4.893',
      'CMEK / Cloud HSM',
      'southamerica-east1',
      'Portable Exit Plan',
    ],
    sample:
      'Under BACEN Res. 4.893, we anchor your workloads in southamerica-east1 (São Paulo) using Assured Workloads and VPC Service Controls to prevent data exfiltration. All sensitive PII and ICP-Brasil keys remain under your exclusive control via Cloud KMS with External Key Manager (EKM) and Cloud HSM. For multi-vendor exit readiness, we standardize your core microservices on GKE (open-source Kubernetes) and Cloud Spanner with automated Terraform/GitOps IaC and BigQuery Parquet exports, giving BACEN auditors a tested, portable exit blueprint.',
    keywords: {
      fsi: ['concentration', 'exit', 'sovereignty', 's1', 'tier-1', 'icp-brasil', 'pii', 'audit'],
      reg: [
        '4.893',
        'bacen',
        'cmek',
        'ekm',
        'compliance',
        'notification',
        'board',
        'auditor',
        'exfiltration',
      ],
      gcp: [
        'assured workloads',
        'vpc service controls',
        'cloud hsm',
        'kms',
        'gke',
        'terraform',
        'southamerica-east1',
        'spanner',
      ],
    },
  },
  fintech: {
    id: 'fintech',
    badge: 'IP → SCD',
    title: 'Fintech CTO',
    shortDesc: 'Transitioning from Payment Institution to SCD/Banco Múltiplo.',
    regBadge: 'IP → SCD / Banco Múltiplo',
    question:
      '“We are scaling from a Payment Institution (IP) with 100% escrowed float into a licensed SCD and eventually a Banco Múltiplo. How do we re-architect our ledger to support fractional-reserve lending and BACEN SCR reporting without rewriting our mobile app?”',
    constraints: [
      '100% Escrow → Fractional',
      'SCD Credit License',
      'BACEN SCR 3040',
      'Zero App Downtime',
    ],
    sample:
      'Transitioning from an IP’s 100% escrowed Conta de Pagamento to an SCD/Banco Múltiplo introduces credit origination, Basel RWA capital tracking, and mandatory BACEN SCR 3040 reporting. We place Apigee in front of your existing mobile APIs as a stable facade while introducing a new Cloud Spanner double-entry core ledger capable of separating escrowed payment float from fractional-reserve credit accounts. Datastream replicates ledger events into BigQuery to automate daily SCR and DLO regulatory filings with zero downtime for your app.',
    keywords: {
      fsi: [
        'escrow',
        'fractional',
        'scd',
        'banco múltiplo',
        'credit',
        'ledger',
        'double-entry',
        'rwa',
        'float',
      ],
      reg: ['scr', '3040', 'dlo', 'bacen', 'basel', 'compliance', 'ip'],
      gcp: ['apigee', 'spanner', 'datastream', 'bigquery', 'gke', 'pub/sub'],
    },
  },
  payments: {
    id: 'payments',
    badge: 'SPI / P0',
    title: 'Head of Payments',
    shortDesc: 'Sub-second Pix spike resilience & P0 failure recovery.',
    regBadge: 'SPI / P0 Resilience',
    question:
      '“During peak Pix hours we hit 15,000 TPS, and any P0 outage triggers immediate BACEN fines and reputational damage. How do you guarantee sub-1.2s end-to-end latency and automated P0 recovery across RSFN and DICT?”',
    constraints: ['15,000+ TPS Burst', '< 1.2s SPI SLA', 'RSFN mTLS / HSM', 'P0 Auto-Recovery'],
    sample:
      'To sustain 15,000+ TPS under BACEN’s sub-1.2s SPI SLA, we run your Pix payment engine on GKE Autopilot with horizontal pod autoscaling in southamerica-east1 across 3 availability zones. DICT alias lookups are cached in Memorystore for Redis to shave 40ms off every transaction, while Cloud Spanner handles idempotent payment state with zero RPO. For RSFN mTLS resilience, Cloud HSM provides active-active ICP-Brasil signing, and Cloud Load Balancing with automated circuit breakers fails over P0 regional degradations in seconds.',
    keywords: {
      fsi: ['tps', 'dict', 'rsfn', 'pix', 'idempotent', 'outage', 'p0', 'icp-brasil', 'latency'],
      reg: ['spi', 'bacen', '1.2s', 'sla', 'mtls', 'fines', 'pacs.008'],
      gcp: [
        'gke',
        'memorystore',
        'redis',
        'spanner',
        'cloud hsm',
        'load balancing',
        'southamerica-east1',
      ],
    },
  },
};

export const PILLAR_ORDER: PillarId[] = ['multibanking', 'capital-markets', 'payments'];
export const PERSONA_ORDER: PersonaId[] = ['treasury', 'ciso', 'fintech', 'payments'];
