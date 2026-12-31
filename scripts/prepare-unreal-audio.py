"""Convert original generated environmental loops and original procedural
footstep design into native Unreal 16-bit PCM assets."""
from pathlib import Path
import math,random,subprocess,wave,struct
root=Path(__file__).resolve().parents[1]
src=root/'unreal/AudioSource'; dst=root/'unreal/Generated/audio';dst.mkdir(parents=True,exist_ok=True)
for name in ('Valley','Orbit'):
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(src/(name+'.ogg')),'-c:a','pcm_s16le','-ar','44100',str(dst/(name+'.wav'))],check=True)
# Native non-musical impact transients based on the terrain-dependent footstep
# system in the original project. Deterministic filters, no borrowed recordings.
for kind,decay,low,grit in [('Grass',.17,.055,.34),('Wood',.105,.032,.21),('Stone',.15,.1,.58)]:
    for variant in range(3):
        rate=24000;length=int(rate*.32);rnd=random.Random(2791+variant*23+len(kind));lo=hi=0.;frames=[]
        for i in range(length):
            t=i/rate;white=rnd.uniform(-1,1);lo=(1-low)*lo+low*white;hi=.65*hi+.35*white
            env=(1-math.exp(-t/.008))*math.exp(-t/decay)*max(0,1-t/.32)
            thud=math.sin(math.tau*(100 if kind=='Wood' else 67)*t)*math.exp(-t/.035)
            crunch=(hi-lo)*grit+lo*.55
            s=(thud*.22+crunch)*env*.50;frames.append(int(max(-1,min(1,s))*32767))
        with wave.open(str(dst/('Step'+kind+str(variant)+'.wav')),'wb') as f:
            f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(struct.pack('<'+'h'*len(frames),*frames))
