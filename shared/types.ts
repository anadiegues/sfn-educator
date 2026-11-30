export type PillarId = 'multibanking' | 'capital-markets' | 'payments';

export type PersonaId = 'treasury' | 'ciso' | 'fintech' | 'payments';

export interface PillarBadge {
  label: string;
  type: 'regulator' | 'tier';
}

export interface PillarNote {
  heading: string;
  body: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
}

export interface DiagramStep {
  title: string;
  desc: string;
  metric: string;
}

export interface Flashcard {
  tag: string;
  front: string;
  back: string;
  gcp: string;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  correct: number;
  rationale: string;
}

export interface PillarData {
  id: PillarId;
  tabTitle: string;
  tabSubtitle: string;
  readingTime: string;
  badges: PillarBadge[];
  title: string;
  subtitle: string;
  notes: PillarNote[];
  dichotomy: string;
  diagramTitle: string;
  diagramSubtitle: string;
  nodes: DiagramNode[];
  steps: DiagramStep[];
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
}

export interface PersonaData {
  id: PersonaId;
  badge: string;
  title: string;
  shortDesc: string;
  regBadge: string;
  question: string;
  constraints: string[];
  sample: string;
  keywords: {
    fsi: string[];
    reg: string[];
    gcp: string[];
  };
}

export interface EvaluateRequest {
  personaId: PersonaId;
  defenseText: string;
  sessionId?: string;
}

export interface DebriefItem {
  category: 'fsi' | 'reg' | 'gcp';
  tone: 'positive' | 'warning' | 'neutral';
  heading: string;
  detail: string;
}

export interface TraceSpan {
  spanId: string;
  name: string;
  kind: 'memory' | 'tool' | 'llm' | 'guardrail' | 'agent' | 'hitl';
  durationMs: number;
  status: 'ok' | 'fallback' | 'blocked' | 'error';
  attributes?: Record<string, string | number | boolean>;
}

export interface TokenUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface RoutingDecision {
  tier: 'fast' | 'balanced' | 'deep';
  selectedModel: string;
  guardrailModel: string;
  specialistModel: string;
  rationale: string;
}

export interface PendingHitlAction {
  confirmationId: string;
  sessionId: string;
  actionType: 'log_compliance_finding' | 'export_executive_briefing' | 'trigger_selic_repo_simulation';
  title: string;
  description: string;
  riskLevel: 'medium' | 'high';
  requiresHumanApproval: true;
  status: 'pending' | 'approved' | 'rejected';
  payload: Record<string, unknown>;
  createdAt: string;
  resolvedAt?: string;
  reviewerNote?: string;
}

export interface ExecutionTrace {
  traceId: string;
  model: string;
  totalDurationMs: number;
  toolsInvoked: string[];
  agentsInvoked: string[];
  routing: RoutingDecision;
  tokenUsage?: TokenUsage;
  spans: TraceSpan[];
}

export interface EvaluateResponse {
  sessionId: string;
  turnNumber: number;
  historyLength: number;
  fsiScore: number;
  regScore: number;
  gcpScore: number;
  overallScore: number;
  mode: 'gemini' | 'deterministic';
  debrief: DebriefItem[];
  followUpQuestion: string;
  pendingAction?: PendingHitlAction;
  trace: ExecutionTrace;
}

export interface SessionTurn {
  turnNumber: number;
  timestamp: string;
  personaId: PersonaId;
  defenseSummary: string;
  overallScore: number;
  followUpQuestion: string;
}

export interface LongTermMemoryEntry {
  sessionId: string;
  personaId: PersonaId;
  strengths: string[];
  gaps: string[];
  avgScore: number;
  updatedAt: string;
}
