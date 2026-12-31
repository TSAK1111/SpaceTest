import { Compass, Sparkles, Eye, EyeOff, Orbit, CircleDot, Waves } from 'lucide-react';
import type { PhenomenonKind } from '../scene/environmentPhenomena';

const items = [
  { id: 'binary', name: 'Sistema binário', description: 'Duas estrelas em movimento orbital', icon: Orbit },
  { id: 'accretion', name: 'Fonte de acreção', description: 'Disco luminoso e jatos relativísticos', icon: CircleDot },
  { id: 'remnant', name: 'Remanescente de supernova', description: 'Conchas e filamentos em expansão', icon: Waves },
] as const;

export const PHENOMENON_NAMES: Record<PhenomenonKind, string> = Object.fromEntries(items.map(item => [item.id, item.name])) as Record<PhenomenonKind, string>;

export function PhenomenaNavigator({
  visible, starsVisible, selected, onToggle, onLocate
}: {
  visible: boolean;
  starsVisible: boolean;
  selected?: PhenomenonKind | null;
  onToggle: () => void;
  onLocate: (kind: PhenomenonKind) => void;
}) {
  return (
    <section aria-label="Atlas de fenômenos celestes" className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] text-cyan-100/90 font-medium">
          <Sparkles size={13} aria-hidden="true" /> Atlas do espaço profundo
        </span>
        <button id="toggle-phenomena" type="button" aria-pressed={visible} title="Mostrar ou ocultar fenômenos distantes" onClick={onToggle} className="flex items-center gap-1 min-h-7 px-2 rounded-md border border-cyan-200/15 bg-white/[0.04] text-[9px] text-slate-300 hover:bg-white/10">
          {visible ? <Eye size={12} aria-hidden="true"/> : <EyeOff size={12} aria-hidden="true"/>}
          {visible ? 'Visíveis' : 'Ocultos'}
        </button>
      </div>
      <p className="text-[8.5px] leading-relaxed text-slate-400">Demonstrações procedurais. Toque em um alvo para observá-lo em câmera livre.</p>
      {(!starsVisible || !visible) && <p className="text-[8px] text-amber-200/80">Selecionar um alvo reativa o céu e os fenômenos.</p>}
      <div className="flex flex-col gap-1">
        {items.map(({ id, name, description, icon: Icon }) => (
          <button id={`phenomenon-${id}`} type="button" key={id} onClick={() => onLocate(id)} aria-label={`Observar ${name}`} className={`min-h-11 flex items-center gap-2 rounded-lg px-2 py-1.5 text-left border transition-colors ${selected === id ? 'bg-cyan-200/10 border-cyan-200/35' : 'bg-white/[0.035] border-white/10 hover:bg-white/10'}`}>
            <Icon size={16} className="text-cyan-200 shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className="block text-[10px] font-medium text-slate-100">{name}</span>
              <span className="block text-[8px] text-slate-400 leading-snug">{description}</span>
            </span>
            <Compass size={13} className="text-cyan-300/60 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
