import { memo, type ReactNode, type RefObject } from 'react';
import {
  ArrowLeft, Camera, ChevronRight, Compass, Droplets, EyeOff, Footprints,
  MapPin, Mountain, Mouse, Navigation, RotateCcw, Signal, SlidersHorizontal, Sun, ChevronDown, CloudSun, Video, MonitorCog
} from 'lucide-react';
import { ExpeditionInventory, type ExpeditionInventoryState } from './ExpeditionInventory';
export type { ExpeditionInventoryState } from './ExpeditionInventory';
import type { GraphicsQuality } from '../utils/renderQuality';
import { withEarthGraphicsPreset, type EarthDetail, type EarthGraphicsSettings } from '../utils/earthGraphics';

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
  wetness?: ReadoutRef;
}

export interface ExpeditionWaypoint {
  name: string;
  description?: string;
  count: number;
  total: number;
}

export type ExpeditionWeatherMode = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow' | 'auto';
export type ExpeditionViewMode = 'FIRST_PERSON' | 'REAR' | 'FRONT';

const WEATHER_LABELS: Record<ExpeditionWeatherMode, string> = {
  clear: 'Céu limpo',
  cloudy: 'Nublado',
  rain: 'Chuva',
  storm: 'Temporal',
  fog: 'Neblina',
  snow: 'Neve',
  auto: 'Automático'
};

const VIEW_LABELS: Record<ExpeditionViewMode, string> = {
  FIRST_PERSON: '1ª pessoa',
  REAR: 'Seguir (traseira)',
  FRONT: 'Frontal'
};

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
  weatherMode?: ExpeditionWeatherMode;
  onWeatherModeChange?: (mode: ExpeditionWeatherMode) => void;
  /** Actual weather reported by the scene, not an invented forecast. */
  activeWeather?: string;
  viewMode?: ExpeditionViewMode;
  onViewModeChange?: (view: ExpeditionViewMode) => void;
  inventory?: ExpeditionInventoryState;
  riding?: boolean;
  graphics?: EarthGraphicsSettings;
  onGraphicsChange?: (settings: EarthGraphicsSettings) => void;
  onGraphicsPreset?: (quality: GraphicsQuality) => void;
  /** Existing camera/environment toolbar; left edition-specific controls aren't duplicated. */
  children?: ReactNode;
}

const EARTH_PRESETS: readonly [GraphicsQuality,string][] = [
  ['LOW','Baixo'], ['MEDIUM','Médio'], ['HIGH','Alto'], ['ULTRA','Ultra']
];

const DETAIL_LABELS: Record<EarthDetail,string> = {
  low:'Baixo', medium:'Médio', high:'Alto'
};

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
  onPointerLock, pointerLocked = false,
  weatherMode, onWeatherModeChange, activeWeather, viewMode, onViewModeChange,
  graphics, onGraphicsChange, onGraphicsPreset, inventory, riding = false, children
}: ExpeditionHUDProps) {
  const sens = clampSlider(sensitivity, .5, 2, 1);
  const motionAmount = clampSlider(motion, 0, 1, 1);
  const waypointCount = waypoint ? formatWaypointCount(waypoint) : '';
  const routeComplete = !!waypoint && Number.isFinite(waypoint.total) && waypoint.total > 0 && waypoint.count >= waypoint.total;
  const hasPrimaryOptions = !!(weatherMode || viewMode || onWeatherModeChange || onViewModeChange);
  const weather = weatherMode ?? 'auto';
  const view = viewMode ?? 'FIRST_PERSON';
  const weatherNow = activeWeather?.trim();

  return (
    <section className="expedition-hud" aria-label="Expedição terrestre" data-touch={touch} data-view={view} data-riding={riding}>
      {view === 'FIRST_PERSON' && <div className="expedition-hud__reticle" aria-hidden="true"><span/><span/><span/><span/><i/></div>}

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
                <span className="expedition-hud__eyebrow">Terra · Exploração</span>
                <h2>{location || 'Terra'}</h2>
                {biome && <p className="expedition-hud__biome"><Mountain size={12} strokeWidth={1.8} aria-hidden="true" /> {biome}</p>}
              </div>
            </div>
            <div className="expedition-hud__heading">
              <Readout spanRef={telemetryRefs.compass} label="Direção atual" icon={<Compass size={19} strokeWidth={1.6}/>} className="expedition-hud__heading-value" />
              <span className="expedition-hud__edition" aria-hidden="true">NAVEGAÇÃO</span>
            </div>
          </header>

          <div className="expedition-hud__status" role="group" aria-label="Estado da caminhada">
            {weatherNow && <span className="expedition-hud__weather-now" title="Clima atual"><CloudSun size={13} aria-hidden="true"/><span>Agora: {weatherNow}</span></span>}
            <Readout spanRef={telemetryRefs.stance} label="Postura e movimento" />
            <Readout spanRef={telemetryRefs.stamina} label="Fôlego" prefix="Fôlego" />
            <Readout spanRef={telemetryRefs.water} label="Estado na água" icon={<Droplets size={13} strokeWidth={1.55}/>} className="expedition-hud__readout--water" />
            <Readout spanRef={telemetryRefs.wetness} label="Umidade da roupa" prefix="Umidade" />
          </div>

          {riding && <div className="expedition-hud__driving" aria-label="Comandos da lambreta"><strong>Lambretinha</strong><span>{touch ? "Setas: direção · Pedais: acelerar, ré e frear" : "W/S acelerar/frear · A/D direção · Espaço frear · E desmontar"}</span></div>}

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
          {inventory && <ExpeditionInventory state={inventory} touch={touch}/>}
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
          {hasPrimaryOptions && (
            <div className="expedition-hud__primary-options" role="group" aria-label="Clima e ponto de vista">
              {(weatherMode || onWeatherModeChange) && (
                <label className="expedition-hud__selector">
                  <span><CloudSun size={13} aria-hidden="true"/> Clima</span>
                  {onWeatherModeChange ? (
                    <select value={weather} onChange={event => onWeatherModeChange(event.currentTarget.value as ExpeditionWeatherMode)} aria-label="Configuração de clima">
                      {(Object.entries(WEATHER_LABELS) as [ExpeditionWeatherMode,string][]).map(([value,label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  ) : <strong>{WEATHER_LABELS[weather]}</strong>}
                </label>
              )}
              {(viewMode || onViewModeChange) && (
                <label className="expedition-hud__selector">
                  <span><Video size={13} aria-hidden="true"/> Câmera</span>
                  {onViewModeChange ? (
                    <select value={view} onChange={event => onViewModeChange(event.currentTarget.value as ExpeditionViewMode)} aria-label="Câmera da exploração" title="Alternar câmera [V]">
                      {(Object.entries(VIEW_LABELS) as [ExpeditionViewMode,string][]).map(([value,label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  ) : <strong>{VIEW_LABELS[view]}</strong>}
                </label>
              )}
              {children && (
                <details className="expedition-hud__environment" name="expedition-options">
                  <summary className="expedition-hud__action" aria-label="Ambiente e controles de toque" title="Horário, órbitas, zoom e toque">
                    <Sun size={15} aria-hidden="true"/><span>Ambiente</span><ChevronDown size={12} className="expedition-hud__environment-chevron" aria-hidden="true"/>
                  </summary>
                  <div className="expedition-hud__existing-controls" aria-label="Controles de ambiente">{children}</div>
                </details>
              )}
            </div>
          )}
          {!hasPrimaryOptions && children && <div className="expedition-hud__existing-controls">{children}</div>}
          <div className="expedition-hud__actions">
            {onPointerLock && !touch && (
              <button type="button" onClick={onPointerLock} className="expedition-hud__action" aria-pressed={pointerLocked}
                aria-label={pointerLocked ? 'Soltar mouse' : onViewModeChange ? 'Capturar mouse' : 'Ativar visão FPS'}
                title={onViewModeChange ? 'Alternar controle do mouse [F]' : 'Alternar visão FPS [V]'}>
                <Mouse size={15} strokeWidth={1.8} aria-hidden="true"/><span>{pointerLocked ? 'Soltar' : onViewModeChange ? 'Mouse' : 'Visão FPS'}</span>
              </button>
            )}
            {onPhoto && <button type="button" onClick={onPhoto} className="expedition-hud__action" aria-label="Modo foto" title="Modo foto"><Camera size={15} aria-hidden="true"/><span>Foto</span></button>}
            {onToggleClean && <button type="button" onClick={onToggleClean} className="expedition-hud__action" aria-label="Ocultar interface" title="Ocultar interface"><EyeOff size={15} aria-hidden="true"/><span>Limpar tela</span></button>}
            {onReset && <button type="button" onClick={onReset} className="expedition-hud__action" aria-label="Voltar à base" title="Voltar à base"><RotateCcw size={14} aria-hidden="true"/><span>Base</span></button>}
            <details className="expedition-hud__settings" name="expedition-options">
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
            {graphics && onGraphicsChange && (
              <details className="expedition-hud__graphics-settings" name="expedition-options">
                <summary className="expedition-hud__action expedition-hud__graphics-action" aria-label="Gráficos da Terra" title="Gráficos da Terra">
                  <MonitorCog size={15} aria-hidden="true"/><span>Gráficos</span>
                </summary>
                <div className="expedition-hud__preferences expedition-hud__graphics-panel" aria-label="Gráficos da Terra">
                  <fieldset>
                    <legend>Gráficos da Terra</legend>
                    <p className="expedition-hud__graphics-note">Configuração exclusiva da superfície terrestre. Os limites do dispositivo podem reduzir a qualidade efetiva.</p>
                    <div className="expedition-hud__presets" role="group" aria-label="Predefinição gráfica da Terra">
                      {EARTH_PRESETS.map(([value,label]) => (
                        <button type="button" key={value} aria-pressed={value===graphics.quality}
                          onClick={() => onGraphicsPreset ? onGraphicsPreset(value) : onGraphicsChange(withEarthGraphicsPreset(value,graphics))}
                        >{label}</button>
                      ))}
                    </div>
                    <label className="expedition-hud__graphics-option">
                      <span>Vegetação</span>
                      <select value={graphics.vegetation} aria-label="Detalhe da vegetação" onChange={event => onGraphicsChange({...graphics,vegetation:event.currentTarget.value as EarthDetail})}>
                        {(Object.entries(DETAIL_LABELS) as [EarthDetail,string][]).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                    <label className="expedition-hud__graphics-option">
                      <span>Efeitos do clima</span>
                      <select value={graphics.weather} aria-label="Detalhe dos efeitos do clima" onChange={event => onGraphicsChange({...graphics,weather:event.currentTarget.value as EarthDetail})}>
                        {(Object.entries(DETAIL_LABELS) as [EarthDetail,string][]).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </label>
                    <label className="expedition-hud__graphics-option expedition-hud__graphics-toggle">
                      <span>Sombras</span><input type="checkbox" checked={graphics.shadows} onChange={event => onGraphicsChange({...graphics,shadows:event.currentTarget.checked})}/>
                    </label>
                    <label className="expedition-hud__graphics-option expedition-hud__graphics-toggle">
                      <span>Resolução adaptativa</span><input type="checkbox" checked={graphics.adaptive} onChange={event => onGraphicsChange({...graphics,adaptive:event.currentTarget.checked})}/>
                    </label>
                  </fieldset>
                </div>
              </details>
            )}
            <button type="button" className="expedition-hud__action expedition-hud__action--exit" onClick={onExit} aria-label="Voltar ao sistema solar" title="Voltar ao sistema solar"><ArrowLeft size={16} aria-hidden="true"/><span>Sistema solar</span></button>
          </div>
        </aside>
      </div>

      <div className="expedition-hud__bottom">
        <div className="expedition-hud__hints" aria-label="Comandos de navegação">
          {riding ? (
            touch ? <><span>Setas <b>direção</b></span><span><b>Pedais · Desmontar</b></span></> : <><span><kbd>W/S</kbd> acelerar/frear</span><span><kbd>A/D</kbd> direção</span><span><kbd>Espaço</kbd> frear</span><span><kbd>E</kbd> desmontar</span><span><kbd>V</kbd> câmera</span><span><kbd>I</kbd> mochila</span><span><kbd>1–4</kbd> item</span><span><kbd>Q</kbd> usar</span></>
          ) : touch ? (
            <><span>Joystick <b>mover</b></span><span>Arraste <b>olhar</b></span><span>Pinça <b>zoom</b></span><span><b>Correr · Pular · Agachar</b></span></>
          ) : (
            <><span><kbd>WASD</kbd> andar</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espaço</kbd> pular</span><span><kbd>C</kbd> agachar</span><span><kbd>V</kbd> {onViewModeChange ? 'câmera' : 'visão FPS'}</span>{onViewModeChange && <span><kbd>F</kbd> mouse</span>}{inventory && <><span><kbd>I</kbd> mochila</span><span><kbd>1–4</kbd> item</span><span><kbd>Q</kbd> usar</span><span><kbd>E</kbd> interagir</span></>}<span><kbd>R</kbd> base</span><span><kbd>Esc</kbd> sair</span></>
          )}
        </div>
      </div>
    </section>
  );
});
