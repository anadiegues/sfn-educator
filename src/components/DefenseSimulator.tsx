import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Check,
  Coins,
  Cpu,
  MessageSquareQuote,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { PERSONA_ORDER, PERSONAS } from '../../shared/sfnData.ts';
import type { EvaluateResponse, PendingHitlAction, PersonaId } from '../../shared/types.ts';

const PERSONA_ICONS: Record<PersonaId, typeof Coins> = {
  treasury: Coins,
  ciso: ShieldCheck,
  fintech: ArrowUpRight,
  payments: Activity,
};

export function DefenseSimulator() {
  const [currentPersona, setCurrentPersona] = useState<PersonaId>('treasury');
  const [defenseText, setDefenseText] = useState<string>('');
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [hitlAction, setHitlAction] = useState<PendingHitlAction | null>(null);
  const [isConfirmingHitl, setIsConfirmingHitl] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const persona = PERSONAS[currentPersona];
  const wordCount = defenseText.trim().split(/\s+/).filter(Boolean).length;

  const handleSelectPersona = (id: PersonaId) => {
    setCurrentPersona(id);
    setEvaluation(null);
    setHitlAction(null);
    setErrorMsg(null);
  };

  const handleResetSession = () => {
    if (sessionId) {
      void fetch(`/api/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    }
    setSessionId(undefined);
    setEvaluation(null);
    setHitlAction(null);
    setDefenseText('');
    setErrorMsg(null);
  };

  const handleInsertSample = () => {
    setDefenseText(persona.sample);
    setErrorMsg(null);
  };

  const handleEvaluate = async () => {
    if (!defenseText.trim()) {
      setErrorMsg('Please draft a response or click "Insert Strong Draft" before evaluating.');
      return;
    }

    setIsEvaluating(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personaId: currentPersona,
          defenseText,
          sessionId,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
        throw new Error(body.reason || body.error || `Evaluation request failed (${res.status})`);
      }

      const data = (await res.json()) as EvaluateResponse;
      setSessionId(data.sessionId);
      setEvaluation(data);
      setHitlAction(data.pendingAction ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach evaluation service.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleConfirmHitl = async (approved: boolean) => {
    if (!hitlAction) return;
    setIsConfirmingHitl(true);
    try {
      const res = await fetch(
        `/api/actions/${encodeURIComponent(hitlAction.confirmationId)}/confirm`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approved }),
        },
      );
      if (res.ok) {
        const updated = (await res.json()) as PendingHitlAction;
        setHitlAction(updated);
      }
    } finally {
      setIsConfirmingHitl(false);
    }
  };

  return (
    <section id="route-page-2" className="flex flex-col gap-gutter-lg">
      {/* Page 2 Header */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            FSI Client Defense &amp; Consulting Simulator
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Select an executive stakeholder, defend your architecture across multi-turn follow-ups,
            and inspect the multi-agent scorecard, HITL approval gate &amp; OpenTelemetry trace.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          {sessionId && (
            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant hover:border-royal-blue font-label text-label-sm text-light-on-surface transition-colors duration-state-change"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              New Session
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-tertiary-container text-light-on-tertiary-container">
            <span className="w-2 h-2 rounded-full bg-emerald-signal" aria-hidden="true" />
            <span className="font-label text-label-md">
              {evaluation?.mode === 'gemini' ? 'Multi-Agent Gemini' : 'Multi-Agent Simulator'}
            </span>
          </span>
        </div>
      </div>

      {/* Persona Selector */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
        role="radiogroup"
        aria-label="Executive client personas"
      >
        {PERSONA_ORDER.map((id) => {
          const item = PERSONAS[id];
          const Icon = PERSONA_ICONS[id];
          const active = currentPersona === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelectPersona(id)}
              className={`text-left bg-light-surface-container-lowest rounded-md p-gutter-md shadow-sm transition-colors duration-state-change ${
                active
                  ? 'border-2 border-royal-blue'
                  : 'border border-light-outline-variant hover:border-royal-blue'
              }`}
            >
              <div className="flex items-center justify-between mb-gutter-xs">
                <span className="px-2 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm">
                  {item.badge}
                </span>
                <Icon
                  className={`w-4 h-4 ${active ? 'text-royal-blue' : 'text-light-outline'}`}
                  aria-hidden="true"
                />
              </div>
              <div className="font-title text-title-md text-light-on-surface">{item.title}</div>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                {item.shortDesc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Simulator Battleground Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 7 Columns */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          {/* Challenge Console */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-signal" aria-hidden="true" />
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  {persona.title}
                </h2>
              </div>
              <div className="flex items-center gap-gutter-xs">
                {evaluation && (
                  <span className="px-2 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">
                    Turn {evaluation.turnNumber}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm">
                  {persona.regBadge}
                </span>
              </div>
            </header>

            <blockquote className="font-body text-body-lg text-light-on-surface bg-light-surface-container-low p-gutter-md rounded border border-light-outline-variant text-pretty">
              {persona.question}
            </blockquote>

            {evaluation?.followUpQuestion && (
              <div
                data-testid="executive-followup"
                className="rounded-md bg-light-secondary-container/60 border border-indigo-regulator/30 p-gutter-md flex flex-col gap-1"
              >
                <span className="font-label text-label-sm text-light-on-secondary-container uppercase">
                  Executive Follow-Up (Turn {evaluation.turnNumber + 1} Challenge)
                </span>
                <p className="font-body text-body-md text-light-on-surface text-pretty">
                  “{evaluation.followUpQuestion}”
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-label text-label-sm text-light-outline">KEY CONSTRAINTS:</span>
              <div className="flex flex-wrap gap-gutter-xs">
                {persona.constraints.map((c) => (
                  <span
                    key={c}
                    className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </article>

          {/* Consultant Response Terminal */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Consultant Response Terminal
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Combine SFN regulatory mechanics with specific Google Cloud architecture controls.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInsertSample}
                className="px-2.5 py-1 rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant font-label text-label-sm text-royal-blue transition-colors duration-state-change"
              >
                Insert Strong Draft
              </button>
            </div>

            <textarea
              id="sim-textarea"
              rows={6}
              value={defenseText}
              onChange={(e) => setDefenseText(e.target.value)}
              placeholder="Draft your executive defense here (e.g., reference Cloud Spanner strong consistency, Assured Workloads, BACEN Res. 4.893 exit strategy, SPI Conta PI liquidity buffers...)"
              className="w-full rounded border border-light-outline-variant bg-light-surface p-gutter-md font-body text-body-md text-light-on-surface focus:border-royal-blue focus:ring-2 focus:ring-royal-blue/20 focus:outline-none"
            />

            {errorMsg && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-light-error-container text-light-on-error-container font-body text-body-sm"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-outline tabular-nums">
                {wordCount} words
              </span>
              <button
                type="button"
                disabled={isEvaluating}
                onClick={() => void handleEvaluate()}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary-container text-light-on-primary hover:bg-light-primary disabled:opacity-60 shadow-sm transition-colors duration-state-change"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span className="font-label text-label-lg">
                  {isEvaluating
                    ? 'Evaluating...'
                    : evaluation
                      ? 'Submit Follow-Up Defense'
                      : 'Evaluate Defense'}
                </span>
              </button>
            </div>
          </article>
        </div>

        {/* Right 5 Columns: Evaluation Dashboard */}
        <aside className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant">
            <div className="flex items-center gap-gutter-sm">
              <BarChart3 className="w-5 h-5 text-royal-blue" aria-hidden="true" />
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Evaluation Scorecard
              </h2>
            </div>
            <span
              data-testid="eval-overall-badge"
              className={`px-2.5 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                !evaluation
                  ? 'bg-light-surface-container-low text-light-on-surface-variant'
                  : evaluation.overallScore >= 75
                    ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                    : 'bg-warning-container text-on-warning-container'
              }`}
            >
              {evaluation ? `Overall: ${evaluation.overallScore}%` : 'Awaiting Defense'}
            </span>
          </header>

          {/* 3 Metric Bars */}
          <div className="flex flex-col gap-gutter-md">
            <MetricBar
              label="FSI Domain Accuracy"
              value={evaluation?.fsiScore}
              barClass="bg-royal-blue"
            />
            <MetricBar
              label="Regulatory Compliance Score"
              value={evaluation?.regScore}
              barClass="bg-emerald-signal"
            />
            <MetricBar
              label="GCP Architecture Mapping"
              value={evaluation?.gcpScore}
              barClass="bg-indigo-regulator"
            />
          </div>

          {/* Coach's Debrief */}
          <div className="mt-gutter-xs pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4 text-royal-blue" aria-hidden="true" />
                <h3 className="font-headline text-title-md text-light-on-surface">
                  Coach&apos;s Debrief
                </h3>
              </div>
              {evaluation && (
                <span className="font-mono text-mono-sm text-light-outline uppercase">
                  {evaluation.mode === 'gemini' ? 'Supervisor AI' : 'Multi-Agent'}
                </span>
              )}
            </div>
            <ul className="flex flex-col gap-gutter-sm font-body text-body-md text-light-on-surface-variant">
              {!evaluation ? (
                <li className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant">
                  Draft your client response and click{' '}
                  <strong className="text-light-on-surface">Evaluate Defense</strong> to receive
                  targeted feedback on regulatory nuance and Google Cloud product alignment.
                </li>
              ) : (
                evaluation.debrief.map((item) => {
                  const toneCls =
                    item.tone === 'positive'
                      ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                      : item.tone === 'warning'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant';
                  return (
                    <li
                      key={`${item.category}-${item.heading}`}
                      className={`p-gutter-sm rounded ${toneCls}`}
                    >
                      <strong>{item.heading}:</strong> {item.detail}
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {/* Human-in-the-Loop Confirmation Hook */}
          {hitlAction && (
            <div
              data-testid="hitl-confirmation-panel"
              className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-signal" aria-hidden="true" />
                  <span className="font-label text-label-md text-light-on-surface">
                    Human-in-the-Loop Gate
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-mono-sm uppercase ${
                    hitlAction.status === 'approved'
                      ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                      : hitlAction.status === 'rejected'
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {hitlAction.status}
                </span>
              </div>
              <div className="p-gutter-sm rounded bg-light-surface border border-light-outline-variant flex flex-col gap-2">
                <div className="font-title text-body-md font-semibold text-light-on-surface">
                  {hitlAction.title}
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {hitlAction.description}
                </p>
                {hitlAction.status === 'pending' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isConfirmingHitl}
                      onClick={() => void handleConfirmHitl(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-tertiary text-light-on-tertiary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Approve Action
                    </button>
                    <button
                      type="button"
                      disabled={isConfirmingHitl}
                      onClick={() => void handleConfirmHitl(false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-error-container disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* OpenTelemetry Agent Execution Trace */}
          {evaluation?.trace && (
            <div
              data-testid="agent-trace-panel"
              className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-indigo-regulator" aria-hidden="true" />
                  <span className="font-label text-label-md text-light-on-surface">
                    OpenTelemetry Agent Trace
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-light-outline tabular-nums">
                  {evaluation.trace.totalDurationMs}ms
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="px-2 py-0.5 rounded bg-light-tertiary-container text-light-on-tertiary-container font-mono text-mono-sm">
                  route:{evaluation.trace.routing.tier}
                </span>
                {evaluation.trace.agentsInvoked.map((agent) => (
                  <span
                    key={agent}
                    className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface"
                  >
                    {agent}
                  </span>
                ))}
                {evaluation.trace.toolsInvoked.map((tool) => (
                  <span
                    key={tool}
                    className="px-2 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm"
                  >
                    tool:{tool}
                  </span>
                ))}
                {evaluation.trace.tokenUsage && (
                  <span className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    tokens:{evaluation.trace.tokenUsage.totalTokens}
                  </span>
                )}
              </div>
              <div className="font-mono text-mono-sm text-light-outline truncate">
                session:{evaluation.sessionId.slice(0, 8)} · otel:
                {evaluation.trace.traceId.slice(0, 8)} · {evaluation.trace.spans.length} spans
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function MetricBar({
  label,
  value,
  barClass,
}: {
  label: string;
  value?: number;
  barClass: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="font-label text-label-md text-light-on-surface">{label}</span>
        <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
          {typeof value === 'number' ? `${value}%` : '--%'}
        </span>
      </div>
      <div className="w-full h-2.5 rounded-full bg-light-surface-container-low overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-surface-enter ${barClass}`}
          style={{ width: `${typeof value === 'number' ? value : 0}%` }}
        />
      </div>
    </div>
  );
}
