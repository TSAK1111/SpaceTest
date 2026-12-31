import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CATACLYSM_PHASES,CATACLYSM_TOTAL,CATACLYSM_IMPACT_TIME,cataclysmFrameAt,advanceCataclysm,blastFrontRadius,planetBlastScale,impactFlash,cataclysmCameraPose} from './cosmicCataclysm';

test('eight stages are continuous and replay begins at approach',()=>{
  let t=0;
  for(let i=0;i<CATACLYSM_PHASES.length;i++){
    const f=cataclysmFrameAt(t+1e-7);assert.equal(f.index,i);assert.ok(f.progress<1e-5);
    t+=CATACLYSM_PHASES[i].duration;
  }
  assert.equal(cataclysmFrameAt(CATACLYSM_TOTAL).phase,'complete');
  assert.equal(cataclysmFrameAt(0).phase,'approach');
});
test('impact seek begins at flash and blast age is continuous',()=>{
  assert.equal(cataclysmFrameAt(CATACLYSM_IMPACT_TIME).phase,'flash');
  assert.equal(cataclysmFrameAt(CATACLYSM_IMPACT_TIME).blastAge,0);
  for(let t=0;t<CATACLYSM_TOTAL;t+=.05)assert.ok(cataclysmFrameAt(t+.05).blastAge>=cataclysmFrameAt(t).blastAge);
});
test('blast destroys inner bodies ahead of outer bodies',()=>{
  assert.equal(planetBlastScale(168,0),1);
  assert.ok(planetBlastScale(72,1.2)<planetBlastScale(1000,1.2));
  assert.ok(blastFrontRadius(6.7)>1100);
  assert.ok(blastFrontRadius(6.7)-blastFrontRadius(5.7)<blastFrontRadius(1)-blastFrontRadius(0));
  assert.equal(planetBlastScale(1000,8),0);
});
test('low-FPS sequence advances wall time, resumed tabs cannot skip phases',()=>{
  let time=0;for(let i=0;i<40;i++)time=advanceCataclysm(time,.25);
  assert.equal(time,10);assert.equal(cataclysmFrameAt(time).phase,'shock');
  assert.equal(advanceCataclysm(0,90),.4);
});
test('light transient is single, bounded and softer for reduced-motion mode',()=>{
  for(let t=0;t<CATACLYSM_TOTAL;t+=.02){
    const frame=cataclysmFrameAt(t);const normal=impactFlash(frame,false),reduced=impactFlash(frame,true);
    assert.ok(normal<=.35&&normal>=0&&reduced<=normal);
    if(frame.phase!=='flash'&&frame.phase!=='rebirth')assert.equal(normal,0);
  }
});
test('camera remains outside the stellar core and pulls back for expanding shell',()=>{
  const out={x:0,y:0,z:0,fov:0};
  for(let t=0;t<CATACLYSM_TOTAL;t+=.1){cataclysmCameraPose(cataclysmFrameAt(t),false,out);assert.ok(Math.hypot(out.x,out.y,out.z)>250);assert.ok(out.fov>=34&&out.fov<=66);}
  cataclysmCameraPose(cataclysmFrameAt(CATACLYSM_IMPACT_TIME+6.6),false,out);assert.ok(Math.hypot(out.x,out.y,out.z)>2600);
});
