import { memo, useId, useRef, useState, type Ref } from 'react';
import { ArrowLeft, Camera, ChevronLeft, ChevronRight, Clapperboard, Eye, EyeOff, Pause, Play, SlidersHorizontal } from 'lucide-react';
import { PlanetIcon } from './PlanetIcon';

export type CinematicShotStyle = 'AUTO' | 'ORBIT_SWEEP' | 'LOW_CRESCENT' | 'HORIZON_FLYBY' | 'RING_GLIDE' | 'ECLIPSE_REVEAL' | 'VERTIGO_PULL' | 'SOLAR_PANORAMA' | 'EARTH_MOON';
export type CinematicGrade = 'IMAX' | 'NOIR' | 'GOLDEN' | 'SCIFI';
export type CinematicPace = 'slow' | 'normal' | 'dynamic';
export type CinematicQuality = 'ADAPTIVE' | 'STUDIO' | 'FIDELITY';
export type CinematicAspect = '2.39:1' | '16:9' | '1:1' | '9:16';
export type CinematicCaptureHeight = 1080 | 1440 | 2160;

export interface CinematicStudioProps {
  bodyId: string;
  bodyName: string;
  /** Actual currently composed shot label, not merely AUTO. */
  title: string;
  subtitle?: string;
  titleVisible?: boolean;
  titleKey?: number | string;
  /** 1-based current chapter, and total chapters. */
  shotIndex: number;
  shotCount: number;
  style: CinematicShotStyle;
  grade: CinematicGrade;
  pace: CinematicPace;
  paused: boolean;
  visible: boolean;
  progressRef?: Ref<HTMLDivElement>;
  /** Optional normalized progress value if the sequencer exposes it. */
  progress?: number;
  quality?: CinematicQuality;
  adaptive?: boolean;
  resolution?: string;
  fps?: string | number;
  /** Display-ready actual telemetry; avoids React updates every frame. */
  telemetryRef?: Ref<HTMLSpanElement>;
  fpsRef?: Ref<HTMLSpanElement>;
  aspect?: CinematicAspect;
  aspectOptions?: readonly CinematicAspect[];
  clean?: boolean;
  onStyle: (style: CinematicShotStyle) => void;
  onGrade: (grade: CinematicGrade) => void;
  onPace: (pace: CinematicPace) => void;
  onPause: () => void;
  onNext: (direction: 1 | -1) => void;
  onExit: () => void;
  onQuality?: (quality: CinematicQuality) => void;
  onAspect?: (aspect: CinematicAspect) => void;
  onToggleClean?: () => void;
  onCapture?: (height: CinematicCaptureHeight) => void;
  captureBusy?: boolean;
  captureStatus?: string;
}

const SHOTS: readonly [CinematicShotStyle, string][] = [
  ['AUTO', 'Diretor automático'], ['ORBIT_SWEEP', 'Dolly orbital'], ['LOW_CRESCENT', 'Crepúsculo'],
  ['HORIZON_FLYBY', 'Voo rasante'], ['RING_GLIDE', 'Travessia dos anéis'], ['ECLIPSE_REVEAL', 'Eclipse'],
  ['VERTIGO_PULL', 'Vertigo / dolly-zoom'], ['SOLAR_PANORAMA', 'Panorama solar'], ['EARTH_MOON', 'Terra e Lua']
];
const GRADES: readonly [CinematicGrade, string][] = [['IMAX', 'IMAX'], ['GOLDEN', 'Ouro'], ['SCIFI', 'Frio'], ['NOIR', 'Noir']];
const PACES: readonly [CinematicPace, string][] = [['slow', 'Lento'], ['normal', 'Normal'], ['dynamic', 'Rápido']];
const QUALITIES: readonly [CinematicQuality, string, string][] = [
  ['ADAPTIVE', 'Adaptativo', 'Alvo 30 FPS, ajuste de resolução dinâmico'],
  ['STUDIO', 'Estúdio', 'Alvo 24 FPS, mais resolução quando possível'],
  ['FIDELITY', 'Fidelidade', 'Resolução fixa, limitada à segurança do dispositivo']
];
const DEFAULT_ASPECTS: readonly CinematicAspect[] = ['2.39:1', '16:9', '1:1', '9:16'];

function getFiniteChapter(index: number, count: number) {
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
  const safeIndex = Number.isFinite(index) ? Math.min(safeCount, Math.max(1, Math.floor(index))) : 1;
  return { index: safeIndex, count: safeCount };
}

function formatFps(fps: string | number | undefined) {
  if (typeof fps === 'number') return Number.isFinite(fps) && fps >= 0 ? `${Math.round(fps)} FPS` : '';
  return fps || '';
}

function ChoiceSet<T extends string>({label, options, value, onChange}: {
  label: string; options: readonly [T, string][]; value: T; onChange: (value: T) => void;
}) {
  return (
    <fieldset className="cinema-studio__choices">
      <legend>{label}</legend>
      <div>{options.map(([key, caption]) => (
        <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>{caption}</button>
      ))}</div>
    </fieldset>
  );
}

/** Camera-director overlay. Timing, shot composition and render settings remain
 * authoritative in the scene; the studio never invents a resolution or FPS.
 */
export const CinematicStudio = memo(function CinematicStudio({
  bodyId, bodyName, title, subtitle, titleVisible = false, titleKey,
  shotIndex, shotCount, style, grade, pace, paused, visible,
  progressRef, progress, quality, adaptive, resolution, fps, telemetryRef, fpsRef,
  aspect = '2.39:1', aspectOptions = DEFAULT_ASPECTS, clean = false,
  onStyle, onGrade, onPace, onPause, onNext, onExit, onQuality, onAspect, onToggleClean,
  onCapture, captureBusy = false, captureStatus
}: CinematicStudioProps) {
  const [captureHeight, setCaptureHeight] = useState<CinematicCaptureHeight>(1080);
  const [openPanel, setOpenPanel] = useState<'direction'|'capture'|null>(null);
  const panelId = useId();
  const directionToggleRef = useRef<HTMLButtonElement>(null);
  const captureToggleRef = useRef<HTMLButtonElement>(null);
  const chapter = getFiniteChapter(shotIndex, shotCount);
  const rawProgress = typeof progress === 'number' && Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : undefined;
  const qualityLabel = quality && QUALITIES.find(([key]) => key === quality)?.[1];
  const fpsText = formatFps(fps);
  const auto = style === 'AUTO';
  const modeText = auto ? (paused ? 'Pausado' : 'Automático') : 'Manual';

  return (
    <section className="cinema-studio" aria-label="Estúdio cinematográfico" hidden={!visible} data-clean={clean}
      onKeyDown={event => {
        if (event.key === 'Escape' && openPanel) {
          event.preventDefault();
          event.stopPropagation();
          (openPanel === 'direction' ? directionToggleRef : captureToggleRef).current?.focus();
          setOpenPanel(null);
        }
      }}>
      {clean && onToggleClean && (
        <button className="cinema-studio__restore" type="button" onClick={onToggleClean}><Eye size={15} aria-hidden="true"/> Mostrar estúdio</button>
      )}

      <div className="cinema-studio__title-card" data-visible={titleVisible && !clean} hidden={clean} aria-hidden={!titleVisible || clean} key={titleKey}>
        <span className="cinema-studio__chapter-kicker">Capítulo {String(chapter.index).padStart(2, '0')} / {String(chapter.count).padStart(2, '0')}</span>
        <h2>{bodyName}</h2>
        <p>{title}</p>
        {subtitle && <span className="cinema-studio__subtitle">{subtitle}</span>}
      </div>

      <div id="cinematic-director-bar" className="cinema-studio__director" hidden={clean}>
        <div className="cinema-studio__progress" role={rawProgress === undefined ? undefined : 'progressbar'} aria-hidden={rawProgress === undefined ? true : undefined}
          aria-label={rawProgress === undefined ? undefined : 'Progresso da tomada'} aria-valuemin={rawProgress === undefined ? undefined : 0} aria-valuemax={rawProgress === undefined ? undefined : 100}
          aria-valuenow={rawProgress === undefined ? undefined : Math.round(rawProgress * 100)}>
          <div ref={progressRef} style={{ width: rawProgress === undefined ? '0%' : `${rawProgress * 100}%` }}/>
        </div>
        <div className="cinema-studio__bar">
          <div className="cinema-studio__subject">
            <PlanetIcon id={bodyId} size={31} />
            <div className="cinema-studio__subject-copy">
              <span className="cinema-studio__eyebrow">Estúdio / {aspect} <span aria-hidden="true">·</span> {String(chapter.index).padStart(2,'0')}/{String(chapter.count).padStart(2,'0')}</span>
              <span className="cinema-studio__body">{bodyName}</span>
              <span className="cinema-studio__shot" title={title}>{title}</span>
            </div>
          </div>

          <div className="cinema-studio__render" aria-label="Qualidade de renderização">
            {qualityLabel && <div className="cinema-studio__render-mode"><Clapperboard aria-hidden="true" size={13}/>{qualityLabel}</div>}
            {telemetryRef ? (
              <span ref={telemetryRef} className="cinema-studio__telemetry" aria-label="Telemetria gráfica atual"/>
            ) : (
              <div className="cinema-studio__telemetry">
                {resolution && <span>{resolution}</span>}
                {resolution && (fpsText || fpsRef) && <span aria-hidden="true">·</span>}
                {fpsText && <span>{fpsText}</span>}
                {fpsRef && <span ref={fpsRef} aria-label="FPS atual"/>}
              </div>
            )}
            {adaptive !== undefined && <span className="cinema-studio__adaptive">{adaptive ? 'Resolução dinâmica' : 'Resolução fixa'}</span>}
          </div>

          <div className="cinema-studio__transport" role="group" aria-label="Direção da sequência">
            <span className="cinema-studio__mode" data-paused={paused} title={auto ? 'Diretor automático' : 'Tomada escolhida manualmente'}><i aria-hidden="true"/>{modeText}</span>
            <button type="button" onClick={() => onNext(-1)} className="cinema-studio__icon-button" aria-label="Tomada anterior" title="Tomada anterior [←]"><ChevronLeft size={19} aria-hidden="true"/></button>
            <button type="button" onClick={onPause} className="cinema-studio__icon-button cinema-studio__pause" aria-label={paused ? 'Retomar tomada' : 'Pausar tomada'} title={paused ? 'Retomar tomada [Espaço]' : 'Pausar tomada [Espaço]'}>
              {paused ? <Play size={17} aria-hidden="true"/> : <Pause size={17} aria-hidden="true"/>}
            </button>
            <button type="button" onClick={() => onNext(1)} className="cinema-studio__icon-button" aria-label="Próxima tomada" title="Próxima tomada [→]"><ChevronRight size={19} aria-hidden="true"/></button>
          </div>

          <div className="cinema-studio__actions">
            <div className="cinema-studio__details">
              <button ref={directionToggleRef} type="button" className="cinema-studio__button" aria-label="Direção cinematográfica" aria-expanded={openPanel === 'direction'} aria-controls={panelId + '-direction'} onClick={() => setOpenPanel(value => value === 'direction' ? null : 'direction')}><SlidersHorizontal size={15} aria-hidden="true"/><span>Direção</span></button>
              <div id={panelId + '-direction'} className="cinema-studio__panel cinema-studio__panel--direction" hidden={openPanel !== 'direction'}>
                <label className="cinema-studio__label">Tomada / composição
                  <select value={style} onChange={event => onStyle(event.currentTarget.value as CinematicShotStyle)}>
                    {SHOTS.map(([key, caption]) => <option key={key} value={key}>{caption}</option>)}
                  </select>
                </label>
                <ChoiceSet label="Graduação de cor" options={GRADES} value={grade} onChange={onGrade}/>
                <ChoiceSet label="Ritmo de montagem" options={PACES} value={pace} onChange={onPace}/>
                {quality && onQuality && (
                  <fieldset className="cinema-studio__choices cinema-studio__quality">
                    <legend>Qualidade de imagem</legend>
                    <div>{QUALITIES.map(([key, caption, detail]) => (
                      <button key={key} type="button" aria-pressed={key === quality} onClick={() => onQuality(key)} title={detail}>
                        <strong>{caption}</strong><span>{detail}</span>
                      </button>
                    ))}</div>
                  </fieldset>
                )}
                {onAspect && <ChoiceSet label="Enquadramento" value={aspect} options={aspectOptions.map(value => [value, value] as [CinematicAspect, string])} onChange={onAspect}/>}
                <p className="cinema-studio__note">A qualidade efetiva depende do dispositivo. As opções preservam os limites de renderização.</p>
              </div>
            </div>

            {onCapture && (
              <div className="cinema-studio__details">
                <button ref={captureToggleRef} type="button" className="cinema-studio__button" aria-label="Exportar quadro PNG" aria-expanded={openPanel === 'capture'} aria-controls={panelId + '-capture'} onClick={() => setOpenPanel(value => value === 'capture' ? null : 'capture')}><Camera size={15} aria-hidden="true"/><span>PNG</span></button>
                <div id={panelId + '-capture'} className="cinema-studio__panel cinema-studio__panel--capture" hidden={openPanel !== 'capture'}>
                  <label className="cinema-studio__label">Altura de saída
                    <select value={captureHeight} onChange={event => setCaptureHeight(Number(event.currentTarget.value) as CinematicCaptureHeight)}>
                      <option value={1080}>1080p</option><option value={1440}>1440p</option><option value={2160}>2160p (altura)</option>
                    </select>
                  </label>
                  <p className="cinema-studio__note">Exporta o quadro renderizado. A dimensão solicitada é limitada pelo hardware e enquadramento.</p>
                  <button type="button" className="cinema-studio__button cinema-studio__capture-button" disabled={captureBusy} onClick={() => onCapture(captureHeight)}>
                    <Camera size={16} aria-hidden="true"/>{captureBusy ? 'Renderizando…' : 'Capturar PNG'}
                  </button>
                  {captureStatus && <p role="status" className="cinema-studio__note">{captureStatus}</p>}
                </div>
              </div>
            )}
            {onToggleClean && <button type="button" className="cinema-studio__button" onClick={() => { setOpenPanel(null); onToggleClean(); }} aria-label="Ocultar o estúdio" title="Ocultar o estúdio"><EyeOff size={15} aria-hidden="true"/><span>Limpar</span></button>}
            <button type="button" className="cinema-studio__button cinema-studio__exit" aria-label="Sair do modo cinematográfico" title="Sair [Esc]" onClick={onExit}><ArrowLeft size={16} aria-hidden="true"/><span>Sair</span></button>
          </div>
        </div>
      </div>
    </section>
  );
});
