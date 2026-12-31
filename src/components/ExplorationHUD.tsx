import { memo, type Ref } from 'react';
import { Compass, Crosshair, Orbit, Ruler, Signal } from 'lucide-react';
import type { GraphicsQuality } from '../utils/renderQuality';

export interface ExplorationHUDProps {
  /** Mount inline inside the existing orbital top bar, or replace the surface hint row. */
  variant?: 'orbit' | 'surface';
  target: string;
  mode: string;
  simulationSpeed?: number;
  paused?: boolean;
  quality: GraphicsQuality;
  adaptive: boolean;
  site?: string;
  touch?: boolean;
  explorationMode?: 'walk' | 'hover' | 'observatory';
  /** Physical diameter supplied by the astronomical body dataset, not the scene mesh scale. */
  bodyDiameter?: string;
  /** Optional measured scene framing as display-ready text. This is not a real astronomical distance. */
  scaleTelemetry?: string;
  scaleTelemetryRef?: Ref<HTMLSpanElement>;
}

const QUALITY_LABELS: Record<GraphicsQuality, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Alta',
  ULTRA: 'Ultra'
};

const CAMERA_MODE_LABELS: Record<string, string> = {
  ORBITAL: 'Órbita',
  FREE: 'Voo livre',
  CHASE: 'Acompanhamento',
  TOP: 'Vista superior',
  SIDE: 'Vista lateral',
  ECLIPSE: 'Eclipse',
  POLE: 'Vista polar',
  RINGS: 'Anéis',
  DRONE: 'Voo rasante',
  SYSTEM: 'Sistema',
  TOUR: 'Tour'
};

const CAMERA_HINTS: Record<string, [string, string]> = {
  ORBITAL: ['Arraste para orbitar · Scroll para zoom', 'Arraste para orbitar · Pinça para zoom'],
  FREE: ['WASD para voar · Espaço/C para subir/descer · Shift turbo', 'Arraste para orientar a câmera'],
  CHASE: ['Acompanhe o astro · Ajuste a distância abaixo', 'Ajuste a distância abaixo'],
  TOP: ['Vista do plano orbital · Scroll para zoom', 'Vista do plano orbital · Pinça para zoom'],
  SIDE: ['Vista lateral do sistema · Scroll para zoom', 'Vista lateral do sistema · Pinça para zoom'],
  ECLIPSE: ['Alinhamento solar · Ajuste a posição abaixo', 'Alinhamento solar · Ajuste a posição abaixo'],
  POLE: ['Perspectiva polar · Escolha norte ou sul', 'Perspectiva polar · Escolha norte ou sul'],
  RINGS: ['Perspectiva equatorial e dos anéis', 'Perspectiva equatorial e dos anéis'],
  DRONE: ['Voo sobre o astro · Selecione o ritmo abaixo', 'Voo sobre o astro · Selecione o ritmo abaixo'],
  SYSTEM: ['Panorama · Explore os corpos no seletor', 'Panorama · Explore os corpos no seletor'],
  TOUR: ['Tour guiado pelo sistema solar', 'Tour guiado pelo sistema solar']
};

function QualityReadout({ quality, adaptive }: Pick<ExplorationHUDProps, 'quality' | 'adaptive'>) {
  return (
    <span className="mission-hud__quality" title={adaptive ? 'Resolução adaptativa ativa' : 'Resolução fixa'}>
      <Signal aria-hidden="true" size={12} strokeWidth={1.6} />
      <span>{QUALITY_LABELS[quality]}</span>
      <span className="mission-hud__quality-pill" aria-label={adaptive ? 'Adaptativa' : 'Fixa'}>
        {adaptive ? 'AUTO' : 'FIXA'}
      </span>
    </span>
  );
}

/**
 * Inline mission readouts. Intentionally passive: the existing simulation
 * buttons and live DOM-ref telemetry remain the authoritative controls.
 * No frame callbacks, layout measurements or timers are introduced here.
 */
export const ExplorationHUD = memo(function ExplorationHUD({
  variant = 'orbit', target, mode, simulationSpeed, paused = false, quality, adaptive, site, touch = false, explorationMode = 'walk',
  bodyDiameter, scaleTelemetry, scaleTelemetryRef
}: ExplorationHUDProps) {
  if (variant === 'surface') {

    const hovering = explorationMode !== 'walk';
    const heading = explorationMode === 'observatory' ? 'Observatório solar virtual' : hovering ? 'Sonda virtual · Sem solo sólido' : 'Exploração de superfície';
    return (
      <div className="mission-hud mission-hud--surface" role="group" aria-label="Orientação na superfície">
        <div className="mission-hud__navigation-reticle" aria-hidden="true">
          <span /><span /><span /><span />
          <i />
        </div>
        <div className="mission-hud__surface-location">
          <Compass aria-hidden="true" size={18} strokeWidth={1.5} />
          <div className="mission-hud__location-copy">
            <span className="mission-hud__kicker">{heading}</span>
            <strong>{target}{site ? ` · ${site}` : ''}</strong>
          </div>
          <QualityReadout quality={quality} adaptive={adaptive} />
        </div>
        <p className="mission-hud__surface-hints">
          {touch ? (
            <><span>Joystick <b>{hovering ? 'navegar' : 'andar'}</b></span><span>Arraste <b>olhar</b></span><span>Pinça <b>zoom</b></span><span><b>{hovering ? 'Subir / Descer' : 'Pular / Agachar'}</b></span></>
          ) : (
            <><span><kbd>WASD</kbd> {hovering ? 'navegar' : 'mover'}</span><span><kbd>Shift</kbd> {hovering ? 'turbo' : 'correr'}</span><span><kbd>Espaço</kbd> {hovering ? 'subir' : 'pular'}</span><span><kbd>C</kbd> {hovering ? 'descer' : 'agachar'}</span><span><kbd>V</kbd> visão FPS</span><span>Scroll zoom</span><span><kbd>R</kbd> base</span><span><kbd>Esc</kbd> sair</span></>
          )}
        </p>
      </div>
    );
  }

  const [desktopHint, touchHint] = CAMERA_HINTS[mode] ?? CAMERA_HINTS.ORBITAL;
  const speed = simulationSpeed === undefined || !Number.isFinite(simulationSpeed) ? 1 : simulationSpeed;
  const frozen = paused || speed === 0;
  const rate = frozen ? 'Pausa' : `${speed < 0 ? '−' : ''}${Math.abs(speed).toFixed(1)}×`;
  const modeLabel = CAMERA_MODE_LABELS[mode] ?? 'Observatório';
  const diameter = bodyDiameter?.trim();
  const hasVisualScale = !!(scaleTelemetryRef || scaleTelemetry?.trim());

  return (
    <div className="mission-hud mission-hud--orbit" role="group" aria-label="Estado da missão">
      <div className="mission-hud__headline">
        <Orbit size={17} strokeWidth={1.5} aria-hidden="true" className="mission-hud__orbit-icon" />
        <div className="mission-hud__identity">
          <span className="mission-hud__kicker">SpaceTest / <span className="mission-hud__mode" title="Modo de câmera atual">{modeLabel}</span></span>
          <span className="mission-hud__target" title={`Alvo: ${target}`}><Crosshair size={12} strokeWidth={1.6} aria-hidden="true" /><span className="mission-hud__target-name">{target}</span></span>
        </div>
        <span className="mission-hud__separator" aria-hidden="true" />
        <span className="mission-hud__rate" data-paused={frozen} title={frozen ? 'Tempo orbital pausado' : 'Velocidade orbital'}>
          <i aria-hidden="true" /><span>{rate}</span>
        </span>
        <QualityReadout quality={quality} adaptive={adaptive} />
      </div>
      {(diameter || hasVisualScale) && (
        <div className="mission-hud__scale" role="group" aria-label="Escala do alvo selecionado">
          {diameter && (
            <span className="mission-hud__diameter" title="Diâmetro físico de referência do astro; não o tamanho da malha 3D" aria-label={`Diâmetro físico: ${diameter}`}>
              <Ruler size={12} strokeWidth={1.6} aria-hidden="true"/>
              <span>Ø físico</span><strong>{diameter}</strong>
            </span>
          )}
          {hasVisualScale && (
            <span className="mission-hud__visual-scale" title="Medida de enquadramento da cena simulada; não distância astronômica física">
              <span className="mission-hud__visual-scale-label">Visual</span>
              <span ref={scaleTelemetryRef} className="mission-hud__visual-scale-value">{scaleTelemetry?.trim() || undefined}</span>
            </span>
          )}
        </div>
      )}
      <div className="mission-hud__interaction" aria-label="Comandos da câmera">
        <span className="mission-hud__desktop-hint">{desktopHint}</span>
        <span className="mission-hud__touch-hint">{touchHint}</span>
      </div>
    </div>
  );
});
