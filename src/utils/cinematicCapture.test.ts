import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveCinemaCaptureDimensions} from './cinematicCapture';

test('a supported 4K cinema frame is genuinely 3840×2160',()=>{
  assert.deepEqual(resolveCinemaCaptureDimensions(2160,16/9,{maxDimension:8192,maxPixels:8_294_400}),{width:3840,height:2160});
});
test('software/mobile and texture limits downscale output safely while preserving composition',()=>{
  const output=resolveCinemaCaptureDimensions(2160,16/9,{maxDimension:1024,maxPixels:650000});
  assert.ok(output.width<=1024&&output.height<=1024&&output.width*output.height<=650000);
  assert.ok(Math.abs(output.width/output.height-16/9)<.02);
  assert.equal(output.width%2,0);assert.equal(output.height%2,0);
});
test('wide cinematic ratio cannot exceed the GPU pixel budget',()=>{
  const output=resolveCinemaCaptureDimensions(2160,2.39,{maxDimension:8192,maxPixels:8_294_400});
  assert.ok(output.width*output.height<=8_294_400);
  assert.ok(Math.abs(output.width/output.height-2.39)<.01);
});

test('capture restores camera and live composer even if rendering fails',async()=>{
  const {Vector2,PerspectiveCamera}=await import('three');
  const {captureCinemaFrame}=await import('./cinematicCapture');
  const camera=new PerspectiveCamera(42,16/9,.1,1000);
  let dpr=1.25,w=1280,h=720,cpDpr=1.25,cpW=1280,cpH=720,renderCalls=0,restored=false;
  const canvas={width:0,height:0,getContext:()=>({drawImage(){}}),toBlob:(cb:(b:Blob)=>void)=>cb(new Blob(['frame']))};
  const renderer={getSize:(v:InstanceType<typeof Vector2>)=>v.set(w,h),getPixelRatio:()=>dpr,
    getDrawingBufferSize:(v:InstanceType<typeof Vector2>)=>v.set(w*dpr,h*dpr),
    getContext:()=>({isContextLost:()=>false,getParameter:()=>4096,MAX_RENDERBUFFER_SIZE:1}),
    capabilities:{maxTextureSize:4096},domElement:canvas,setPixelRatio:(v:number)=>{dpr=v;},
    setSize:(a:number,b:number)=>{w=a;h=b;}};
  const composer={passes:[],setPixelRatio:(v:number)=>{cpDpr=v;},
    setSize:(a:number,b:number)=>{cpW=a;cpH=b;},
    render(){renderCalls++;if(renderCalls===1)throw new Error('test capture failure');}};
  const previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),previousDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'window',{configurable:true,value:{matchMedia:()=>({matches:false})}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>canvas}});
  try {
    await assert.rejects(captureCinemaFrame({renderer:renderer as never,composer:composer as never,camera,requestedHeight:1440,software:true,fov:55,aspect:2.39,
      afterRestore:(width,height)=>{restored=true;assert.equal(width,1600);assert.equal(height,900);}}),/test capture failure/);
    assert.equal(dpr,1.25);assert.equal(w,1280);assert.equal(h,720);
    assert.equal(cpDpr,1.25);assert.equal(cpW,1280);assert.equal(cpH,720);
    assert.equal(camera.fov,42);assert.equal(camera.aspect,16/9);assert.ok(restored);
  } finally {
    if(previousWindow)Object.defineProperty(globalThis,'window',previousWindow);else delete (globalThis as {window?:unknown}).window;
    if(previousDocument)Object.defineProperty(globalThis,'document',previousDocument);else delete (globalThis as {document?:unknown}).document;
  }
});
