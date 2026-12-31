import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEnvironmentPhenomena, PHENOMENA, phenomenonFrame} from './environmentPhenomena';

test('phenomena have unique landmarks far beyond the Solar System',()=>{
  assert.equal(new Set(PHENOMENA.map(p=>p.name)).size,PHENOMENA.length);
  for(const p of PHENOMENA){
    assert.ok(p.distance>10000);
    assert.ok(p.diameter/p.distance<.24);
    assert.ok(Math.hypot(...p.direction)>.8);
    assert.ok(p.opacity>0&&p.opacity<=1);
  }
});

test('phenomena frame remains finite and bounded over long runtime',()=>{
  for(const t of [0,100,99999,-100,NaN]){
    const frame=phenomenonFrame(t,.4,9);
    assert.ok(frame.angle>=0 && frame.angle<Math.PI*2);
    assert.ok(frame.motion>=.86 && frame.motion<=1);
    assert.ok(frame.brightness>=1 && frame.brightness<=1.3);
  }
});

test('cutscene hides ambient wonders without overriding user visibility',()=>{
  const f=createEnvironmentPhenomena(true);
  assert.equal(f.group.children.length,3);
  f.update(2,0.5,true);assert.equal(f.group.visible,false);
  f.update(3,0.5,false);assert.equal(f.group.visible,true);
  f.setVisible(false);
  f.update(5,1,true);f.update(6,1,false);assert.equal(f.group.visible,false);
  f.setVisible(true);f.update(8,0,false);assert.equal(f.group.visible,true);
  f.dispose();
});
