import { Firestore } from '@google-cloud/firestore';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LongTermMemoryEntry, PersonaId, SessionTurn } from '../../shared/types.js';
import { log, logActionIntent } from '../lib/logger.js';

const MAX_HISTORY_TURNS = 10;

interface SqliteStatement {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

export interface SessionSnapshot {
  sessionId: string;
  createdAt: string;
  updatedAt: string;
  turns: SessionTurn[];
  longTermMemory: LongTermMemoryEntry[];
}

export interface AsyncMemoryConsolidationTask {
  sessionId: string;
  personaId: PersonaId;
  defenseSummary: string;
  overallScore: number;
  followUpQuestion: string;
  strengths: string[];
  gaps: string[];
}

/**
 * Persistent Session & Long-Term Memory Store.
 *
 * Persistence Architecture:
 * - Primary durable database: SQLite (`node:sqlite` DatabaseSync) stored on disk
 *   at `MEMORY_DB_PATH` (default `./data/sfn-memory.db`).
 * - Optional Cloud Persistence: Google Cloud Firestore (`@google-cloud/firestore`)
 *   automatically enabled when `USE_FIRESTORE=true` (replicates sessions and
 *   long-term memories to `sfn_sessions` and `sfn_long_term_memory` collections).
 *
 * Async Memory Operations:
 * - `enqueueAsyncMemoryUpdate()` schedules turn persistence and long-term memory
 *   consolidation on a non-blocking background worker (`setImmediate` + tracked
 *   Promise queue), keeping the API response path fast while guaranteeing durable
 *   storage and history compaction (sliding window of 10 turns).
 */
export class PersistentSessionMemoryStore {
  private dbPromise: Promise<SqliteDatabase>;
  private firestore: Firestore | null = null;
  private readonly pendingBackgroundTasks = new Set<Promise<void>>();
  private readonly dbPath: string;
  readonly backend: 'sqlite+firestore' | 'sqlite';

  constructor(dbPath?: string) {
    this.dbPath =
      dbPath ??
      process.env.MEMORY_DB_PATH ??
      (process.env.VITEST === 'true'
        ? ':memory:'
        : path.resolve(process.cwd(), 'data', 'sfn-memory.db'));

    if (process.env.USE_FIRESTORE === 'true') {
      this.firestore = new Firestore({
        projectId: process.env.GOOGLE_CLOUD_PROJECT,
      });
      this.backend = 'sqlite+firestore';
    } else {
      this.backend = 'sqlite';
    }

    this.dbPromise = this.initSqlite(this.dbPath);
  }

  private async initSqlite(targetPath: string): Promise<SqliteDatabase> {
    if (targetPath !== ':memory:') {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    }
    // Dynamic import of Node 22+ built-in SQLite module
    const sqliteModule = (await import('node:sqlite' as string)) as {
      DatabaseSync: new (filename: string) => SqliteDatabase;
    };
    const db = new sqliteModule.DatabaseSync(targetPath);
    db.exec('PRAGMA busy_timeout = 5000;');
    if (targetPath !== ':memory:') {
      db.exec('PRAGMA journal_mode = WAL;');
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS session_turns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        turn_number INTEGER NOT NULL,
        timestamp TEXT NOT NULL,
        persona_id TEXT NOT NULL,
        defense_summary TEXT NOT NULL,
        overall_score INTEGER NOT NULL,
        follow_up_question TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(session_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_turns_session ON session_turns(session_id, turn_number);

      CREATE TABLE IF NOT EXISTS long_term_memories (
        session_id TEXT NOT NULL,
        persona_id TEXT NOT NULL,
        strengths_json TEXT NOT NULL,
        gaps_json TEXT NOT NULL,
        avg_score INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (session_id, persona_id)
      );
    `);

    return db;
  }

  /**
   * Loads an existing persistent session or initializes a new session ID.
   */
  async getOrCreate(requestedSessionId?: string): Promise<SessionSnapshot> {
    const db = await this.dbPromise;
    const sessionId = requestedSessionId?.trim() || crypto.randomUUID();
    const now = new Date().toISOString();

    const existing = db
      .prepare('SELECT session_id, created_at, updated_at FROM sessions WHERE session_id = ?')
      .get(sessionId);

    if (!existing) {
      db.prepare('INSERT INTO sessions (session_id, created_at, updated_at) VALUES (?, ?, ?)').run(
        sessionId,
        now,
        now,
      );
      return {
        sessionId,
        createdAt: now,
        updatedAt: now,
        turns: [],
        longTermMemory: [],
      };
    }

    const turns = this.readTurns(db, sessionId);
    const longTermMemory = this.readLongTermMemory(db, sessionId);

    return {
      sessionId,
      createdAt: String(existing.created_at),
      updatedAt: String(existing.updated_at),
      turns,
      longTermMemory,
    };
  }

  async get(sessionId: string): Promise<SessionSnapshot | undefined> {
    const db = await this.dbPromise;
    const existing = db
      .prepare('SELECT session_id, created_at, updated_at FROM sessions WHERE session_id = ?')
      .get(sessionId);

    if (!existing) return undefined;

    return {
      sessionId,
      createdAt: String(existing.created_at),
      updatedAt: String(existing.updated_at),
      turns: this.readTurns(db, sessionId),
      longTermMemory: this.readLongTermMemory(db, sessionId),
    };
  }

  /**
   * Non-blocking background memory worker:
   * Schedules turn persistence, sliding-window compaction, long-term memory
   * consolidation, and optional Firestore replication asynchronously so it
   * never blocks the main HTTP response path.
   */
  enqueueAsyncMemoryUpdate(task: AsyncMemoryConsolidationTask): number {
    let resolveDone!: () => void;
    const job = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    this.pendingBackgroundTasks.add(job);

    setImmediate(() => {
      void this.executeBackgroundMemoryWrite(task)
        .catch((err) => {
          log('ERROR', 'Async background memory consolidation failed', {
            component: 'memory',
            sessionId: task.sessionId,
            error: err instanceof Error ? err.message : String(err),
          });
        })
        .finally(() => {
          this.pendingBackgroundTasks.delete(job);
          resolveDone();
        });
    });

    return this.pendingBackgroundTasks.size;
  }

  /**
   * Waits for all queued async background memory jobs to finish (useful for tests & graceful shutdown).
   */
  async flushBackgroundTasks(): Promise<void> {
    while (this.pendingBackgroundTasks.size > 0) {
      await Promise.all([...this.pendingBackgroundTasks]);
    }
  }

  private async executeBackgroundMemoryWrite(task: AsyncMemoryConsolidationTask): Promise<void> {
    logActionIntent('memory.async_consolidate', 'Persisting turn and consolidating long-term memory in background', {
      component: 'memory',
      sessionId: task.sessionId,
      personaId: task.personaId,
      backend: this.backend,
    });

    const db = await this.dbPromise;
    const now = new Date().toISOString();

    db.prepare(
      'INSERT OR IGNORE INTO sessions (session_id, created_at, updated_at) VALUES (?, ?, ?)',
    ).run(task.sessionId, now, now);

    const row = db
      .prepare('SELECT COALESCE(MAX(turn_number), 0) AS max_turn FROM session_turns WHERE session_id = ?')
      .get(task.sessionId);
    const nextTurnNumber = Number(row?.max_turn ?? 0) + 1;

    db.prepare(
      `INSERT INTO session_turns
        (session_id, turn_number, timestamp, persona_id, defense_summary, overall_score, follow_up_question)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      task.sessionId,
      nextTurnNumber,
      now,
      task.personaId,
      task.defenseSummary,
      task.overallScore,
      task.followUpQuestion,
    );

    // History compaction: keep only the most recent MAX_HISTORY_TURNS rows per session
    db.prepare(
      `DELETE FROM session_turns
       WHERE session_id = ?
         AND id NOT IN (
           SELECT id FROM session_turns
           WHERE session_id = ?
           ORDER BY turn_number DESC
           LIMIT ?
         )`,
    ).run(task.sessionId, task.sessionId, MAX_HISTORY_TURNS);

    db.prepare('UPDATE sessions SET updated_at = ? WHERE session_id = ?').run(now, task.sessionId);

    // Consolidate long-term memory profile for this session + persona
    const existingLtm = db
      .prepare(
        'SELECT strengths_json, gaps_json, avg_score FROM long_term_memories WHERE session_id = ? AND persona_id = ?',
      )
      .get(task.sessionId, task.personaId);

    const prevStrengths: string[] = existingLtm
      ? (JSON.parse(String(existingLtm.strengths_json)) as string[])
      : [];
    const prevGaps: string[] = existingLtm
      ? (JSON.parse(String(existingLtm.gaps_json)) as string[])
      : [];

    const mergedStrengths = Array.from(new Set([...prevStrengths, ...task.strengths])).slice(-6);
    const mergedGaps = Array.from(new Set([...prevGaps, ...task.gaps])).slice(-6);
    const avgScore = existingLtm
      ? Math.round((Number(existingLtm.avg_score) + task.overallScore) / 2)
      : task.overallScore;

    db.prepare(
      `INSERT INTO long_term_memories (session_id, persona_id, strengths_json, gaps_json, avg_score, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id, persona_id) DO UPDATE SET
         strengths_json = excluded.strengths_json,
         gaps_json = excluded.gaps_json,
         avg_score = excluded.avg_score,
         updated_at = excluded.updated_at`,
    ).run(
      task.sessionId,
      task.personaId,
      JSON.stringify(mergedStrengths),
      JSON.stringify(mergedGaps),
      avgScore,
      now,
    );

    // Optional Cloud Firestore replication
    if (this.firestore) {
      try {
        await this.firestore
          .collection('sfn_sessions')
          .doc(task.sessionId)
          .set(
            {
              sessionId: task.sessionId,
              updatedAt: now,
              turns: this.readTurns(db, task.sessionId),
            },
            { merge: true },
          );
        await this.firestore
          .collection('sfn_long_term_memory')
          .doc(`${task.sessionId}_${task.personaId}`)
          .set({
            sessionId: task.sessionId,
            personaId: task.personaId,
            strengths: mergedStrengths,
            gaps: mergedGaps,
            avgScore,
            updatedAt: now,
          });
      } catch (err) {
        log('WARNING', 'Firestore replication skipped (using SQLite durable storage)', {
          component: 'memory',
          sessionId: task.sessionId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    log('INFO', 'Background memory consolidation completed', {
      component: 'memory',
      phase: 'ACTION_OUTCOME',
      sessionId: task.sessionId,
      personaId: task.personaId,
      turnNumber: nextTurnNumber,
      avgScore,
    });
  }

  async clear(sessionId: string): Promise<boolean> {
    const db = await this.dbPromise;
    const existed = Boolean(
      db.prepare('SELECT 1 FROM sessions WHERE session_id = ?').get(sessionId),
    );
    db.prepare('DELETE FROM session_turns WHERE session_id = ?').run(sessionId);
    db.prepare('DELETE FROM long_term_memories WHERE session_id = ?').run(sessionId);
    db.prepare('DELETE FROM sessions WHERE session_id = ?').run(sessionId);
    return existed;
  }

  async formatContextWindow(sessionId: string, personaId: PersonaId): Promise<string> {
    const snapshot = await this.get(sessionId);
    if (!snapshot) return 'No prior turns in this session.';

    const relevantTurns = snapshot.turns.filter((t) => t.personaId === personaId);
    const ltm = snapshot.longTermMemory.find((m) => m.personaId === personaId);

    const lines: string[] = [];
    if (ltm) {
      lines.push(
        `Consolidated Long-Term Memory (avg ${ltm.avgScore}%): Strengths=[${ltm.strengths.join('; ')}], Recurring Gaps=[${ltm.gaps.join('; ')}]`,
      );
    }
    if (relevantTurns.length === 0) {
      lines.push('No prior turns for this persona in this session.');
    } else {
      for (const t of relevantTurns) {
        lines.push(
          `Turn ${t.turnNumber} (Score ${t.overallScore}%): Consultant argued "${t.defenseSummary}". Stakeholder follow-up was: "${t.followUpQuestion}"`,
        );
      }
    }
    return lines.join('\n');
  }

  async getActiveSessionCount(): Promise<number> {
    const db = await this.dbPromise;
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM sessions').get();
    return Number(row?.cnt ?? 0);
  }

  getPendingBackgroundTaskCount(): number {
    return this.pendingBackgroundTasks.size;
  }

  private readTurns(db: SqliteDatabase, sessionId: string): SessionTurn[] {
    const rows = db
      .prepare(
        `SELECT turn_number, timestamp, persona_id, defense_summary, overall_score, follow_up_question
         FROM session_turns
         WHERE session_id = ?
         ORDER BY turn_number ASC`,
      )
      .all(sessionId);

    return rows.map((r) => ({
      turnNumber: Number(r.turn_number),
      timestamp: String(r.timestamp),
      personaId: String(r.persona_id) as PersonaId,
      defenseSummary: String(r.defense_summary),
      overallScore: Number(r.overall_score),
      followUpQuestion: String(r.follow_up_question),
    }));
  }

  private readLongTermMemory(db: SqliteDatabase, sessionId: string): LongTermMemoryEntry[] {
    const rows = db
      .prepare(
        `SELECT session_id, persona_id, strengths_json, gaps_json, avg_score, updated_at
         FROM long_term_memories
         WHERE session_id = ?`,
      )
      .all(sessionId);

    return rows.map((r) => ({
      sessionId: String(r.session_id),
      personaId: String(r.persona_id) as PersonaId,
      strengths: JSON.parse(String(r.strengths_json)) as string[],
      gaps: JSON.parse(String(r.gaps_json)) as string[],
      avgScore: Number(r.avg_score),
      updatedAt: String(r.updated_at),
    }));
  }
}

export const sessionMemory = new PersistentSessionMemoryStore();
