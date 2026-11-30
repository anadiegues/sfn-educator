import { PERSONAS } from '../../shared/sfnData.js';
import type { DebriefItem, PersonaId } from '../../shared/types.js';
import type { AgentTracer } from './telemetry.js';
import {
  calculateLiquidityBuffer,
  evaluatePitchRubric,
  retrieveSfnRegulation,
} from './tools.js';

export interface RegulatorySpecialistReport {
  agentName: 'RegulatoryComplianceAgent';
  regulationsCited: string[];
  recommendedGcpControls: string[];
  regulatoryNotes: string;
}

export interface ArchitectSpecialistReport {
  agentName: 'GcpArchitectAgent';
  fsiScore: number;
  regScore: number;
  gcpScore: number;
  overallScore: number;
  liquidityBufferBrl?: number;
  debrief: DebriefItem[];
}

/**
 * Specialist Sub-Agent 1: Regulatory & SFN Domain Auditor
 * Uses `retrieve_sfn_regulation` to ground the Supervisor in authoritative
 * BACEN, CMN, and CVM rules.
 */
export async function runRegulatoryComplianceAgent(params: {
  personaId: PersonaId;
  sanitizedDefense: string;
  tracer: AgentTracer;
}): Promise<RegulatorySpecialistReport> {
  const persona = PERSONAS[params.personaId];

  return params.tracer.span(
    'agent.regulatory_compliance',
    'agent',
    `Delegating regulatory grounding for ${persona.regBadge} to RegulatoryComplianceAgent`,
    async () => {
      const regData = await params.tracer.span(
        'retrieve_sfn_regulation',
        'tool',
        `Querying SFN regulation store for ${persona.regBadge}`,
        () => retrieveSfnRegulation({ topic: `${persona.regBadge} ${persona.title}` }),
        { personaId: params.personaId },
      );

      const regulationsCited = regData.regulations.map((r) => `${r.code}: ${r.title}`);
      const recommendedGcpControls = regData.regulations.flatMap((r) => r.gcpControls);
      const regulatoryNotes = regData.regulations.map((r) => `${r.code} — ${r.summary}`).join(' ');

      return {
        agentName: 'RegulatoryComplianceAgent' as const,
        regulationsCited,
        recommendedGcpControls: Array.from(new Set(recommendedGcpControls)),
        regulatoryNotes,
      };
    },
    { personaId: params.personaId },
  );
}

/**
 * Specialist Sub-Agent 2: GCP FSI Solutions Architect
 * Runs the deterministic pitch rubric and (for Treasury/Payments personas)
 * calculates the intraday Pix Conta PI / Selic liquidity buffer.
 */
export async function runGcpArchitectAgent(params: {
  personaId: PersonaId;
  sanitizedDefense: string;
  tracer: AgentTracer;
}): Promise<ArchitectSpecialistReport> {
  return params.tracer.span(
    'agent.gcp_architect',
    'agent',
    `Delegating GCP architecture & quantitative analysis for ${params.personaId} to GcpArchitectAgent`,
    async () => {
      let liquidityBufferBrl: number | undefined;

      if (params.personaId === 'treasury' || params.personaId === 'payments') {
        const buffer = await params.tracer.span(
          'calculate_liquidity_buffer',
          'tool',
          `Computing peak intraday Pix Conta PI / Selic buffer for ${params.personaId}`,
          () =>
            calculateLiquidityBuffer({
              peakTps: params.personaId === 'payments' ? 15000 : 8000,
              avgTicketBrl: 250,
              stressWindowMinutes: 15,
              stressMultiplier: 1.35,
            }),
          { personaId: params.personaId },
        );
        liquidityBufferBrl = buffer.recommendedSelicBufferBrl;
      }

      const rubric = await params.tracer.span(
        'evaluate_pitch_rubric',
        'tool',
        `Evaluating FSI, Regulatory, and GCP signals via deterministic rubric`,
        () =>
          evaluatePitchRubric({
            personaId: params.personaId,
            defenseText: params.sanitizedDefense,
          }),
        { personaId: params.personaId },
      );

      return {
        agentName: 'GcpArchitectAgent' as const,
        fsiScore: rubric.fsiScore,
        regScore: rubric.regScore,
        gcpScore: rubric.gcpScore,
        overallScore: rubric.overallScore,
        liquidityBufferBrl,
        debrief: rubric.debrief,
      };
    },
    { personaId: params.personaId },
  );
}
