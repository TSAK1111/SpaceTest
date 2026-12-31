export const CATACLYSM_PHASES = [
  { phase:'approach', duration:4.8, title:'Anomalia', detail:'Um objeto hiperdenso aproxima-se. As órbitas começam a oscilar.' },
  { phase:'collapse', duration:3.4, title:'Colapso estelar', detail:'As camadas externas recuam; a coroa se intensifica antes do impacto.' },
  { phase:'flash', duration:0.9, title:'Ignição', detail:'Energia liberada. Um único clarão ilumina o plano orbital.' },
  { phase:'shock', duration:5.8, title:'Frentes de choque', detail:'Ondas de plasma atravessam as órbitas, de dentro para fora.' },
  { phase:'nebula', duration:6.5, title:'Nebulosa em expansão', detail:'Filamentos, gás incandescente e poeira se espalham pelo espaço.' },
  { phase:'remnant', duration:6.0, title:'Remanescente', detail:'A matéria restante forma um disco de acreção e jatos polares.' },
  { phase:'rebirth', duration:7.0, title:'Reconstrução', detail:'A cena se reconstitui; o relógio orbital e as preferências são preservados.' },
  { phase:'complete', duration:8.5, title:'Sistema restaurado', detail:'A simulação terminou. Repetir a sequência ou voltar à exploração.' }
] as const;

export type CataclysmPhase = typeof CATACLYSM_PHASES[number]['phase'];
export const CATACLYSM_TOTAL = CATACLYSM_PHASES.reduce((n,p)=>n+p.duration,0);
export const CATACLYSM_IMPACT_TIME = CATACLYSM_PHASES[0].duration + CATACLYSM_PHASES[1].duration;
export const clamp01 = (t:number) => Math.max(0, Math.min(1,t));
export const ease = (t:number) => { const x=clamp01(t); return x*x*(3-2*x); };
export interface CataclysmFrame {
  phase: CataclysmPhase; index: number; time: number; progress: number;
  totalTime: number; overallProgress: number; blastAge: number;
}
export function cataclysmFrameAt(totalTime: number): CataclysmFrame {
  const t = Math.min(CATACLYSM_TOTAL, Math.max(0, Number.isFinite(totalTime) ? totalTime : 0));
  let start = 0;
  for (let i=0;i<CATACLYSM_PHASES.length;i++) {
    const def=CATACLYSM_PHASES[i], end=start+def.duration;
    if (t < end || i===CATACLYSM_PHASES.length-1) {
      const time = t-start;
      return {phase:def.phase,index:i,time,progress:clamp01(time/def.duration),totalTime:t,
        overallProgress:t/CATACLYSM_TOTAL,blastAge:Math.max(0,t-CATACLYSM_IMPACT_TIME)};
    }
    start=end;
  }
  // All finite times return inside the loop.
  throw new Error('Invalid cataclysm timeline');
}

export function advanceCataclysm(elapsed:number, wallDt:number):number {
  return Math.min(CATACLYSM_TOTAL, Math.max(0,elapsed) + Math.min(0.4,Math.max(0,Number.isFinite(wallDt)?wallDt:0)));
}

export function blastFrontRadius(blastAge:number):number {
  // Match the outer GPU shock shell: fast expansion followed by deceleration.
  const age = Math.max(0, Number.isFinite(blastAge) ? blastAge : 0);
  return 45 + 2260 * (1 - Math.exp(-age * 0.105));
}

/** Relative visible size after the expanding front passes each orbital body. */
export function planetBlastScale(distance:number, blastAge:number):number {
  return 1-ease((blastFrontRadius(blastAge)-Math.max(0,distance))/105);
}

/** Single controlled transient, never rapid white flicker. Reduced motion is softer. */
export function impactFlash(frame:CataclysmFrame, reducedMotion:boolean):number {
  if (frame.phase==='flash') return (reducedMotion ? 0.07 : 0.35) * Math.pow(1-frame.progress,2.2);
  if (frame.phase==='rebirth') return (reducedMotion ? 0.025 : 0.12) * Math.pow(1-clamp01(frame.time/0.70),2);
  return 0;
}

export interface CataclysmCameraPose { x:number;y:number;z:number;fov:number; }
const CAMERA_RANGES:Record<CataclysmPhase,readonly [number,number,number,number,number,number]> = {
    approach:[1450,560,380,140,48,40], collapse:[560,285,140,72,40,34],
    flash:[285,610,72,140,34,48], shock:[610,2850,140,800,48,62],
    nebula:[2850,3450,800,1100,62,66], remnant:[3450,690,1100,135,66,38],
    rebirth:[690,1650,135,540,38,50], complete:[1650,1650,540,540,50,50]
  };

export function cataclysmCameraPose(frame:CataclysmFrame,reducedMotion:boolean,out:CataclysmCameraPose):void {
  const p=ease(frame.progress);
  const r=CAMERA_RANGES[frame.phase];
  const d=r[0]+(r[1]-r[0])*p;
  const angle=reducedMotion ? 0.35 : 0.34 + Math.sin(frame.totalTime*0.14)*0.34;
  out.x=Math.sin(angle)*d;out.z=Math.cos(angle)*d;out.y=r[2]+(r[3]-r[2])*p;
  out.fov=r[4]+(r[5]-r[4])*p;
}
