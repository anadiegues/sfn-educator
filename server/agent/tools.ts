import { Type, type FunctionDeclaration } from '@google/genai';
import { z } from 'zod';
import { PERSONAS } from '../../shared/sfnData.js';
import type { DebriefItem, PersonaId } from '../../shared/types.js';

/**
 * Authoritative SFN regulatory knowledge entries returned by the
 * `retrieve_sfn_regulation` agent tool.
 */
interface RegulationRecord {
  code: string;
  regulator: 'BACEN' | 'CMN' | 'CVM';
  title: string;
  summary: string;
  gcpControls: string[];
  tags: string[];
}

const SFN_REGULATIONS: RegulationRecord[] = [
  {
    code: 'CMN Res. 4.553',
    regulator: 'CMN',
    title: 'Prudential Segmentation (S1–S5)',
    summary:
      'Segments Brazilian financial institutions from S1 (>10% GDP or international footprint) to S5 (simplified) to apply proportional Basel III capital, LCR/NSFR, and risk governance requirements.',
    gcpControls: ['Cloud Spanner (zero-RPO core ledger)', 'BigQuery (DLO/SCR regulatory reporting)'],
    tags: ['s1', 's5', 'basel', 'multibanking', 'prudential', 'lcr', 'nsfr'],
  },
  {
    code: 'CMN Res. 4.557',
    regulator: 'CMN',
    title: 'Integrated Risk & Intraday Liquidity Management',
    summary:
      'Requires S1–S3 institutions to maintain continuous integrated risk governance, intraday liquidity monitoring (Conta PI / Selic collateral buffers), and stress testing.',
    gcpControls: ['Pub/Sub + Dataflow (real-time SPI telemetry)', 'BigQuery ML (liquidity forecasting)'],
    tags: ['treasury', 'liquidity', 'conta pi', 'selic', 'lcr', '4.557', 'repo'],
  },
  {
    code: 'CMN Res. 4.893',
    regulator: 'CMN',
    title: 'Cybersecurity Policy & Cloud Computing Governance',
    summary:
      'Mandates board-level accountability for cloud concentration risk, 60-day prior BACEN notification for offshore processing, cryptographic key control, audit access, and a documented multi-vendor exit strategy.',
    gcpControls: [
      'Assured Workloads (southamerica-east1)',
      'VPC Service Controls',
      'Cloud KMS / EKM & Cloud HSM',
      'GKE + Terraform portable exit blueprint',
    ],
    tags: ['ciso', 'cloud', '4.893', 'security', 'exit', 'cmek', 'ekm', 'hsm', 'sovereignty'],
  },
  {
    code: 'BACEN SPI / RSFN / DICT',
    regulator: 'BACEN',
    title: 'Pix Instant Payment Infrastructure & SLA',
    summary:
      'Pix settles 24/7 in central-bank money (Conta PI) over the private RSFN MPLS network using ISO 20022 pacs.008/pacs.002 messages signed with ICP-Brasil certificates, with strict sub-1.2s end-to-end SLA.',
    gcpControls: [
      'GKE Autopilot (multi-zone HPA)',
      'Memorystore for Redis (DICT caching)',
      'Cloud HSM (active-active ICP-Brasil signing)',
      'Cloud Spanner (idempotent payment state)',
    ],
    tags: ['pix', 'spi', 'rsfn', 'dict', 'payments', 'pacs.008', 'mtls', 'sla', 'p0'],
  },
  {
    code: 'BACEN IP / SCD / SCR 3040',
    regulator: 'BACEN',
    title: 'Payment Institution Escrow vs. SCD Credit Licensing',
    summary:
      'Payment Institutions (IPs) must keep 100% of client float escrowed in federal bonds or BACEN and cannot lend. Graduating to an SCD or Banco Múltiplo enables fractional-reserve credit and mandates BACEN SCR 3040 reporting.',
    gcpControls: [
      'Apigee API facade (zero mobile app rewrite)',
      'Cloud Spanner double-entry ledger',
      'Datastream + BigQuery (automated SCR 3040 / DLO)',
    ],
    tags: ['fintech', 'ip', 'scd', 'banco múltiplo', 'escrow', 'fractional', 'scr', '3040'],
  },
  {
    code: 'CVM Res. 175',
    regulator: 'CVM',
    title: 'Investment Fund Modernization & Asset Segregation',
    summary:
      'Introduces distinct share classes with segregated assets/liabilities inside a single Brazilian investment fund, requiring granular sub-ledger accounting and auditable data lineage.',
    gcpControls: ['BigQuery + Dataplex Data Lineage', 'Cloud Interconnect to B3'],
    tags: ['cvm', '175', 'capital markets', 'b3', 'selic', 'cetip', 'dvp'],
  },
];

// ---------------------------------------------------------------------------
// Zod Input Schemas for Tool Execution Validation
// ---------------------------------------------------------------------------

export const RetrieveRegulationInputSchema = z.object({
  topic: z.string().min(1).max(200),
  regulator: z.enum(['BACEN', 'CMN', 'CVM']).optional(),
});

export const CalculateLiquidityBufferInputSchema = z.object({
  peakTps: z.number().positive().max(1_000_000),
  avgTicketBrl: z.number().positive().max(1_000_000),
  stressWindowMinutes: z.number().positive().max(1440).default(15),
  stressMultiplier: z.number().min(1).max(5).default(1.35),
});

export const EvaluatePitchRubricInputSchema = z.object({
  personaId: z.enum(['treasury', 'ciso', 'fintech', 'payments']),
  defenseText: z.string().min(1).max(8000),
});

// ---------------------------------------------------------------------------
// Tool Implementations
// ---------------------------------------------------------------------------

/**
 * Tool 1: Retrieves authoritative Brazilian SFN regulations and matching
 * Google Cloud architectural controls for a given topic or regulator.
 */
export function retrieveSfnRegulation(rawArgs: unknown) {
  const { topic, regulator } = RetrieveRegulationInputSchema.parse(rawArgs);
  const terms = topic.toLowerCase().split(/\s+/).filter(Boolean);

  const matches = SFN_REGULATIONS.filter((reg) => {
    if (regulator && reg.regulator !== regulator) return false;
    const haystack = `${reg.code} ${reg.title} ${reg.summary} ${reg.tags.join(' ')}`.toLowerCase();
    return terms.some((t) => haystack.includes(t));
  });

  return {
    query: topic,
    regulatorFilter: regulator ?? 'ALL',
    matchCount: matches.length,
    regulations: (matches.length > 0 ? matches : SFN_REGULATIONS.slice(0, 2)).map((r) => ({
      code: r.code,
      regulator: r.regulator,
      title: r.title,
      summary: r.summary,
      gcpControls: r.gcpControls,
    })),
  };
}

/**
 * Tool 2: Calculates an estimated intraday Pix Conta PI / Selic collateral
 * liquidity buffer for a given TPS burst and average ticket size in BRL.
 */
export function calculateLiquidityBuffer(rawArgs: unknown) {
  const { peakTps, avgTicketBrl, stressWindowMinutes, stressMultiplier } =
    CalculateLiquidityBufferInputSchema.parse(rawArgs);

  const windowSeconds = stressWindowMinutes * 60;
  const grossOutflowBrl = peakTps * avgTicketBrl * windowSeconds;
  const recommendedSelicBufferBrl = Math.round(grossOutflowBrl * stressMultiplier);

  return {
    peakTps,
    avgTicketBrl,
    stressWindowMinutes,
    stressMultiplier,
    grossOutflowBrl: Math.round(grossOutflowBrl),
    recommendedSelicBufferBrl,
    guidance:
      'Maintain dynamic Conta PI safety floor via Pub/Sub + Dataflow + BigQuery ML telemetry with pre-authorized Selic repo triggers.',
  };
}

/**
 * Tool 3: Deterministic rubric scoring tool evaluating FSI Domain Accuracy,
 * Regulatory Compliance, and GCP Architecture Mapping for a persona.
 */
export function evaluatePitchRubric(rawArgs: unknown): {
  fsiScore: number;
  regScore: number;
  gcpScore: number;
  overallScore: number;
  matchedSignals: { fsi: string[]; reg: string[]; gcp: string[] };
  debrief: DebriefItem[];
} {
  const { personaId, defenseText } = EvaluatePitchRubricInputSchema.parse(rawArgs);
  const persona = PERSONAS[personaId as PersonaId];
  const normalized = defenseText.trim().toLowerCase();

  const scoreCategory = (keywords: string[]) => {
    const matched = keywords.filter((kw) => normalized.includes(kw));
    if (!normalized) return { score: 18, matched };
    const ratio = matched.length / Math.min(keywords.length, 5);
    const score = Math.min(98, Math.max(32, Math.round(30 + ratio * 68)));
    return { score, matched };
  };

  const fsi = scoreCategory(persona.keywords.fsi);
  const reg = scoreCategory(persona.keywords.reg);
  const gcp = scoreCategory(persona.keywords.gcp);
  const overallScore = Math.round((fsi.score + reg.score + gcp.score) / 3);

  const debrief: DebriefItem[] = [
    fsi.score >= 75
      ? {
          category: 'fsi',
          tone: 'positive',
          heading: 'Strong FSI Mechanics',
          detail: `Accurately addressed ${persona.constraints[0]} and core banking operational realities.`,
        }
      : {
          category: 'fsi',
          tone: 'warning',
          heading: 'Deepen FSI Context',
          detail: `Explicitly address ${persona.constraints[0]} and ${persona.constraints[1]} to establish executive credibility.`,
        },
    reg.score >= 75
      ? {
          category: 'reg',
          tone: 'positive',
          heading: 'Regulatory Precision',
          detail: `Properly anchored the pitch in ${persona.regBadge} compliance boundaries.`,
        }
      : {
          category: 'reg',
          tone: 'warning',
          heading: 'Missed Regulatory Nuance',
          detail: `Cite ${persona.regBadge} directly and explain how auditability is enforced.`,
        },
    gcp.score >= 75
      ? {
          category: 'gcp',
          tone: 'positive',
          heading: 'GCP Architecture Fit',
          detail:
            'Clear mapping to Cloud Spanner, GKE, BigQuery, and Google Cloud security controls.',
        }
      : {
          category: 'gcp',
          tone: 'neutral',
          heading: 'Stronger GCP Mapping',
          detail:
            'Name specific products (e.g., Cloud Spanner for zero-RPO, Assured Workloads, Cloud HSM, or BigQuery) rather than generic cloud terms.',
        },
  ];

  return {
    fsiScore: fsi.score,
    regScore: reg.score,
    gcpScore: gcp.score,
    overallScore,
    matchedSignals: {
      fsi: fsi.matched,
      reg: reg.matched,
      gcp: gcp.matched,
    },
    debrief,
  };
}

// ---------------------------------------------------------------------------
// @google/genai Function Declarations (Explicit Tool Schemas for Gemini)
// ---------------------------------------------------------------------------

export const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'retrieve_sfn_regulation',
    description:
      'Retrieve authoritative Brazilian SFN regulations (BACEN, CMN, CVM) and mapped Google Cloud architectural controls for a topic.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: {
          type: Type.STRING,
          description: 'Regulatory or banking topic (e.g., "4.893 cloud exit", "SPI Pix SLA", "SCD SCR 3040", "Conta PI LCR").',
        },
        regulator: {
          type: Type.STRING,
          enum: ['BACEN', 'CMN', 'CVM'],
          description: 'Optional Brazilian regulator filter.',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'calculate_liquidity_buffer',
    description:
      'Calculate the recommended intraday Pix Conta PI / Selic collateral buffer in BRL for a peak TPS burst.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        peakTps: {
          type: Type.NUMBER,
          description: 'Peak Pix transactions per second (e.g., 15000).',
        },
        avgTicketBrl: {
          type: Type.NUMBER,
          description: 'Average Pix transaction value in BRL (e.g., 250).',
        },
        stressWindowMinutes: {
          type: Type.NUMBER,
          description: 'Duration of the peak liquidity window in minutes (default 15).',
        },
        stressMultiplier: {
          type: Type.NUMBER,
          description: 'Prudential safety buffer multiplier between 1.0 and 5.0 (default 1.35).',
        },
      },
      required: ['peakTps', 'avgTicketBrl'],
    },
  },
  {
    name: 'evaluate_pitch_rubric',
    description:
      'Run the deterministic SFN domain, regulatory, and Google Cloud rubric baseline against a consultant defense pitch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        personaId: {
          type: Type.STRING,
          enum: ['treasury', 'ciso', 'fintech', 'payments'],
          description: 'Target executive persona identifier.',
        },
        defenseText: {
          type: Type.STRING,
          description: 'Sanitized consultant defense response.',
        },
      },
      required: ['personaId', 'defenseText'],
    },
  },
];

/**
 * Dispatches a named tool call from the agent orchestrator to its typed implementation.
 */
export function dispatchAgentTool(name: string, args: Record<string, unknown>): Record<string, unknown> {
  switch (name) {
    case 'retrieve_sfn_regulation':
      return retrieveSfnRegulation(args);
    case 'calculate_liquidity_buffer':
      return calculateLiquidityBuffer(args);
    case 'evaluate_pitch_rubric':
      return evaluatePitchRubric(args);
    default:
      throw new Error(`Unknown agent tool: ${name}`);
  }
}
