import React, { useRef, useState, useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Octagon } from 'lucide-react';

export type VehicleControl = 'throttle'|'reverse'|'left'|'right'|'brake';

interface SurfaceTouchControlsProps {
  visible: boolean;
  onMoveChange: (x: number, y: number) => void;
  onJump: () => void;
  sprintActive: boolean;
  onToggleSprint: () => void;
  onZoomStep: (deltaFov: number) => void;
  crouchActive?: boolean;
  onToggleCrouch?: () => void;
  hover?: boolean;
  riding?: boolean;
  onBrakeChange?: (pressed: boolean) => void;
  onVehicleControl?: (control: VehicleControl, pressed: boolean) => void;
}

const STICK_RADIUS = 44;
const KNOB_RADIUS = 19;

/**
 * Tactile multi-touch overlay for 1st-person planetary surface exploration.
 * Writes analog joystick vectors straight into the parent's ref (zero React re-renders
 * during movement) and supports simultaneous thumbstick walking + sky dragging/jumping.
 */
export const SurfaceTouchControls: React.FC<SurfaceTouchControlsProps> = ({
  visible,
  onMoveChange,
  onJump,
  sprintActive,
  onToggleSprint,
  onZoomStep,
  crouchActive = false,
  onToggleCrouch,
  hover = false,
  riding = false,
  onBrakeChange,
  onVehicleControl
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);

  const setKnobTransform = useCallback((dx: number, dy: number) => {
    if (!knobRef.current) return;
    knobRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  }, []);

  const updateStick = useCallback(
    (clientX: number, clientY: number) => {
      const rawX = clientX - centerRef.current.x;
      const rawY = clientY - centerRef.current.y;
      const dist = Math.hypot(rawX, rawY);
      const clamped = Math.min(STICK_RADIUS, dist);
      const angle = Math.atan2(rawY, rawX);
      const dx = dist > 0.001 ? Math.cos(angle) * clamped : 0;
      const dy = dist > 0.001 ? Math.sin(angle) * clamped : 0;

      setKnobTransform(dx, dy);
      // Screen up (-Y) maps to forward (+1), screen right (+X) maps to strafe right (+1)
      // Radial dead-zone rejects accidental thumb drift near center.
      const strength = Math.max(0, (clamped / STICK_RADIUS - 0.12) / 0.88);
      onMoveChange(Math.cos(angle) * strength, -Math.sin(angle) * strength);
    },
    [onMoveChange, setKnobTransform]
  );

  const resetStick = useCallback(() => {
    activePointerIdRef.current = null;
    setStickActive(false);
    setKnobTransform(0, 0);
    onMoveChange(0, 0);
  }, [onMoveChange, setKnobTransform]);

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) return;
    e.stopPropagation();
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    activePointerIdRef.current = e.pointerId;
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
    setStickActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    updateStick(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePadPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  useEffect(() => {
    if (!visible && activePointerIdRef.current !== null) {
      resetStick();
    }
    return () => {
      onMoveChange(0, 0);
    };
  }, [visible, resetStick, onMoveChange]);

  const brakeChangeRef = useRef(onBrakeChange);
  brakeChangeRef.current = onBrakeChange;
  useEffect(() => {
    if (!riding || !visible) {
      brakeChangeRef.current?.(false);
      return;
    }
    const release = () => brakeChangeRef.current?.(false);
    const onVisibility = () => { if (document.hidden) release(); };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      release();
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [riding, visible]);

  const vehicleChangeRef = useRef(onVehicleControl);
  vehicleChangeRef.current = onVehicleControl;
  const vehiclePointers = useRef(new Map<VehicleControl,number>());
  const [heldVehicle, setHeldVehicle] = useState<ReadonlySet<VehicleControl>>(new Set());
  const setVehicle = useCallback((control:VehicleControl, pressed:boolean) => {
    vehicleChangeRef.current?.(control, pressed);
    setHeldVehicle(old => {
      if(old.has(control)===pressed) return old;
      const next=new Set(old);
      if(pressed) next.add(control); else next.delete(control);
      return next;
    });
  },[]);
  useEffect(()=>{
    const release=()=>{
      for(const control of ['throttle','reverse','left','right','brake'] as const) vehicleChangeRef.current?.(control,false);
      vehiclePointers.current.clear();setHeldVehicle(new Set());
    };
    const visibility=()=>{if(document.hidden) release();};
    if(!visible||!riding){release();return;}
    window.addEventListener('blur',release);document.addEventListener('visibilitychange',visibility);
    return ()=>{release();window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',visibility);};
  },[riding,visible]);
  const vehicleButton=(control:VehicleControl,label:string,Icon:React.ComponentType<{size?:number;'aria-hidden'?:boolean}>)=>{
    const release= (event:React.PointerEvent<HTMLButtonElement>)=>{
      if(vehiclePointers.current.get(control)!==event.pointerId)return;
      vehiclePointers.current.delete(control);setVehicle(control,false);event.stopPropagation();
    };
    return <button type="button" className={`vehicle-control vehicle-control--${control}`} aria-label={label} aria-pressed={heldVehicle.has(control)} data-vehicle-control={control}
      onPointerDown={event=>{
        event.stopPropagation();event.preventDefault();
        if(vehiclePointers.current.has(control))return;
        vehiclePointers.current.set(control,event.pointerId);
        try{event.currentTarget.setPointerCapture(event.pointerId);}catch{}
        setVehicle(control,true);
      }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onKeyDown={event=>{if(event.key===' '||event.key==='Enter'){event.preventDefault();event.stopPropagation();if(!event.repeat)setVehicle(control,true);}}}
      onKeyUp={event=>{if(event.key===' '||event.key==='Enter'){event.preventDefault();event.stopPropagation();setVehicle(control,false);}}}
      onBlur={()=>{vehiclePointers.current.delete(control);setVehicle(control,false);}}>
      <Icon size={23} aria-hidden={true}/><span>{label}</span>
    </button>;
  };

  if (!visible) return null;

  if(riding && onVehicleControl) return <div id="surface-touch-controls" className="surface-vehicle-controls" aria-label="Controles de direção da lambreta">
    <div className="surface-vehicle-controls__steering" role="group" aria-label="Direção">
      {vehicleButton('left','Esquerda',ChevronLeft)}{vehicleButton('right','Direita',ChevronRight)}
    </div>
    <div className="surface-vehicle-controls__pedals" role="group" aria-label="Pedais">
      {vehicleButton('reverse','Ré',ChevronDown)}{vehicleButton('brake','Freio',Octagon)}{vehicleButton('throttle','Acelerar',ChevronUp)}
    </div>
  </div>;
  return (
    <div
      id="surface-touch-controls"
      className="pointer-events-none absolute inset-x-0 bottom-20 sm:bottom-18 z-30 flex items-end justify-between px-4 sm:px-6 select-none"
    >
      {/* Left: Analog Walking Thumbstick */}
      <div
        ref={padRef}
        id="touch-joystick"
        onPointerDown={handlePadPointerDown}
        onPointerMove={handlePadPointerMove}
        onPointerUp={handlePadPointerEnd}
        onPointerCancel={handlePadPointerEnd}
        onLostPointerCapture={handlePadPointerEnd}
        style={{
          width: `${STICK_RADIUS * 2 + KNOB_RADIUS}px`,
          height: `${STICK_RADIUS * 2 + KNOB_RADIUS}px`,
          touchAction: 'none'
        }}
        className={`pointer-events-auto relative rounded-full border flex items-center justify-center transition-colors ${
          stickActive
            ? 'bg-[#080d18]/78 border-sky-200/45 shadow-[0_0_24px_rgba(125,211,252,0.18)]'
            : 'bg-[#080d18]/58 border-white/18'
        }`}
        aria-label={riding ? "Acelerador e direção da lambreta" : "Controle direcional para andar"}
      >
        {/* Subtle cardinal direction ticks */}
        <span className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/35" />
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/25" />
        <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/25" />
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-white/25" />

        {/* Inner guide ring */}
        <div className="absolute w-12 h-12 rounded-full border border-white/10" />

        {/* Draggable thumb knob */}
        <div
          ref={knobRef}
          style={{ width: `${KNOB_RADIUS * 2}px`, height: `${KNOB_RADIUS * 2}px` }}
          className={`rounded-full border shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-colors ${
            stickActive
              ? 'bg-sky-200/85 border-white'
              : 'bg-white/26 border-white/40'
          }`}
        />
      </div>

      {/* Right: Jump, Sprint Toggle & Quick Optical Zoom Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2" style={{ touchAction: 'none' }}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            id="touch-zoom-out"
            onPointerDown={e => {
              e.stopPropagation();
              onZoomStep(10);
            }}
            className="w-10 h-10 rounded-full bg-[#080d18]/72 border border-white/18 text-slate-100 text-base font-medium active:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label="Afastar zoom"
          >
            −
          </button>
          <button
            type="button"
            id="touch-zoom-in"
            onPointerDown={e => {
              e.stopPropagation();
              onZoomStep(-10);
            }}
            className="w-10 h-10 rounded-full bg-[#080d18]/72 border border-white/18 text-slate-100 text-base font-medium active:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label="Aproximar zoom"
          >
            +
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!riding && onToggleCrouch && (
            <button type="button" onPointerDown={e => { e.stopPropagation(); onToggleCrouch(); }}
              aria-pressed={crouchActive} aria-label={hover ? 'Descer sonda' : 'Agachar'}
              className={`h-11 px-3 rounded-full border text-[10px] font-medium ${crouchActive ? 'bg-sky-200 text-slate-950 border-sky-100' : 'bg-[#080d18]/72 text-slate-100 border-white/18'}`}>
              {hover ? '↓ Descer' : 'Agachar'}
            </button>
          )}
          {!riding && <button
            type="button"
            id="touch-sprint"
            onPointerDown={e => {
              e.stopPropagation();
              onToggleSprint();
            }}
            className={`px-3.5 h-11 rounded-full border text-[10.5px] font-medium tracking-wide transition-colors cursor-pointer ${
              sprintActive
                ? 'bg-amber-300/90 border-amber-100 text-[#090e18]'
                : 'bg-[#080d18]/72 border-white/18 text-slate-100 active:bg-white/22'
            }`}
          >
            {sprintActive ? (hover ? 'Turbo' : 'Correndo') : (hover ? 'Turbo' : 'Correr')}
          </button>}
          <button
            type="button"
            id="touch-jump"
            onPointerDown={e => {
              e.stopPropagation();
              if (riding && onBrakeChange) {
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
                onBrakeChange(true);
              } else onJump();
            }}
            onPointerUp={() => { if (riding) onBrakeChange?.(false); }}
            onPointerCancel={() => { if (riding) onBrakeChange?.(false); }}
            onLostPointerCapture={() => { if (riding) onBrakeChange?.(false); }}
            onBlur={() => { if (riding) onBrakeChange?.(false); }}
            onKeyDown={e => {
              if (e.key !== ' ' && e.key !== 'Enter') return;
              e.preventDefault(); e.stopPropagation();
              if (e.repeat) return;
              if (riding && onBrakeChange) onBrakeChange(true);
              else onJump();
            }}
            onKeyUp={e => {
              if (e.key !== ' ' && e.key !== 'Enter') return;
              e.preventDefault(); e.stopPropagation();
              if (riding) onBrakeChange?.(false);
            }}
            aria-label={riding ? 'Frear lambreta' : hover ? 'Subir' : 'Pular'}
            className="w-16 h-16 rounded-full bg-[#080d18]/78 border border-sky-200/38 text-sky-100 text-[11px] font-semibold tracking-wide active:bg-sky-200 active:text-[#090e18] active:scale-95 transition-transform flex flex-col items-center justify-center shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer"
          >
            <span className="text-sm leading-none">{riding ? "■" : "↑"}</span>
            <span className="mt-0.5 text-[9.5px]">{riding ? 'Frear' : hover ? 'Subir' : 'Pular'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
