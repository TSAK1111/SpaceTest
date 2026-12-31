import { memo, type ReactNode, type RefObject } from 'react';
import {
  ArrowLeft, Camera, ChevronRight, Compass, Droplets, EyeOff, Footprints,
  MapPin, Mountain, Mouse, Navigation, RotateCcw, Signal, SlidersHorizontal, Sun, ChevronDown
} from 'lucide-react';
import type { GraphicsQuality } from '../utils/renderQuality';

type ReadoutRef = RefObject<HTMLSpanElement | null>;
export interface ExpeditionTelemetryRefs {
  compass?: ReadoutRef;
  stats?: ReadoutRef;
  base?: ReadoutRef;
  phase?: ReadoutRef;
  elevation?: ReadoutRef;
  objective?: ReadoutRef;
  waypointDistance?: ReadoutRef;
  waypointBearing?: ReadoutRef;
  waypointProgress?: ReadoutRef;
  water?: ReadoutRef;
  stamina?: ReadoutRef;
  stance?: ReadoutRef;
}

export interface ExpeditionWaypoint {
  name: string;
  description?: string;
  count: number;
  total: number;
}

export interface ExpeditionHUDProps {
  location: string;
  biome?: string;
  touch: boolean;
  quality: GraphicsQuality;
  adaptive: boolean;
  telemetryRefs?: ExpeditionTelemetryRefs;
  waypoint?: ExpeditionWaypoint;
  onExit: () => void;
  onNextWaypoint?: () => void;
  onReset?: () => void;
  onPhoto?: () => void;
  onToggleClean?: () => void;
  sensitivity: number;
  onSensitivityChange: (value: number) => void;
  motion: number;
  onMotionChange: (value: number) => void;
  onPointerLock?: () => void;
  pointerLocked?: boolean;
  /** Existing camera/environment toolbar; left edition-specific controls aren't duplicated. */
  children?: ReactNode;
}

const QUALITY_LABELS: Record<GraphicsQuality, string> = {
  LOW: 'Baixa', MEDIUM: 'Média', HIGH: 'Alta', ULTRA: 'Ultra'
};

interface ReadoutProps {
  spanRef?: ReadoutRef;
  label: string;
  icon?: ReactNode;
  className?: string;
  prefix?: string;
}

/** Ref-backed readouts let the scene update text without re-rendering
 * the dashboard, and don't display made-up values before the first sample. */
function Readout({ spanRef, label, icon, className, prefix }: ReadoutProps) {
  if (!spanRef) return null;
  return (
    <div className={`expedition-hud__readout ${className ?? ''}`} aria-label={label} title={label}>
      {icon && <i aria-hidden="true">{icon}</i>}
      {prefix && <span className="expedition-hud__readout-label">{prefix}</span>}
      <span className="expedition-hud__telemetry-value" ref={spanRef} />
    </div>
  );
}

function clampSlider(value: number, min: number, max: number, fallback: number) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function formatWaypointCount(waypoint: ExpeditionWaypoint) {
  if (!Number.isFinite(waypoint.total) || waypoint.total < 1 || !Number.isFinite(waypoint.count)) return '';
  return `${Math.max(0, Math.min(Math.floor(waypoint.total), Math.floor(waypoint.count)))}/${Math.floor(waypoint.total)}`;
}

/**
 * Earth-only expedition UI. It fits in the first normal-flow child of the
 * existing surface HUD, leaving the planet dock and analog controls as siblings.
 * All telemetry is display-ready text written by the simulation; no speculative
 * GPS coordinates, elevations, heading, health or objectives are manufactured.
 */
export const ExpeditionHUD = memo(function ExpeditionHUD({
  location, biome, touch, quality, adaptive, telemetryRefs = {}, waypoint,
  onExit, onNextWaypoint, onReset, onPhoto, onToggleClean,
  sensitivity, onSensitivityChange, motion, onMotionChange,
  onPointerLock, pointerLocked = false, children
}: ExpeditionHUDProps) {
  const sens = clampSlider(sensitivity, .5, 2, 1);
  const motionAmount = clampSlider(motion, 0, 1, 1);
  const waypointCount = waypoint ? formatWaypointCount(waypoint) : '';
  const routeComplete = !!waypoint && Number.isFinite(waypoint.total) && waypoint.total > 0 && waypoint.count >= waypoint.total;

  return (
    <section className="expedition-hud" aria-label="Expedição terrestre" data-touch={touch}>
      <div className="expedition-hud__reticle" aria-hidden="true"><span/><span/><span/><span/><i/></div>

      <div className="expedition-hud__top">
        <div className="expedition-hud__mission">
          <header className="expedition-hud__identity">
            <div className="expedition-hud__identity-main">
              <svg className="expedition-hud__field-mark" width="31" height="36" viewBox="0 0 32 38" aria-hidden="true">
                <circle cx="16" cy="15" r="10.5" fill="none" stroke="currentColor" strokeWidth=".65" />
                <circle cx="16" cy="15" r="13.5" fill="none" stroke="currentColor" strokeWidth=".45" strokeDasharray="1 3.3" />
                <path d="M3 27 12 15.5 16 21 22 12.5 29 27M6 29h20M11 32h10" fill="none" stroke="currentColor" strokeWidth=".8" strokeLinejoin="round" strokeLinecap="round" />
                <circle cx="16" cy="5" r="1.15" fill="currentColor" />
              </svg>
              <div>
                <span className="expedition-hud__eyebrow">Caderno de campo / Terra</span>
                <h2>{location || 'Terra'}</h2>
                {biome && <p className="expedition-hud__biome"><Mountain size={12} strokeWidth={1.8} aria-hidden="true" /> {biome}</p>}
              </div>
            </div>
            <div className="expedition-hud__heading">
              <Readout spanRef={telemetryRefs.compass} label="Direção atual" icon={<Compass size={19} strokeWidth={1.6}/>} className="expedition-hud__heading-value" />
              <span className="expedition-hud__edition" aria-hidden="true">EXPEDIÇÃO</span>
            </div>
          </header>

          <div className="expedition-hud__status" role="group" aria-label="Estado da caminhada">
            <Readout spanRef={telemetryRefs.stance} label="Postura e movimento" />
            <Readout spanRef={telemetryRefs.stamina} label="Fôlego" prefix="Fôlego" />
            <Readout spanRef={telemetryRefs.water} label="Estado na água" icon={<Droplets size={13} strokeWidth={1.55}/>} className="expedition-hud__readout--water" />
          </div>

          {waypoint && (
            <section className="expedition-hud__waypoint" aria-label="Rota de exploração">
              <div className="expedition-hud__waypoint-title">
                <span className="expedition-hud__waypoint-mark"><Navigation size={15} strokeWidth={1.55} aria-hidden="true" /></span>
                <div>
                  <span className="expedition-hud__eyebrow">{routeComplete ? 'Expedição concluída' : 'Próximo marco'}{waypointCount && ` · Visitados ${waypointCount}`}</span>
                  <h3>{waypoint.name}</h3>
                </div>
                {onNextWaypoint && !routeComplete && <button type="button" onClick={onNextWaypoint} title="Selecionar próximo marco" aria-label="Selecionar próximo marco" className="expedition-hud__icon-action"><ChevronRight size={19} aria-hidden="true"/></button>}
              </div>
              <div className="expedition-hud__waypoint-readouts">
                <Readout spanRef={telemetryRefs.waypointDistance} label="Distância ao marco" icon={<MapPin size={13} strokeWidth={1.7}/>} />
                <Readout spanRef={telemetryRefs.waypointBearing} label="Direção do marco" icon={<Compass size={13} strokeWidth={1.7}/>} />
                {!waypointCount && <Readout spanRef={telemetryRefs.waypointProgress} label="Progresso da rota" />}
              </div>
            </section>
          )}
          <details className="expedition-hud__field-details">
            <summary><span>Dados de campo</span><ChevronDown size={12} aria-hidden="true"/></summary>
            <div className="expedition-hud__field-content">
              {waypoint?.description && <p className="expedition-hud__description">{waypoint.description}</p>}
              <div className="expedition-hud__telemetry" role="group" aria-label="Telemetria da exploração">
                <Readout spanRef={telemetryRefs.phase} label="Fase do dia" icon={<Sun size={13} strokeWidth={1.55}/>} />
                <Readout spanRef={telemetryRefs.elevation} label="Elevação do Sol" />
                <Readout spanRef={telemetryRefs.stats} label="Altura local, velocidade e percurso" icon={<Footprints size={13} strokeWidth={1.55}/>} className="expedition-hud__readout--wide" />
                <Readout spanRef={telemetryRefs.base} label="Distância da base" icon={<MapPin size={13} strokeWidth={1.55}/>} />
                <Readout spanRef={telemetryRefs.objective} label="Objetivo atual" />
                <div className="expedition-hud__quality" title={adaptive ? 'Resolução adaptativa' : 'Resolução fixa'}>
                  <Signal aria-hidden="true" size={12}/><span>{QUALITY_LABELS[quality]}</span><small>{adaptive ? 'AUTO' : 'FIXA'}</small>
                </div>
              </div>
            </div>
          </details>
        </div>

        <aside className="expedition-hud__controls" aria-label="Controles de exploração">
          {children && <div className="expedition-hud__existing-controls">{children}</div>}
          <div className="expedition-hud__actions">
            {onPointerLock && !touch && (
              <button type="button" onClick={onPointerLock} className="expedition-hud__action" aria-pressed={pointerLocked} aria-label={pointerLocked ? 'Soltar mouse' : 'Ativar visão FPS'} title="Alternar visão FPS [V]">
                <Mouse size={15} strokeWidth={1.8} aria-hidden="true"/><span>{pointerLocked ? 'Soltar' : 'Visão FPS'}</span>
              </button>
            )}
            {onPhoto && <button type="button" onClick={onPhoto} className="expedition-hud__action" aria-label="Modo foto" title="Modo foto"><Camera size={15} aria-hidden="true"/><span>Foto</span></button>}
            {onToggleClean && <button type="button" onClick={onToggleClean} className="expedition-hud__action" aria-label="Ocultar interface" title="Ocultar interface"><EyeOff size={15} aria-hidden="true"/><span>Limpar tela</span></button>}
            {onReset && <button type="button" onClick={onReset} className="expedition-hud__action" aria-label="Voltar à base" title="Voltar à base"><RotateCcw size={14} aria-hidden="true"/><span>Base</span></button>}
            <details className="expedition-hud__settings">
              <summary className="expedition-hud__action" aria-label="Configurar controles" title="Configurar controles">
                <SlidersHorizontal size={15} aria-hidden="true"/><span>Controles</span>
              </summary>
              <div className="expedition-hud__preferences">
                <div className="expedition-hud__setting">
                  <label>
                    <span>Sensibilidade <output>{sens.toFixed(1)}×</output></span>
                    <input type="range" min={.5} max={2} step={.1} value={sens} onChange={event => onSensitivityChange(Number(event.currentTarget.value))}/>
                  </label>
                  <p>Ajuste a velocidade de giro da câmera.</p>
                </div>
                <div className="expedition-hud__setting">
                  <label>
                    <span>Movimento da câmera <output>{Math.round(motionAmount * 100)}%</output></span>
                    <input type="range" min={0} max={1} step={.1} value={motionAmount} onChange={event => onMotionChange(Number(event.currentTarget.value))}/>
                  </label>
                  <p>Reduza a oscilação para maior conforto visual.</p>
                </div>
              </div>
            </details>
            <button type="button" className="expedition-hud__action expedition-hud__action--exit" onClick={onExit} aria-label="Voltar ao sistema solar" title="Voltar ao sistema solar"><ArrowLeft size={16} aria-hidden="true"/><span>Sistema solar</span></button>
          </div>
        </aside>
      </div>

      <div className="expedition-hud__bottom">
        <div className="expedition-hud__hints" aria-label="Comandos de navegação">
          {touch ? (
            <><span>Joystick <b>mover</b></span><span>Arraste <b>olhar</b></span><span>Pinça <b>zoom</b></span><span><b>Correr · Pular · Agachar</b></span></>
          ) : (
            <><span><kbd>WASD</kbd> andar</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espaço</kbd> pular</span><span><kbd>C</kbd> agachar</span><span><kbd>V</kbd> visão FPS</span><span><kbd>R</kbd> base</span><span><kbd>Esc</kbd> sair</span></>
          )}
        </div>
      </div>
    </section>
  );
});
