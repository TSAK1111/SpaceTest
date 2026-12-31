import {test} from 'node:test';
import assert from 'node:assert/strict';
import {autoEarthWeatherAt,createEarthWeatherController,earthWeatherVisibility,EARTH_WEATHER_MODES} from './earthWeather';
test('manual modes interpolate and preserve wet ground during clear recovery',()=>{
 const c=createEarthWeatherController('clear');const s=c.state;
 c.setMode('rain');const first=c.update(.05);assert.equal(s,first);assert.ok(s.rain>0&&s.rain<.1);
 for(let i=0;i<600;i++)c.update(.1);assert.ok(s.rain>.70&&s.wet>.9);
 c.setMode('clear');for(let i=0;i<100;i++)c.update(.1);assert.ok(s.rain<.03&&s.wet>.4);
 assert.equal(s.activeMode,'clear');
});
test('auto follows deterministic clear, overcast, rain and eventual thunder',()=>{
 assert.equal(autoEarthWeatherAt(0),'clear');assert.equal(autoEarthWeatherAt(50),'overcast');
 assert.equal(autoEarthWeatherAt(100),'rain');
 const observed=new Set(Array.from({length:500},(_,i)=>autoEarthWeatherAt(i)));
 for(const mode of EARTH_WEATHER_MODES.filter(m=>m!=='auto'))assert.ok(observed.has(mode as never));
});
test('thunder is intermittent and reduced motion eliminates lightning',()=>{
 const c=createEarthWeatherController('thunder');let count=0;
 for(let i=0;i<5000;i++){const s=c.update(.05);if(s.lightning>.1)count++;assert.ok(s.lightning<=.74);}
 assert.ok(count>0&&count<500);
 assert.equal(c.update(.05,0,true).lightning,0);
});
test('storm and fog lower optical visibility while clear retains long vistas',()=>{
 assert.ok(earthWeatherVisibility({fog:0,rain:0})>1000);
 assert.ok(earthWeatherVisibility({fog:.94,rain:0})<70);
 assert.ok(earthWeatherVisibility({fog:.5,rain:1})<110);
});

test('selectable snow accumulates independently, melts slowly and reduces visibility',()=>{
 const c=createEarthWeatherController('clear');c.setMode('snow');
 const s=c.update(.1);assert.ok(s.snow>0&&s.snow<.2);assert.ok(s.snowCover>0&&s.snowCover<.05);
 for(let i=0;i<200;i++)c.update(.1);
 assert.ok(s.snow>.9&&s.snowCover>.8&&s.rain===0);
 assert.ok(earthWeatherVisibility(s)<100);
 c.setMode('clear');for(let i=0;i<100;i++)c.update(.1);
 assert.ok(s.snow<.01&&s.snowCover>.6);assert.ok(s.wet>.1);
 c.setMode('rain');for(let i=0;i<600;i++)c.update(.1);
 assert.ok(s.snowCover<.05&&s.wet>.8);
});
