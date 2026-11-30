import crypto from 'node:crypto';
import type { PendingHitlAction, PersonaId } from '../../shared/types.js';
import { log, logActionIntent } from '../lib/logger.js';

/**
 * Explicit Human-in-the-Loop (HITL) Confirmation Hook Manager.
 *
 * High-stakes agent actions (e.g., logging an official compliance finding,
 * triggering a Selic repo liquidity simulation, or exporting an executive
 * briefing) are NEVER executed autonomously. Instead, the orchestrator creates
 * a `PendingHitlAction` requiring explicit human approval via
 * `POST /api/actions/:confirmationId/confirm`.
 */
export class HitlConfirmationManager {
  private readonly actions = new Map<string, PendingHitlAction>();

  proposeAction(params: {
    sessionId: string;
    personaId: PersonaId;
    overallScore: number;
    recommendedControls: string[];
  }): PendingHitlAction {
    const confirmationId = crypto.randomUUID();
    const now = new Date().toISOString();

    let actionType: PendingHitlAction['actionType'];
    let title: string;
    let description: string;
    let riskLevel: PendingHitlAction['riskLevel'];

    if (params.personaId === 'treasury' || params.personaId === 'payments') {
      actionType = 'trigger_selic_repo_simulation';
      title = 'Authorize Intraday Selic Repo / Conta PI Stress Simulation';
      description = `Agent proposes running a treasury liquidity buffer stress test based on your ${params.overallScore}% defense. Requires human approval before dispatch.`;
      riskLevel = 'high';
    } else if (params.personaId === 'ciso') {
      actionType = 'log_compliance_finding';
      title = 'Log BACEN Res. 4.893 Board Audit Artifact';
      description = `Agent proposes recording a formal Res. 4.893 cloud exit & CMEK/HSM compliance summary (${params.overallScore}% readiness) to the audit trail.`;
      riskLevel = 'high';
    } else {
      actionType = 'export_executive_briefing';
      title = 'Export Executive SFN Architecture Briefing';
      description = `Agent proposes generating a client-ready IP-to-SCD modernization summary (${params.overallScore}% score). Confirm to approve export.`;
      riskLevel = 'medium';
    }

    const pending: PendingHitlAction = {
      confirmationId,
      sessionId: params.sessionId,
      actionType,
      title,
      description,
      riskLevel,
      requiresHumanApproval: true,
      status: 'pending',
      payload: {
        personaId: params.personaId,
        overallScore: params.overallScore,
        recommendedControls: params.recommendedControls,
      },
      createdAt: now,
    };

    this.actions.set(confirmationId, pending);

    logActionIntent('hitl.propose_action', `Awaiting human confirmation for ${actionType}`, {
      component: 'hitl',
      sessionId: params.sessionId,
      confirmationId,
      actionType,
      riskLevel,
    });

    return pending;
  }

  confirmAction(
    confirmationId: string,
    approved: boolean,
    reviewerNote?: string,
  ): PendingHitlAction | undefined {
    const action = this.actions.get(confirmationId);
    if (!action) return undefined;

    logActionIntent(
      'hitl.resolve_action',
      `Human reviewer ${approved ? 'APPROVED' : 'REJECTED'} action ${action.actionType}`,
      {
        component: 'hitl',
        sessionId: action.sessionId,
        confirmationId,
        approved,
      },
    );

    action.status = approved ? 'approved' : 'rejected';
    action.resolvedAt = new Date().toISOString();
    if (reviewerNote) action.reviewerNote = reviewerNote;

    log('INFO', `HITL action ${action.status}: ${action.actionType}`, {
      component: 'hitl',
      phase: 'ACTION_OUTCOME',
      sessionId: action.sessionId,
      confirmationId,
      status: action.status,
    });

    return action;
  }

  getAction(confirmationId: string): PendingHitlAction | undefined {
    return this.actions.get(confirmationId);
  }

  listBySession(sessionId: string): PendingHitlAction[] {
    return [...this.actions.values()].filter((a) => a.sessionId === sessionId);
  }
}

export const hitlManager = new HitlConfirmationManager();
