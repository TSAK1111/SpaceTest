/** Original procedural combustion/exhaust and small chassis vibration.
 * No recorded vehicle samples, no music, no allocations on motion updates. */
export interface EarthScooterSoundState {
  speed:number;
  throttle:number;
  occupied:boolean;
  sheltered?:boolean;
  wetness?:number;
  brake?:boolean;
  slip?:number;
}
export function earthScooterMix(state:EarthScooterSoundState) {
  const unit=(n:number|undefined)=>Number.isFinite(n)?Math.max(0,Math.min(1,n!)):0;
  const speed=Number.isFinite(state.speed)?Math.min(1,Math.abs(state.speed)/12):0;
  const load=Number.isFinite(state.throttle)?Math.min(1,Math.abs(state.throttle)):0;
  const wet=unit(state.wetness),slip=unit(state.slip);
  const brake=state.brake?1:0;
  // Under load RPM rises even before rolling speed; on coast it falls gently,
  // including reverse without applying an unexpected sign to the oscillator.
  const combustionHz=13+speed*20+load*(10+speed*7)+slip*load*4;
  const running=state.occupied?1:0;
  const rolling=Math.sqrt(speed);
  return {
    combustionHz,
    exhaustGain:running*(.033+load*.045+speed*.010)*(1-brake*.21),
    vibrationGain:running*(.011+speed*.017+load*.014),
    tireGain:running*rolling*(.008+wet*.022+slip*.015+brake*.013),
    tireHz:540+wet*560+speed*330+slip*210,
    cutoff:(state.sheltered?450:520)+load*430+speed*170,
    intakeHz:680+speed*430+load*320,
  };
}

export class EarthScooterAudio {
  private voices:{pulse:OscillatorNode,harmonic:OscillatorNode,noise:AudioBufferSourceNode,filter:BiquadFilterNode,intake:BiquadFilterNode,exhaust:GainNode,vibration:GainNode,tire:BiquadFilterNode,tireGain:GainNode,bus:GainNode}|null=null;
  private last=-Infinity;
  constructor(private ctx:AudioContext, private destination:AudioNode, private noise:AudioBuffer){}
  update(state:EarthScooterSoundState|null){
    if(!state?.occupied){this.stop();return;}
    const {ctx}=this,now=ctx.currentTime;
    if(!this.voices){
      const pulse=ctx.createOscillator(),harmonic=ctx.createOscillator(),noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),intake=ctx.createBiquadFilter(),tire=ctx.createBiquadFilter(),tireGain=ctx.createGain(),exhaust=ctx.createGain(),vibration=ctx.createGain(),bus=ctx.createGain();
      // Sawtooth represents asymmetric pressure pulses; secondary octave creates
      // soft machinery texture rather than a sustained pitched score.
      pulse.type='sawtooth';harmonic.type='triangle';
      pulse.frequency.value=13;harmonic.frequency.value=27;
      filter.type='lowpass';filter.frequency.value=580;filter.Q.value=.65;
      intake.type='bandpass';intake.frequency.value=760;intake.Q.value=.65;
      tire.type='bandpass';tire.frequency.value=700;tire.Q.value=.5;tireGain.gain.value=0;
      noise.buffer=this.noise;noise.loop=true;noise.playbackRate.value=.73;
      exhaust.gain.value=0;vibration.gain.value=0;bus.gain.value=0;
      pulse.connect(filter);harmonic.connect(filter);filter.connect(exhaust).connect(bus);
      noise.connect(intake).connect(vibration).connect(bus);noise.connect(tire).connect(tireGain).connect(bus);bus.connect(this.destination);
      bus.gain.setTargetAtTime(.7,now,.10);
      pulse.start(now);harmonic.start(now);noise.start(now,.45);
      this.voices={pulse,harmonic,noise,filter,intake,exhaust,vibration,tire,tireGain,bus};this.last=-Infinity;
    }
    if(now-this.last<.065)return;
    this.last=now;
    const v=this.voices,m=earthScooterMix(state);
    v.pulse.frequency.setTargetAtTime(m.combustionHz,now,.19);
    v.harmonic.frequency.setTargetAtTime(m.combustionHz*2.06,now,.21);
    v.noise.playbackRate.setTargetAtTime(.58+m.combustionHz/65,now,.19);
    v.filter.frequency.setTargetAtTime(m.cutoff,now,.12);
    v.intake.frequency.setTargetAtTime(m.intakeHz,now,.12);
    v.exhaust.gain.setTargetAtTime(m.exhaustGain,now,.14);
    v.vibration.gain.setTargetAtTime(m.vibrationGain,now,.15);
    v.tire.frequency.setTargetAtTime(m.tireHz,now,.21);
    v.tireGain.gain.setTargetAtTime(m.tireGain,now,.17);
  }
  stop(){
    if(!this.voices)return;
    const v=this.voices,now=this.ctx.currentTime;
    this.voices=null;
    v.bus.gain.setTargetAtTime(0,now,.055);
    for(const source of [v.pulse,v.harmonic,v.noise]){
      source.addEventListener('ended',()=>source.disconnect(),{once:true});
      try{source.stop(now+.24);}catch{/* already ended */}
    }
    v.noise.addEventListener('ended',()=>{v.filter.disconnect();v.intake.disconnect();v.exhaust.disconnect();v.vibration.disconnect();v.tire.disconnect();v.tireGain.disconnect();v.bus.disconnect();},{once:true});
  }
}
