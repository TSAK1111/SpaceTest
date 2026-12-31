import { Vector2, type PerspectiveCamera, type WebGLRenderer } from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';

export type CinemaCaptureHeight = 1080 | 1440 | 2160;
export interface CaptureDimensions { width: number; height: number }
export interface CinemaCaptureLimits {
  maxDimension: number;
  maxPixels: number;
}

export function resolveCinemaCaptureDimensions(requestedHeight: CinemaCaptureHeight, aspect: number, limits: CinemaCaptureLimits): CaptureDimensions {
  const h = Number.isFinite(requestedHeight) ? Math.max(1, requestedHeight) : 1080;
  const a = Number.isFinite(aspect) ? Math.max(0.5, Math.min(3.2, aspect)) : 16/9;
  const w = h * a;
  const maxDimension = Number.isFinite(limits.maxDimension) ? Math.max(2, limits.maxDimension) : 4096;
  const maxPixels = Number.isFinite(limits.maxPixels) ? Math.max(4, limits.maxPixels) : 8_294_400;
  const scale = Math.min(1, maxDimension / Math.max(w,h), Math.sqrt(maxPixels / (w*h)));
  // Even dimensions are friendly to tools that convert exported frames to video.
  return {width:Math.max(2,Math.floor(w*scale/2)*2),height:Math.max(2,Math.floor(h*scale/2)*2)};
}

export interface CaptureFrameOptions {
  renderer: WebGLRenderer;
  composer: EffectComposer;
  camera: PerspectiveCamera;
  requestedHeight: CinemaCaptureHeight;
  aspect?: number;
  fov?: number;
  software?: boolean;
  /** Restore mode-specific bloom size or other render targets after capture. */
  afterRestore?: (width:number,height:number)=>void;
  /** Optional additional custom pixel-resolution uniforms. */
  applyResolutionUniforms?: (width:number,height:number)=>void;
}

export interface CinemaCaptureResult extends CaptureDimensions { blob: Blob }

function inferSoftware(renderer:WebGLRenderer) {
  const gl=renderer.getContext();
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const info=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'';
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(info);
}

function syncScreenUniforms(composer: EffectComposer, width:number,height:number) {
  // These are the grading pixel dimensions and the FXAA reciprocal size.
  for (const pass of composer.passes) {
    const uniforms=(pass as unknown as {uniforms?:Record<string,{value:unknown}>}).uniforms;
    if(uniforms?.uResolution?.value instanceof Vector2) uniforms.uResolution.value.set(width,height);
    if(uniforms?.resolution?.value instanceof Vector2) uniforms.resolution.value.set(1/width,1/height);
  }
}

/** Render a genuinely higher-resolution frame, never upscale a screenshot.
 * Changes remain synchronous until the canvas pixels have been copied.
 * The live canvas CSS size, camera and composer state are restored on every exit.
 */
export async function captureCinemaFrame(options:CaptureFrameOptions):Promise<CinemaCaptureResult> {
  const {renderer,composer,camera,requestedHeight,applyResolutionUniforms,afterRestore}=options;
  const previousSize=renderer.getSize(new Vector2());
  const previousDpr=renderer.getPixelRatio();
  const previousAspect=camera.aspect;
  const previousFov=camera.fov;
  const gl=renderer.getContext();
  if(gl.isContextLost()) throw new Error('Contexto WebGL indisponível.');
  const software=options.software??inferSoftware(renderer);
  const mobile=window.matchMedia?.('(pointer: coarse)').matches??false;
  const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  const maxDimension=Math.min(renderer.capabilities.maxTextureSize,Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))||4096,8192);
  const maxPixels=software?1280*720:(mobile&&(!memory||memory<8)||typeof memory==='number'&&memory<=4)?2560*1440:3840*2160;
  const {width,height}=resolveCinemaCaptureDimensions(requestedHeight,options.aspect??16/9,{maxDimension,maxPixels});
  const output=document.createElement('canvas');
  output.width=width;output.height=height;
  const context=output.getContext('2d',{alpha:false});
  if(!context)throw new Error('Não foi possível criar o quadro de saída.');
  let rendered=false;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width,height,false);
    composer.setPixelRatio(1);
    composer.setSize(width,height);
    camera.aspect=width/height;
    if(typeof options.fov==='number' && Number.isFinite(options.fov))camera.fov=Math.max(10,Math.min(120,options.fov));
    camera.updateProjectionMatrix();
    syncScreenUniforms(composer,width,height);
    applyResolutionUniforms?.(width,height);
    composer.render(0);
    context.drawImage(renderer.domElement,0,0,width,height);
    rendered=true;
  } finally {
    renderer.setPixelRatio(previousDpr);
    renderer.setSize(previousSize.x,previousSize.y,false);
    composer.setPixelRatio(previousDpr);
    composer.setSize(previousSize.x,previousSize.y);
    camera.aspect=previousAspect;
    camera.fov=previousFov;
    camera.updateProjectionMatrix();
    const physical=renderer.getDrawingBufferSize(new Vector2());
    syncScreenUniforms(composer,physical.x,physical.y);
    applyResolutionUniforms?.(physical.x,physical.y);
    afterRestore?.(physical.x,physical.y);
    // No stale blank frame between the export and the next animation callback.
    if(!gl.isContextLost()) composer.render(0);
  }
  if(!rendered)throw new Error('O quadro não pôde ser renderizado.');
  const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(new Error('Falha ao codificar PNG.')),'image/png'));
  return {blob,width,height};
}

export function downloadCinemaFrame(result:CinemaCaptureResult, filename='SpaceTest_Cinema') {
  const url=URL.createObjectURL(result.blob);
  const link=document.createElement('a');
  link.href=url;link.download=`${filename}_${result.width}x${result.height}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
