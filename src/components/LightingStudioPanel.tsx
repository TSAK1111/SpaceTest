/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export interface StellarPreset {
  id: string;
  name: string;
  sub: string;
  temp: string;
  lightColor: number;
  tint: [number, number, number];
  coreColor: [number, number, number];
  rimColor: [number, number, number];
  coronaColor: number;
  granuleScale: number;
  turbulenceSpeed: number;
  spotCoverage: number;
  flareActivity: number;
  prominenceOpacity: number;
  coronaScale: number;
  streamerContrast: number;
  badge: string;
  swatch: string;
}

export const STELLAR_COLOR_PRESETS: StellarPreset[] = [
  {
    id: 'yellow',
    name: 'Solar Padrão',
    sub: 'Sol Realista • Classe G2V',
    temp: '5.778 K',
    lightColor: 0xfff6eb,
    tint: [1.0, 0.56, 0.09],
    coreColor: [1.0, 0.98, 0.90],
    rimColor: [1.0, 0.44, 0.06],
    coronaColor: 0xff8c1a,
    granuleScale: 1.0,
    turbulenceSpeed: 1.0,
    spotCoverage: 0.48,
    flareActivity: 0.92,
    prominenceOpacity: 0.48,
    coronaScale: 1.0,
    streamerContrast: 1.0,
    badge: 'G2V',
    swatch: '#fff4cc'
  },
  {
    id: 'white',
    name: 'Branco Radiante',
    sub: 'Sirius / Vega • Classe A0V',
    temp: '9.600 K',
    lightColor: 0xf4f9ff,
    tint: [0.84, 0.91, 1.0],
    coreColor: [0.99, 0.995, 1.0],
    rimColor: [0.68, 0.86, 1.0],
    coronaColor: 0xc8e4ff,
    granuleScale: 1.48,
    turbulenceSpeed: 1.35,
    spotCoverage: 0.06,
    flareActivity: 0.68,
    prominenceOpacity: 0.34,
    coronaScale: 1.06,
    streamerContrast: 0.85,
    badge: 'A0V',
    swatch: '#ffffff'
  },
  {
    id: 'amber',
    name: 'Anã Laranja',
    sub: 'Alpha Centauri B • Classe K5V',
    temp: '4.400 K',
    lightColor: 0xffc694,
    tint: [1.0, 0.39, 0.05],
    coreColor: [1.0, 0.86, 0.62],
    rimColor: [0.98, 0.24, 0.03],
    coronaColor: 0xff520d,
    granuleScale: 0.82,
    turbulenceSpeed: 0.86,
    spotCoverage: 0.68,
    flareActivity: 1.15,
    prominenceOpacity: 0.60,
    coronaScale: 1.03,
    streamerContrast: 1.25,
    badge: 'K5V',
    swatch: '#ffb366'
  },
  {
    id: 'blue',
    name: 'Supergigante Azul',
    sub: 'Rigel / Zeta Orionis • Classe O9',
    temp: '32.000 K',
    lightColor: 0xaed2ff,
    tint: [0.28, 0.62, 1.0],
    coreColor: [0.88, 0.96, 1.0],
    rimColor: [0.22, 0.50, 1.0],
    coronaColor: 0x1a90ff,
    granuleScale: 1.65,
    turbulenceSpeed: 1.85,
    spotCoverage: 0.0,
    flareActivity: 1.28,
    prominenceOpacity: 0.62,
    coronaScale: 1.14,
    streamerContrast: 1.45,
    badge: 'O9',
    swatch: '#99ccff'
  },
  {
    id: 'crimson',
    name: 'Anã Vermelha',
    sub: 'Proxima Centauri • Classe M3V',
    temp: '3.000 K',
    lightColor: 0xff765c,
    tint: [0.96, 0.16, 0.10],
    coreColor: [1.0, 0.58, 0.34],
    rimColor: [0.90, 0.08, 0.05],
    coronaColor: 0xff2814,
    granuleScale: 0.62,
    turbulenceSpeed: 0.72,
    spotCoverage: 0.88,
    flareActivity: 1.40,
    prominenceOpacity: 0.72,
    coronaScale: 1.08,
    streamerContrast: 1.55,
    badge: 'M3V',
    swatch: '#ff6655'
  }
];

export const AMBIENT_PRESETS = [
  { id: 'space', name: 'Vácuo Cósmico', color: 0x0e1728, hex: '#0e1728' },
  { id: 'nebula', name: 'Nebulosa Azul', color: 0x08253f, hex: '#08253f' },
  { id: 'purple', name: 'Espaço Violeta', color: 0x1f0d2c, hex: '#1f0d2c' },
  { id: 'deep', name: 'Breu Profundo', color: 0x020408, hex: '#020408' }
];

export interface LightingStudioProps {
  sunIntensity: number;
  onUpdateSunIntensity: (val: number) => void;
  sunColorPreset: string;
  onUpdateSunColor: (presetId: string) => void;
  sunDistance: number;
  onUpdateSunDistance: (val: number) => void;
  sunDecay: number;
  onUpdateSunDecay: (val: number) => void;
  coronaGlow: number;
  onUpdateCoronaGlow: (val: number) => void;
  ambientIntensity: number;
  onUpdateAmbientIntensity: (val: number) => void;
  ambientColorPreset: string;
  onUpdateAmbientColor: (presetId: string) => void;
  rimIntensity: number;
  onUpdateRimIntensity: (val: number) => void;
  hemiIntensity: number;
  onUpdateHemiIntensity: (val: number) => void;
  toneMappingExp: number;
  onUpdateToneMappingExp: (val: number) => void;
  onResetLighting: () => void;
  onClose?: () => void;
}

export const LightingStudioPanel: React.FC<LightingStudioProps> = ({
  sunIntensity,
  onUpdateSunIntensity,
  sunColorPreset,
  onUpdateSunColor,
  sunDistance,
  onUpdateSunDistance,
  sunDecay,
  onUpdateSunDecay,
  coronaGlow,
  onUpdateCoronaGlow,
  ambientIntensity,
  onUpdateAmbientIntensity,
  ambientColorPreset,
  onUpdateAmbientColor,
  rimIntensity,
  onUpdateRimIntensity,
  hemiIntensity,
  onUpdateHemiIntensity,
  toneMappingExp,
  onUpdateToneMappingExp,
  onResetLighting,
  onClose
}) => {
  const activeStellar = STELLAR_COLOR_PRESETS.find(p => p.id === sunColorPreset) || STELLAR_COLOR_PRESETS[0];

  return (
    <div className="flex flex-col gap-3 text-slate-100 text-[10px] origin-top-left transition-all">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/8 pb-1.5">
        <div className="text-[11px] font-medium text-white">Sol</div>
        <div className="flex items-center gap-1">
          <button
            onClick={onResetLighting}
            className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/12 text-slate-300 hover:text-white text-[9px] transition-colors cursor-pointer"
            title="Restaurar iluminação padrão"
          >
            Reset
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="px-1.5 py-0.5 rounded-md text-slate-400 hover:text-white hover:bg-white/8 text-[10px] cursor-pointer"
              aria-label="Fechar iluminação"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Interactive Stellar Class Swatches */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[9px]">
          <span className="text-slate-300 truncate">{activeStellar.name}</span>
          <span className="text-slate-400 tabular-nums shrink-0">{activeStellar.temp}</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {STELLAR_COLOR_PRESETS.map(preset => {
            const isSelected = sunColorPreset === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => onUpdateSunColor(preset.id)}
                title={`${preset.name} · ${preset.sub} (${preset.temp})`}
                aria-label={preset.name}
                aria-pressed={isSelected}
                className={`group flex flex-col items-center gap-1 py-1.5 px-0.5 rounded-lg transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white/14 ring-1 ring-white/35 text-white'
                    : 'bg-white/[0.03] hover:bg-white/[0.09] text-slate-400'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full transition-transform duration-150 group-hover:scale-110"
                  style={{
                    background: `radial-gradient(circle at 35% 35%, #ffffff 0%, ${preset.swatch} 55%, #00000033 100%)`
                  }}
                />
                <span className="text-[7.5px] tabular-nums leading-none">{preset.badge}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Solar Intensity */}
      <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
        <div className="flex items-center justify-between text-[9px]">
          <span className="text-slate-300">Intensidade</span>
          <span className="text-white font-medium tabular-nums">{sunIntensity.toFixed(1)}x</span>
        </div>
        <input
          type="range"
          id="slider-sun-intensity"
          min="0.0"
          max="10.0"
          step="0.1"
          value={sunIntensity}
          onChange={e => onUpdateSunIntensity(parseFloat(e.target.value))}
          className="w-full cursor-pointer"
          aria-label="Intensidade solar"
        />
        <div className="grid grid-cols-5 gap-1">
          {[0.5, 2.0, 3.5, 6.0, 10.0].map(val => (
            <button
              key={val}
              onClick={() => onUpdateSunIntensity(val)}
              className={`py-0.5 rounded-md text-[8px] tabular-nums transition-colors cursor-pointer ${
                Math.abs(sunIntensity - val) < 0.15
                  ? 'bg-white text-[#090e18] font-medium'
                  : 'bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {val === 10 ? '10x' : `${val.toFixed(1)}x`}
            </button>
          ))}
        </div>
      </div>

      {/* Corona & Optics Sliders */}
      <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[9px]">
            <span className="text-slate-400">Coroa</span>
            <span className="text-slate-200 tabular-nums">{coronaGlow.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            id="slider-corona-glow"
            min="0.2"
            max="3.0"
            step="0.1"
            value={coronaGlow}
            onChange={e => onUpdateCoronaGlow(parseFloat(e.target.value))}
            className="w-full cursor-pointer"
            aria-label="Brilho da coroa"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[9px]">
            <span className="text-slate-400">Alcance</span>
            <span className="text-slate-200 tabular-nums">{Math.round(sunDistance / 1000)}k</span>
          </div>
          <input
            type="range"
            id="slider-sun-distance"
            min="4000"
            max="25000"
            step="1000"
            value={sunDistance}
            onChange={e => onUpdateSunDistance(parseFloat(e.target.value))}
            className="w-full cursor-pointer"
            aria-label="Alcance solar"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[9px]">
            <span className="text-slate-400">Atenuação</span>
            <span className="text-slate-200 tabular-nums">{sunDecay.toFixed(2)}</span>
          </div>
          <input
            type="range"
            id="slider-sun-decay"
            min="0.0"
            max="1.5"
            step="0.05"
            value={sunDecay}
            onChange={e => onUpdateSunDecay(parseFloat(e.target.value))}
            className="w-full cursor-pointer"
            aria-label="Atenuação física"
          />
        </div>
      </div>

      {/* Deep Space Ambient Swatches & Sliders */}
      <div className="flex flex-col gap-1.5 border-t border-white/8 pt-2">
        <div className="grid grid-cols-4 gap-1">
          {AMBIENT_PRESETS.map(p => (
            <button
              key={p.id}
              onClick={() => onUpdateAmbientColor(p.id)}
              title={p.name}
              aria-label={p.name}
              aria-pressed={ambientColorPreset === p.id}
              className={`h-6 rounded-md transition-all cursor-pointer flex items-center justify-center ${
                ambientColorPreset === p.id
                  ? 'ring-1 ring-white/70'
                  : 'ring-1 ring-white/10 hover:ring-white/30'
              }`}
              style={{ backgroundColor: p.hex }}
            >
              <span className="text-[7.5px] text-white/80 truncate px-0.5">
                {p.id === 'space' ? 'Vácuo' : p.id === 'nebula' ? 'Azul' : p.id === 'purple' ? 'Violeta' : 'Breu'}
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[9px]">
            <span className="text-slate-400">Ambiente</span>
            <span className="text-slate-200 tabular-nums">{ambientIntensity.toFixed(2)}</span>
          </div>
          <input
            type="range"
            id="slider-ambient-intensity"
            min="0.0"
            max="2.0"
            step="0.05"
            value={ambientIntensity}
            onChange={e => onUpdateAmbientIntensity(parseFloat(e.target.value))}
            className="w-full cursor-pointer"
            aria-label="Luz ambiente"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[8.5px]">
              <span className="text-slate-400">Borda</span>
              <span className="text-slate-200 tabular-nums">{rimIntensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              id="slider-rim-intensity"
              min="0.0"
              max="1.5"
              step="0.05"
              value={rimIntensity}
              onChange={e => onUpdateRimIntensity(parseFloat(e.target.value))}
              className="w-full cursor-pointer"
              aria-label="Luz de borda"
            />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[8.5px]">
              <span className="text-slate-400">Difusão</span>
              <span className="text-slate-200 tabular-nums">{hemiIntensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              id="slider-hemi-intensity"
              min="0.0"
              max="1.0"
              step="0.05"
              value={hemiIntensity}
              onChange={e => onUpdateHemiIntensity(parseFloat(e.target.value))}
              className="w-full cursor-pointer"
              aria-label="Difusão galáctica"
            />
          </div>
        </div>
      </div>

      {/* Exposure */}
      <div className="flex flex-col gap-0.5 border-t border-white/8 pt-2">
        <div className="flex items-center justify-between text-[9px]">
          <span className="text-slate-300">Exposição</span>
          <span className="text-slate-200 tabular-nums">{toneMappingExp.toFixed(2)} EV</span>
        </div>
        <input
          type="range"
          id="slider-tonemapping-exp"
          min="0.5"
          max="2.5"
          step="0.05"
          value={toneMappingExp}
          onChange={e => onUpdateToneMappingExp(parseFloat(e.target.value))}
          className="w-full cursor-pointer"
          aria-label="Exposição"
        />
      </div>
    </div>
  );
};
