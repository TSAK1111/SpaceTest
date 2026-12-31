/** Original non-musical field ambience, synthesized locally through WebAudio.
 * Continuous stereo beds and sparse independent wildlife transients. No external assets. */
export interface EarthAmbientState {
  rain: number;
  wind: number;
  lightning: number;
  sheltered?: boolean;
  daylight?: number;
  forest?: number;
  riverDistance?: number;
  riverPan?: number;
  waterDepth?: number;
  snowfall?: number; // airborne flakes (quiet, not rain impacts)
  snowCover?: number; // existing ground accumulation
}

const unit = (n:number | undefined, fallback=0) =>
  Number.isFinite(n) ? Math.max(0,Math.min(1,n!)) : fallback;

export function earthAmbientMix(state:EarthAmbientState) {
  const rain=unit(state.rain), wind=unit(state.wind), daylight=unit(state.daylight,.8);
  const forest=unit(state.forest,.4), inside=state.sheltered===true;
  const dist=Number.isFinite(state.riverDistance)?Math.max(0,state.riverDistance!):1000;
  const water=unit(state.waterDepth);
  const snow=unit(state.snowfall), cover=unit(state.snowCover);
  const winter=Math.max(snow,cover*.88);
  // Snow is quiet; absorption of high frequencies and reduced wildlife,
  // rather than a fabricated loud hiss for every snowflake.
  const calm=(1-rain)**2*(1-winter*.78);
  const proximity=1/(1+(dist/18)**1.8);
  return {
    wind:.035+wind*.22+snow*(.022+wind*.055),
    leaves:(.035+forest*.15)*(.22+wind*.78)*(1-cover*.52)*(1-snow*.24),
    river:(.025+water*.08)*proximity + .19*proximity,
    rain:.32*rain*(1-snow*.88),
    patter:.10*rain*(inside?1.65:1)*(1-snow*.85),
    birds:(.23+forest*.77)*daylight*calm*(inside?.32:1),
    insects:(.2+forest*.8)*(1-daylight)**1.2*calm*(1-winter*.98)*(inside?.24:1),
    cutoff:inside?850-cover*180:11000-cover*5700-snow*2300,
    windCutoff:320+snow*160,
    exteriorGain:inside?.35:1,
    riverPan:Number.isFinite(state.riverPan)?Math.max(-1,Math.min(1,state.riverPan!)):0,
  };
}

type Layer = { source:AudioBufferSourceNode; filter:BiquadFilterNode; gain:GainNode; panner?:StereoPannerNode };
type Transient = { source:AudioScheduledSourceNode; nodes:AudioNode[]; gain:GainNode };

export class EarthAmbientAudio {
  private output:GainNode;
  private exterior:GainNode;
  private muffle:BiquadFilterNode;
  private layers:Record<string,Layer>={};
  private active=false;
  private lastUpdate=-Infinity;
  private nextBird=0;
  private nextInsect=0;
  private lastThunder=-Infinity;
  private lightning=false;
  private transients=new Set<Transient>();
  private volume=1;
  private buffer:AudioBuffer;
  private gustWave=0;

  constructor(private ctx:AudioContext, private destination:AudioNode, private random:()=>number=Math.random) {
    this.output=ctx.createGain();this.output.gain.value=0;
    this.exterior=ctx.createGain();
    this.muffle=ctx.createBiquadFilter();this.muffle.type='lowpass';this.muffle.frequency.value=11000;
    this.exterior.connect(this.muffle).connect(this.output).connect(destination);
    // Band-separated layers share a single 11s stereo buffer, with decorrelated offset
    // and playback rate; overlap noise edges for click-free repeating ambience.
    const length=Math.round(ctx.sampleRate*11),overlap=Math.round(ctx.sampleRate*.055);
    this.buffer=ctx.createBuffer(2,length,ctx.sampleRate);
    for(let ch=0;ch<2;ch++){
      const data=this.buffer.getChannelData(ch);
      let slow=0,fast=0;
      for(let i=0;i<length;i++){
        const white=this.random()*2-1;
        slow=.975*slow+.025*white;
        fast=.68*fast+.32*white;
        data[i]=.59*white+.46*fast+slow*.62;
      }
      for(let i=0;i<overlap;i++){
        const blend=i/overlap;
        data[length-overlap+i]=data[length-overlap+i]*(1-blend)+data[i]*blend;
      }
      // Start at the corresponding sample after the cross-faded head.
      // Loop playback starts at overlap below; this boundary has a continuous noise spectrum.
    }
  }

  private layer(name:string,type:BiquadFilterType,freq:number,q:number,rate:number,offset:number,spatial=false,dry=false) {
    const {ctx}=this;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=this.buffer;source.loop=true;source.loopStart=.055;source.playbackRate.value=rate;
    filter.type=type;filter.frequency.value=freq;filter.Q.value=q;gain.gain.value=0;
    source.connect(filter).connect(gain);
    const panner=spatial && typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():undefined;
    const bus=dry?this.output:this.exterior;
    if(panner)gain.connect(panner).connect(bus);else gain.connect(bus);
    source.start(ctx.currentTime,offset);
    this.layers[name]={source,filter,gain,panner};
  }

  private start() {
    this.active=true;
    this.layer('wind','lowpass',320,.6,.73,1.27);
    this.layer('leaves','bandpass',2250,.72,1.15,3.37);
    this.layer('river','bandpass',1050,.65,.96,5.13,true);
    this.layer('rain','highpass',1450,.45,1.31,7.08);
    this.layer('patter','bandpass',400,.88,1.6,9.46,false,true);
    const now=this.ctx.currentTime;
    this.output.gain.setTargetAtTime(this.volume,now,.25);
    this.nextBird=now+.65+this.random()*1.25;
    this.nextInsect=now+.45+this.random()*1.5;
    this.lastUpdate=-Infinity;
  }

  setVolume(value:number) {
    this.volume=unit(value,1);
    if(this.active)this.output.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.15);
  }

  private track(source:AudioScheduledSourceNode,gain:GainNode,nodes:AudioNode[]) {
    const voice={source,gain,nodes};
    this.transients.add(voice);
    source.addEventListener('ended',()=>{
      this.transients.delete(voice);
      for(const node of nodes)node.disconnect();
    },{once:true});
  }

  /** Short frequency-modulated animal call, no tonal music or rhythmic grid. */
  private call(kind:'bird'|'insect', strength:number, at:number) {
    if(this.transients.size>=10)return;
    const {ctx,random}=this;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    const panner=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():undefined;
    const bird=kind==='bird',base=bird?1500+random()*1850:2600+random()*1800;
    const seconds=bird?.08+random()*.18:.065+random()*.12;
    const syllables=bird?1+Math.floor(random()*3):2+Math.floor(random()*4);
    const span=seconds+(.025+random()*.035),end=at+(syllables-1)*span+seconds;
    osc.type=bird?'sine':'triangle';
    filter.type='bandpass';filter.frequency.value=bird?base:base*1.3;filter.Q.value=bird?.85:1.75;
    gain.gain.setValueAtTime(0,at);
    for(let j=0;j<syllables;j++){
      const start=at+j*span,f=base*(.86+random()*.3);
      osc.frequency.setValueAtTime(f,start);
      osc.frequency.exponentialRampToValueAtTime(f*(bird?1.10+random()*.52:1.035),start+seconds*.32);
      osc.frequency.exponentialRampToValueAtTime(f*(bird?.65+random()*.35:.97),start+seconds*.88);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.linearRampToValueAtTime(strength*(bird?.028:.011)*(.65+random()*.35),start+seconds*.16);
      gain.gain.exponentialRampToValueAtTime(.0001,start+seconds);
    }
    osc.connect(filter).connect(gain);
    if(panner){panner.pan.value=(random()*2-1)*.9;gain.connect(panner).connect(this.exterior);}
    else gain.connect(this.exterior);
    this.track(osc,gain,[osc,filter,gain,...(panner?[panner]:[])]);
    osc.start(at);osc.stop(end+.02);
  }

  private thunder(state:EarthAmbientState, now:number) {
    if(this.transients.size>=10)return;
    const {ctx,random}=this;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():undefined;
    source.buffer=this.buffer;source.playbackRate.value=.62+random()*.14;
    filter.type='lowpass';filter.Q.value=.85;
    const at=now+.27+random()*.9,seconds=2.65+random()*1.55;
    filter.frequency.setValueAtTime(390+random()*190,at);
    filter.frequency.exponentialRampToValueAtTime(84,at+seconds);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.linearRampToValueAtTime((.22+unit(state.lightning)*.19),at+.07);
    gain.gain.exponentialRampToValueAtTime(.07,at+.6);
    gain.gain.linearRampToValueAtTime(.13,at+1.04);
    gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
    source.connect(filter).connect(gain);
    if(pan){pan.pan.value=(random()*2-1)*.75;gain.connect(pan).connect(this.exterior);}
    else gain.connect(this.exterior);
    this.track(source,gain,[source,filter,gain,...(pan?[pan]:[])]);
    source.start(at,random()*1.6);source.stop(at+seconds+.02);
  }

  update(state:EarthAmbientState|null) {
    if(!state){this.stop();return;}
    if(!this.active)this.start();
    const now=this.ctx.currentTime;
    const lightning=unit(state.lightning)>.25;
    if(lightning&&!this.lightning&&now-this.lastThunder>5.5){
      this.lastThunder=now;this.thunder(state,now);
    }
    this.lightning=lightning;
    if(now-this.lastUpdate<.12)return;
    this.lastUpdate=now;
    const mix=earthAmbientMix(state);
    const gust=.78+.13*Math.sin(now*.73)+.09*Math.sin(now*.211+2);
    this.gustWave=gust;
    this.exterior.gain.setTargetAtTime(mix.exteriorGain,now,.28);
    this.muffle.frequency.setTargetAtTime(mix.cutoff,now,.32);
    for(const name of ['wind','leaves','river','rain','patter'] as const){
      this.layers[name].gain.gain.setTargetAtTime(mix[name]*(name==='wind'||name==='leaves'?this.gustWave:1),now,.3);
    }
    this.layers.wind.filter.frequency.setTargetAtTime(mix.windCutoff*(.82+gust*.23),now,.58);
    this.layers.leaves.filter.frequency.setTargetAtTime((1500+1150*gust)*(1-unit(state.snowCover)*.35),now,.45);
    this.layers.river.panner?.pan.setTargetAtTime(mix.riverPan,now,.3);
    if(now>=this.nextBird){
      this.nextBird=now+1.5+this.random()*5;
      if(this.random()<mix.birds)this.call('bird',mix.birds,now+.025);
    }
    if(now>=this.nextInsect){
      this.nextInsect=now+1+this.random()*3.4;
      if(this.random()<mix.insects)this.call('insect',mix.insects,now+.025);
    }
  }

  stop() {
    if(!this.active)return;
    const now=this.ctx.currentTime;
    this.active=false;this.lightning=false;
    this.output.gain.setTargetAtTime(0,now,.075);
    for(const layer of Object.values(this.layers)){
      layer.gain.gain.setTargetAtTime(0,now,.075);
      layer.source.addEventListener('ended',()=>{
        layer.source.disconnect();layer.filter.disconnect();layer.gain.disconnect();layer.panner?.disconnect();
      },{once:true});
      try{layer.source.stop(now+.35);}catch{/* already ended */}
    }
    this.layers={};
    for(const voice of this.transients){
      // Cancel even delayed thunder; no old effects leak into a future Earth visit.
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0,now,.05);
      try{voice.source.stop(now+.13);}catch{/* already ended */}
    }
    this.transients.clear();
  }

  dispose() {
    this.stop();
    this.exterior.disconnect();this.muffle.disconnect();this.output.disconnect();
  }
}
