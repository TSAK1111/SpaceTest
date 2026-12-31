/** Original procedural combustion/exhaust and small chassis vibration.
 * No recorded vehicle samples, no music, no allocations on motion updates. */
export interface EarthScooterSoundState {
  speed:number;
  throttle:number;
  occupied:boolean;
  sheltered?:boolean;
}
export function earthScooterMix(state:EarthScooterSoundState) {
  const speed=Number.isFinite(state.speed)?Math.min(1,Math.abs(state.speed)/12):0;
  const load=Number.isFinite(state.throttle)?Math.min(1,Math.abs(state.throttle)):0;
  // Single-cylinder four-stroke combustion pulse frequency, not pitch notes.
  const combustionHz=13+speed*25+load*9;
  return {
    combustionHz,
    exhaustGain:state.occupied?.042+load*.042+speed*.016:0,
    vibrationGain:state.occupied?.013+speed*.024+load*.012:0,
    cutoff:(state.sheltered?480:570)+load*410+speed*240,
    intakeHz:760+speed*500+load*310,
  };
}

export class EarthScooterAudio {
  private voices:{pulse:OscillatorNode,harmonic:OscillatorNode,noise:AudioBufferSourceNode,filter:BiquadFilterNode,intake:BiquadFilterNode,exhaust:GainNode,vibration:GainNode,bus:GainNode}|null=null;
  private last=-Infinity;
  constructor(private ctx:AudioContext, private destination:AudioNode, private noise:AudioBuffer){}
  update(state:EarthScooterSoundState|null){
    if(!state?.occupied){this.stop();return;}
    const {ctx}=this,now=ctx.currentTime;
    if(!this.voices){
      const pulse=ctx.createOscillator(),harmonic=ctx.createOscillator(),noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),intake=ctx.createBiquadFilter(),exhaust=ctx.createGain(),vibration=ctx.createGain(),bus=ctx.createGain();
      // Sawtooth represents asymmetric pressure pulses; secondary octave creates
      // soft machinery texture rather than a sustained pitched score.
      pulse.type='sawtooth';harmonic.type='triangle';
      pulse.frequency.value=13;harmonic.frequency.value=27;
      filter.type='lowpass';filter.frequency.value=580;filter.Q.value=.65;
      intake.type='bandpass';intake.frequency.value=760;intake.Q.value=.65;
      noise.buffer=this.noise;noise.loop=true;noise.playbackRate.value=.73;
      exhaust.gain.value=0;vibration.gain.value=0;bus.gain.value=0;
      pulse.connect(filter);harmonic.connect(filter);filter.connect(exhaust).connect(bus);
      noise.connect(intake).connect(vibration).connect(bus);bus.connect(this.destination);
      bus.gain.setTargetAtTime(.7,now,.10);
      pulse.start(now);harmonic.start(now);noise.start(now,.45);
      this.voices={pulse,harmonic,noise,filter,intake,exhaust,vibration,bus};this.last=-Infinity;
    }
    if(now-this.last<.065)return;
    this.last=now;
    const v=this.voices,m=earthScooterMix(state);
    v.pulse.frequency.setTargetAtTime(m.combustionHz,now,.095);
    v.harmonic.frequency.setTargetAtTime(m.combustionHz*2.06,now,.11);
    v.noise.playbackRate.setTargetAtTime(.58+m.combustionHz/65,now,.14);
    v.filter.frequency.setTargetAtTime(m.cutoff,now,.12);
    v.intake.frequency.setTargetAtTime(m.intakeHz,now,.12);
    v.exhaust.gain.setTargetAtTime(m.exhaustGain,now,.08);
    v.vibration.gain.setTargetAtTime(m.vibrationGain,now,.08);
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
    v.noise.addEventListener('ended',()=>{v.filter.disconnect();v.intake.disconnect();v.exhaust.disconnect();v.vibration.disconnect();v.bus.disconnect();},{once:true});
  }
}
