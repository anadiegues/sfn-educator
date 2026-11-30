import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CandlestickChart,
  CheckCircle2,
  ChevronRight,
  Clock,
  GitBranch,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scale,
  Zap,
} from 'lucide-react';
import { PILLAR_ORDER, PILLARS } from '../../shared/sfnData.ts';
import type { PillarId } from '../../shared/types.ts';

type ToolTab = 'diagram' | 'flashcards' | 'quiz';

const PILLAR_ICONS: Record<PillarId, typeof Building2> = {
  multibanking: Building2,
  'capital-markets': CandlestickChart,
  payments: Zap,
};

export function KnowledgeEngine() {
  const [currentPillar, setCurrentPillar] = useState<PillarId>('multibanking');
  const [currentTool, setCurrentTool] = useState<ToolTab>('diagram');
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [flashcardIndex, setFlashcardIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [quizAnswers, setQuizAnswers] = useState<Partial<Record<PillarId, Record<number, number>>>>({});
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);

  const flowTimerRef = useRef<number | null>(null);
  const data = PILLARS[currentPillar];

  const stopFlowAnimation = () => {
    if (flowTimerRef.current !== null) {
      window.clearInterval(flowTimerRef.current);
      flowTimerRef.current = null;
    }
  };

  const stopAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsAudioPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopFlowAnimation();
      stopAudio();
    };
  }, []);

  const handleSelectPillar = (pillarId: PillarId) => {
    stopFlowAnimation();
    stopAudio();
    setCurrentPillar(pillarId);
    setCurrentStep(0);
    setFlashcardIndex(0);
    setIsFlipped(false);
  };

  const handleToggleAudio = () => {
    if (isAudioPlaying) {
      stopAudio();
      return;
    }
    setIsAudioPlaying(true);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const script = `${data.title}. ${data.subtitle} ${data.notes
        .map((n) => `${n.heading}. ${n.body}`)
        .join(' ')}`;
      const utterance = new SpeechSynthesisUtterance(script);
      utterance.lang = 'en-US';
      utterance.rate = 1.02;
      utterance.onend = () => setIsAudioPlaying(false);
      utterance.onerror = () => setIsAudioPlaying(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleStepFlow = () => {
    stopFlowAnimation();
    setCurrentStep(1);
    flowTimerRef.current = window.setInterval(() => {
      setCurrentStep((prev) => {
        if (prev < data.steps.length) {
          return prev + 1;
        }
        stopFlowAnimation();
        return prev;
      });
    }, 1250);
  };

  const handleResetFlow = () => {
    stopFlowAnimation();
    setCurrentStep(0);
  };

  const handleNodeClick = (stepNum: number) => {
    stopFlowAnimation();
    setCurrentStep(stepNum);
  };

  const activeStep = currentStep > 0 ? data.steps[currentStep - 1] : null;
  const activeCard = data.flashcards[flashcardIndex];
  const savedQuiz = quizAnswers[currentPillar] ?? {};
  const correctCount = data.quiz.reduce(
    (acc, q, idx) => (savedQuiz[idx] === q.correct ? acc + 1 : acc),
    0,
  );

  return (
    <section id="route-page-1" className="flex flex-col gap-gutter-lg">
      {/* Top Pillar Bar (3 Interactive Tabs) */}
      <div className="w-full">
        <div
          role="tablist"
          aria-label="SFN Architecture Pillars"
          className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md"
        >
          {PILLAR_ORDER.map((pillarId) => {
            const pillar = PILLARS[pillarId];
            const Icon = PILLAR_ICONS[pillarId];
            const active = currentPillar === pillarId;
            return (
              <button
                key={pillarId}
                type="button"
                role="tab"
                data-pillar-tab={pillarId}
                aria-selected={active}
                onClick={() => handleSelectPillar(pillarId)}
                className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-3.5 rounded-md shadow-sm transition-colors duration-state-change ease-state-change text-left ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:border-royal-blue'
                }`}
              >
                <div className="flex items-center gap-gutter-sm">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${active ? '' : 'text-royal-blue'}`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="font-label text-label-lg">{pillar.tabTitle}</div>
                    <div
                      className={`font-body text-body-sm ${
                        active ? '' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {pillar.tabSubtitle}
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className={`w-4 h-4 shrink-0 ${active ? '' : 'text-light-outline'}`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* LEFT COLUMN (5/12): The Concept Reader */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          {/* Multimedia Bar */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-md border-b border-light-outline-variant">
            <button
              type="button"
              id="audio-briefing-btn"
              onClick={handleToggleAudio}
              className="inline-flex items-center gap-gutter-sm px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant hover:border-royal-blue transition-colors duration-state-change"
            >
              {isAudioPlaying ? (
                <Pause className="w-3.5 h-3.5 text-royal-blue" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5 text-royal-blue" aria-hidden="true" />
              )}
              <span className="font-label text-label-md text-light-on-surface">
                {isAudioPlaying ? 'Playing Briefing...' : 'Listen to Audio Briefing'}
              </span>
              <span
                className={`inline-flex items-end gap-1 h-3.5 ml-1 ${
                  isAudioPlaying ? 'eq-playing' : ''
                }`}
                aria-hidden="true"
              >
                <span className="eq-bar eq-bar-1 w-1 h-full bg-royal-blue rounded-full" />
                <span className="eq-bar eq-bar-2 w-1 h-full bg-royal-blue rounded-full" />
                <span className="eq-bar eq-bar-3 w-1 h-full bg-royal-blue rounded-full" />
                <span className="eq-bar eq-bar-4 w-1 h-full bg-royal-blue rounded-full" />
                <span className="eq-bar eq-bar-5 w-1 h-full bg-royal-blue rounded-full" />
              </span>
            </button>

            <div className="inline-flex items-center gap-1.5 text-light-on-surface-variant">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono text-mono-sm tabular-nums">{data.readingTime}</span>
            </div>
          </div>

          {/* Topic Header & Badges */}
          <header className="flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              {data.badges.map((b) => (
                <span
                  key={b.label}
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-sm ${
                    b.type === 'regulator'
                      ? 'bg-light-secondary-container text-light-on-secondary-container border-light-outline-variant'
                      : 'bg-light-tertiary-container text-light-on-tertiary-container border-emerald-signal/30'
                  }`}
                >
                  {b.label}
                </span>
              ))}
            </div>
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              {data.title}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {data.subtitle}
            </p>
          </header>

          {/* Deep Technical Notes */}
          <div className="flex flex-col gap-gutter-md">
            {data.notes.map((n) => (
              <div
                key={n.heading}
                className="p-gutter-md rounded bg-light-surface border border-light-outline-variant"
              >
                <h3 className="font-title text-title-md text-light-on-surface mb-1">{n.heading}</h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  {n.body}
                </p>
              </div>
            ))}
          </div>

          {/* Bank vs. Fintech Dichotomy */}
          <aside className="rounded-md bg-warning-container border border-amber-signal/40 p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-xs text-on-warning-container">
              <Scale className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md">
                Bank vs. Fintech Dichotomy: Fractional Reserve vs. 100% Escrowed Float
              </span>
            </div>
            <p className="font-body text-body-sm text-on-warning-container text-pretty">
              {data.dichotomy}
            </p>
          </aside>
        </article>

        {/* RIGHT COLUMN (7/12): Interactive Visualizer & Tools */}
        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          {/* Tool Tabs */}
          <div
            role="tablist"
            aria-label="Interactive learning tools"
            className="flex flex-wrap items-center gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant"
          >
            <button
              type="button"
              role="tab"
              aria-selected={currentTool === 'diagram'}
              onClick={() => setCurrentTool('diagram')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-sm transition-colors duration-state-change ${
                currentTool === 'diagram'
                  ? 'bg-light-surface-container-lowest text-royal-blue shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <GitBranch className="w-4 h-4" aria-hidden="true" />
              <span className="font-label text-label-md">Interactive Graphic Animation</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={currentTool === 'flashcards'}
              onClick={() => setCurrentTool('flashcards')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-sm transition-colors duration-state-change ${
                currentTool === 'flashcards'
                  ? 'bg-light-surface-container-lowest text-royal-blue shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span className="font-label text-label-md">Insights &amp; Flashcards</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={currentTool === 'quiz'}
              onClick={() => setCurrentTool('quiz')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-sm transition-colors duration-state-change ${
                currentTool === 'quiz'
                  ? 'bg-light-surface-container-lowest text-royal-blue shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span className="font-label text-label-md">Quick Knowledge Check</span>
            </button>
          </div>

          {/* TOOL PANEL 1: Interactive Graphic Animation */}
          {currentTool === 'diagram' && (
            <div role="tabpanel" className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    {data.diagramTitle}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {data.diagramSubtitle}
                  </p>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={handleResetFlow}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="font-label text-label-md">Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStepFlow}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded bg-light-primary-container text-light-on-primary hover:bg-light-primary shadow-sm transition-colors duration-state-change"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span className="font-label text-label-md">Step-by-Step Flow</span>
                  </button>
                </div>
              </div>

              {/* Interactive SVG Container */}
              <div className="rounded-md bg-light-surface border border-light-outline-variant p-gutter-md overflow-x-auto">
                <svg
                  viewBox="0 0 720 230"
                  className="w-full min-w-[580px] h-auto"
                  role="img"
                  aria-label="Interactive Financial Architecture Diagram"
                >
                  {/* Connectors */}
                  {data.nodes.slice(0, -1).map((a, i) => {
                    const b = data.nodes[i + 1];
                    const x1 = a.x + 105;
                    const x2 = b.x;
                    const y = 112;
                    const isActiveEdge = currentStep > i + 1;
                    const isCurrentEdge = currentStep === i + 2;
                    const stroke = isCurrentEdge
                      ? '#2563EB'
                      : isActiveEdge
                        ? '#10B981'
                        : '#CBD5E1';
                    return (
                      <g key={`${a.id}-${b.id}`}>
                        <line
                          x1={x1}
                          y1={y}
                          x2={x2}
                          y2={y}
                          stroke={stroke}
                          strokeWidth="2.5"
                          className={isCurrentEdge ? 'svg-flow-active' : undefined}
                        />
                        <polygon
                          points={`${x2 - 6},${y - 4} ${x2},${y} ${x2 - 6},${y + 4}`}
                          fill={stroke}
                        />
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {data.nodes.map((n, idx) => {
                    const stepNum = idx + 1;
                    const isDone = currentStep > stepNum;
                    const isCurrent = currentStep === stepNum;
                    const fill = isCurrent ? '#EEF2FF' : isDone ? '#D1FAE5' : '#FFFFFF';
                    const stroke = isCurrent ? '#2563EB' : isDone ? '#10B981' : '#E2E8F0';
                    const subFill = isCurrent ? '#2563EB' : '#475569';
                    return (
                      <g
                        key={n.id}
                        className="cursor-pointer"
                        data-svg-step={stepNum}
                        onClick={() => handleNodeClick(stepNum)}
                      >
                        {isCurrent && (
                          <rect
                            x={n.x - 4}
                            y={n.y - 4}
                            width="113"
                            height="82"
                            rx="14"
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth="2"
                            opacity="0.45"
                            className="svg-node-pulse"
                          />
                        )}
                        <rect
                          x={n.x}
                          y={n.y}
                          width="105"
                          height="74"
                          rx="10"
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="2"
                        />
                        <circle
                          cx={n.x + 16}
                          cy={n.y + 18}
                          r="9"
                          fill={isCurrent ? '#2563EB' : isDone ? '#10B981' : '#F1F5F9'}
                        />
                        <text
                          x={n.x + 16}
                          y={n.y + 22}
                          textAnchor="middle"
                          fontFamily="Spline Sans Mono, monospace"
                          fontSize="10"
                          fontWeight="600"
                          fill={isCurrent || isDone ? '#FFFFFF' : '#475569'}
                        >
                          {stepNum}
                        </text>
                        <text
                          x={n.x + 52.5}
                          y={n.y + 44}
                          textAnchor="middle"
                          fontFamily="Mulish, sans-serif"
                          fontSize="12"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {n.label}
                        </text>
                        <text
                          x={n.x + 52.5}
                          y={n.y + 60}
                          textAnchor="middle"
                          fontFamily="Instrument Sans, sans-serif"
                          fontSize="10"
                          fill={subFill}
                        >
                          {n.sub}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Active Step Telemetry Box */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-wrap items-start justify-between gap-gutter-md">
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span
                      data-testid="step-badge"
                      className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary font-mono text-mono-sm tabular-nums"
                    >
                      STEP {currentStep} / {data.steps.length}
                    </span>
                    <span className="font-title text-title-md text-light-on-surface">
                      {activeStep ? activeStep.title : 'Ready to trace architectural flow'}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {activeStep
                      ? activeStep.desc
                      : 'Click "Step-by-Step Flow" or click any node in the diagram to inspect protocol, regulatory boundary, and GCP integration.'}
                  </p>
                </div>
                <span
                  data-testid="step-metric"
                  className="shrink-0 px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-royal-blue tabular-nums"
                >
                  {activeStep ? activeStep.metric : 'SLA: < 1.2s'}
                </span>
              </div>
            </div>
          )}

          {/* TOOL PANEL 2: Insights & Flashcards */}
          {currentTool === 'flashcards' && (
            <div role="tabpanel" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Regulatory Triggers &amp; Consulting Gotchas
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Click the card to flip between the executive scenario and the FSI architectural
                    insight.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums">
                  {flashcardIndex + 1} / {data.flashcards.length}
                </span>
              </div>

              <div
                className="perspective-1000 w-full cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Flip flashcard"
                onClick={() => setIsFlipped((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsFlipped((prev) => !prev);
                  }
                }}
              >
                <div className={`flip-card-inner ${isFlipped ? 'is-flipped' : ''}`}>
                  <div className="flip-card-face rounded-md bg-light-surface border border-light-outline-variant p-gutter-lg flex flex-col justify-between shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                        {activeCard.tag}
                      </span>
                      <span className="inline-flex items-center gap-1 text-royal-blue font-label text-label-sm">
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Click to reveal insight
                      </span>
                    </div>
                    <p className="font-headline text-headline-md text-light-on-surface text-balance my-gutter-md">
                      {activeCard.front}
                    </p>
                    <div className="font-mono text-mono-sm text-light-outline">
                      GCC FSI Field Note
                    </div>
                  </div>

                  <div className="flip-card-face flip-card-back rounded-md bg-light-primary text-light-on-primary p-gutter-lg flex flex-col justify-between shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                        CONSULTING GOTCHA &amp; GCP PLAY
                      </span>
                      <span className="inline-flex items-center gap-1 font-label text-label-sm opacity-90">
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Click to flip back
                      </span>
                    </div>
                    <p className="font-body text-body-lg my-gutter-md text-pretty">
                      {activeCard.back}
                    </p>
                    <div className="font-mono text-mono-sm opacity-90">{activeCard.gcp}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFlashcardIndex(
                      (prev) => (prev - 1 + data.flashcards.length) % data.flashcards.length,
                    );
                    setIsFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-md text-light-on-surface transition-colors duration-state-change"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Previous Card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlashcardIndex((prev) => (prev + 1) % data.flashcards.length);
                    setIsFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-light-primary-container text-light-on-primary hover:bg-light-primary font-label text-label-md transition-colors duration-state-change"
                >
                  Next Card
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* TOOL PANEL 3: Quick Knowledge Check */}
          {currentTool === 'quiz' && (
            <div role="tabpanel" className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Scenario-Based Knowledge Check
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Select an option to receive instant compliance &amp; architectural rationale.
                  </p>
                </div>
                <span
                  data-testid="quiz-score-pill"
                  className="px-3 py-1 rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-mono text-mono-sm tabular-nums"
                >
                  Score: {correctCount} / {data.quiz.length}
                </span>
              </div>

              <div className="flex flex-col gap-gutter-md">
                {data.quiz.map((item, qIdx) => {
                  const picked = savedQuiz[qIdx];
                  const answered = typeof picked === 'number';
                  const isRight = picked === item.correct;

                  return (
                    <div
                      key={item.q}
                      className="p-gutter-md rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-gutter-sm"
                    >
                      <div className="font-title text-title-md text-light-on-surface">
                        {qIdx + 1}. {item.q}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {item.options.map((opt, oIdx) => {
                          let cls =
                            'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:border-royal-blue';
                          if (answered) {
                            if (oIdx === item.correct) {
                              cls =
                                'bg-light-tertiary-container border-emerald-signal text-light-on-tertiary-container';
                            } else if (oIdx === picked) {
                              cls =
                                'bg-light-error-container border-light-error text-light-on-error-container';
                            }
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setQuizAnswers((prev) => ({
                                  ...prev,
                                  [currentPillar]: {
                                    ...(prev[currentPillar] ?? {}),
                                    [qIdx]: oIdx,
                                  },
                                }))
                              }
                              className={`w-full text-left px-3 py-2 rounded border font-body text-body-md transition-colors duration-state-change ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {answered && (
                        <div
                          className={`mt-2 p-2.5 rounded font-body text-body-sm ${
                            isRight
                              ? 'bg-light-tertiary-container text-light-on-tertiary-container'
                              : 'bg-light-error-container text-light-on-error-container'
                          }`}
                        >
                          <strong>{isRight ? 'Correct:' : 'Incorrect:'}</strong> {item.rationale}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
