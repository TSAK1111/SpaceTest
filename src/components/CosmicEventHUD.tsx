import { memo, useEffect, useId, useRef } from 'react';
import { ArrowLeft, FastForward, RotateCcw } from 'lucide-react';

export interface CosmicEventPhase {
  /** A short, memorable title presented at this chapter. */
  title: string;
  label: string;
  /** Visual description of this fictional event. Keep it brief. */
  subtitle: string;
}

export const COSMIC_EVENT_PHASES: readonly CosmicEventPhase[] = [
  { label: 'Aproximação', title: 'O último horizonte', subtitle: 'Uma perturbação de origem desconhecida aproxima-se do Sol.' },
  { label: 'Instabilidade', title: 'A estrela em colapso', subtitle: 'O equilíbrio estelar se rompe em uma sequência dramatizada.' },
  { label: 'Impacto', title: 'A ruptura cósmica', subtitle: 'Uma descarga de energia inaugura a ruptura do cenário simulado.' },
  { label: 'Ondas', title: 'O eco da ruptura', subtitle: 'Frentes luminosas atravessam a paisagem estelar.' },
  { label: 'Nebulosa', title: 'A memória das estrelas', subtitle: 'Nuvens de matéria e poeira desenham novas estruturas.' },
  { label: 'Remanescente', title: 'Além do horizonte', subtitle: 'O centro do evento permanece envolto em uma singularidade imaginária.' },
  { label: 'Gênese', title: 'O primeiro sopro', subtitle: 'O espaço se expande novamente em uma reinterpretação fictícia.' },
  { label: 'Epílogo', title: 'Depois do silêncio', subtitle: 'O cenário se recompõe. A exploração está novamente disponível.' }
];

export interface CosmicEventHUDProps {
  /** Zero-based index in the provided phase list. */
  phase: number;
  /** Overall, normalized progress in [0, 1]; not chapter progress. */
  progress?: number;
  detail?: string;
  phases?: readonly CosmicEventPhase[];
  finished?: boolean;
  /** Provide only before the impact phase. */
  onSkip?: () => void;
  onExit: () => void;
  /** Provide when replay is available after completion. */
  onReplay?: () => void;
}

export function normalizeCosmicEventProgress(progress: number | undefined, phase: number, count: number, finished = false): number {
  if (finished) return 1;
  const maxPhase = Math.max(0, count - 1);
  const safePhase = Number.isFinite(phase) ? Math.max(0, Math.min(maxPhase, Math.floor(phase))) : 0;
  const fallback = count > 0 ? safePhase / count : 0;
  if (progress === undefined || !Number.isFinite(progress)) return fallback;
  return Math.max(0, Math.min(1, progress));
}

/** A nonmodal overlay: the canvas remains visible and cannot be blocked by
 * the full-screen layer. The controller owns timing, replay and restoration.
 */
export const CosmicEventHUD = memo(function CosmicEventHUD({
  phase, progress, detail, phases = COSMIC_EVENT_PHASES, finished = false, onSkip, onExit, onReplay
}: CosmicEventHUDProps) {
  const chapters = phases.length ? phases : COSMIC_EVENT_PHASES;
  const chapter = Number.isFinite(phase) ? Math.max(0, Math.min(chapters.length - 1, Math.floor(phase))) : 0;
  const current = chapters[chapter];
  const percentage = Math.round(normalizeCosmicEventProgress(progress, chapter, chapters.length, finished) * 100);
  const titleId = useId();
  const descriptionId = useId();
  const disclaimerId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  // Transfer focus into the new event view once, not on every title/progress
  // update. A keyboard or screen-reader user should not remain in hidden HUD.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="cosmic-event-hud" data-chapter={chapter} aria-labelledby={titleId} aria-describedby={disclaimerId}>
      <header className="cosmic-event-hud__top">
        <div className="cosmic-event-hud__brand">
          <span className="cosmic-event-hud__mark" aria-hidden="true"><i /><i /><i /></span>
          <div>
            <span className="cosmic-event-hud__eyebrow">SpaceTest / sequência cinematográfica</span>
            <p>Evento cosmológico</p>
          </div>
        </div>
        <span className="cosmic-event-hud__chapter">
          <span>CAPÍTULO</span> <strong>{String(chapter + 1).padStart(2, '0')}</strong>
          <span> / {String(chapters.length).padStart(2, '0')}</span>
        </span>
      </header>

      <footer className="cosmic-event-hud__bottom">
        <div className="cosmic-event-hud__copy">
          <div className="cosmic-event-hud__title-card" aria-live="polite">
            <span className="cosmic-event-hud__kicker">{current.label}</span>
            <h2 id={titleId} ref={heading} tabIndex={-1} aria-describedby={descriptionId}>{current.title}</h2>
            <p id={descriptionId}>{current.subtitle}</p>
          </div>
          {detail && <p className="cosmic-event-hud__detail">{detail}</p>}
          <p className="cosmic-event-hud__disclaimer" id={disclaimerId}>
            Ficção científica · Não representa a evolução real do Universo.
          </p>
        </div>

        <div className="cosmic-event-hud__transport">
          <div className="cosmic-event-hud__timeline">
            <ol className="cosmic-event-hud__chapters" aria-label="Capítulos da sequência">
              {chapters.map((item, index) => (
                <li key={item.label + index} data-state={index === chapter ? 'current' : index < chapter ? 'complete' : 'pending'} aria-current={index === chapter ? 'step' : undefined} title={item.label}>
                  <span aria-hidden="true" className="cosmic-event-hud__chapter-dot" />
                  <span className="cosmic-event-hud__chapter-label">{item.label}</span>
                </li>
              ))}
            </ol>
            <div className="cosmic-event-hud__progress" role="progressbar" aria-label="Progresso da sequência" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
              <span aria-hidden="true" style={{ width: `${percentage}%` }} />
            </div>
            <div className="cosmic-event-hud__progress-caption" aria-hidden="true">
              <span>{finished ? 'SEQUÊNCIA CONCLUÍDA' : 'SEQUÊNCIA EM CURSO'}</span>
              <span>{percentage}%</span>
            </div>
          </div>
          <div className="cosmic-event-hud__actions">
            {!finished && onSkip && (
              <button type="button" className="cosmic-event-hud__action" onClick={onSkip}>
                <FastForward size={16} aria-hidden="true" /> Pular introdução
              </button>
            )}
            {finished && onReplay && (
              <button type="button" className="cosmic-event-hud__action" onClick={onReplay}>
                <RotateCcw size={16} aria-hidden="true" /> Repetir sequência
              </button>
            )}
            <button type="button" className="cosmic-event-hud__action cosmic-event-hud__action--exit" onClick={onExit}>
              <ArrowLeft size={16} aria-hidden="true" /> {finished ? 'Voltar à exploração' : 'Encerrar sequência'}
            </button>
          </div>
        </div>
      </footer>
    </section>
  );
});
