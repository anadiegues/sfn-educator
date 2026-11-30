import crypto from 'node:crypto';
import type { PersonaId, SessionTurn } from '../../shared/types.js';

const MAX_HISTORY_TURNS = 10;
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

interface SessionRecord {
  sessionId: string;
  createdAt: number;
  updatedAt: number;
  turns: SessionTurn[];
}

/**
 * Sliding-window conversational session memory store for multi-turn
 * Client Defense Simulator dialogues.
 */
export class SessionMemoryStore {
  private readonly sessions = new Map<string, SessionRecord>();

  /**
   * Returns an existing session or initializes a new one.
   */
  getOrCreate(requestedSessionId?: string): SessionRecord {
    this.evictExpired();
    const id = requestedSessionId?.trim() || crypto.randomUUID();
    let record = this.sessions.get(id);
    if (!record) {
      const now = Date.now();
      record = {
        sessionId: id,
        createdAt: now,
        updatedAt: now,
        turns: [],
      };
      this.sessions.set(id, record);
    }
    return record;
  }

  get(sessionId: string): SessionRecord | undefined {
    this.evictExpired();
    return this.sessions.get(sessionId);
  }

  /**
   * Appends a new defense turn and enforces the sliding window buffer.
   */
  appendTurn(
    sessionId: string,
    turn: Omit<SessionTurn, 'turnNumber' | 'timestamp'>,
  ): SessionTurn {
    const record = this.getOrCreate(sessionId);
    const nextTurn: SessionTurn = {
      ...turn,
      turnNumber: record.turns.length + 1,
      timestamp: new Date().toISOString(),
    };
    record.turns.push(nextTurn);
    if (record.turns.length > MAX_HISTORY_TURNS) {
      record.turns.splice(0, record.turns.length - MAX_HISTORY_TURNS);
    }
    record.updatedAt = Date.now();
    return nextTurn;
  }

  clear(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * Formats prior turns for a given persona into a concise context block
   * injected into the LLM prompt for multi-turn continuity.
   */
  formatContextWindow(sessionId: string, personaId: PersonaId): string {
    const record = this.sessions.get(sessionId);
    if (!record || record.turns.length === 0) return 'No prior turns in this session.';

    const relevant = record.turns.filter((t) => t.personaId === personaId);
    if (relevant.length === 0) return 'No prior turns for this persona in this session.';

    return relevant
      .map(
        (t) =>
          `Turn ${t.turnNumber} (Score ${t.overallScore}%): Consultant argued "${t.defenseSummary}". Stakeholder follow-up was: "${t.followUpQuestion}"`,
      )
      .join('\n');
  }

  getActiveSessionCount(): number {
    this.evictExpired();
    return this.sessions.size;
  }

  private evictExpired(): void {
    const cutoff = Date.now() - SESSION_TTL_MS;
    for (const [id, record] of this.sessions.entries()) {
      if (record.updatedAt < cutoff) {
        this.sessions.delete(id);
      }
    }
  }
}

export const sessionMemory = new SessionMemoryStore();
