import * as THREE from 'three';
import { CINEMATIC_LENS_GLSL } from './cinematicLens';

export interface FilterPreset {
  color: [number, number, number];
  strength: number;
}

export const FILTER_PRESETS: Record<string, FilterPreset> = {
  default: { color: [1.0, 1.0, 1.0], strength: 0.0 },
  blue:    { color: [0.45, 0.85, 1.45], strength: 0.65 },
  pink:    { color: [1.45, 0.40, 1.25], strength: 0.72 },
  amber:   { color: [1.35, 0.95, 0.45], strength: 0.65 },
  emerald: { color: [0.45, 1.35, 0.75], strength: 0.65 },
  cyber:   { color: [0.35, 1.15, 1.35], strength: 0.80 }
};

export const CinematicColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uBrightness: { value: 0.0 },
    uContrast: { value: 1.08 },
    uExposure: { value: 0.96 },
    uSaturation: { value: 1.12 },
    uGlowBoost: { value: 0.0 },
    uFilterColor: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uFilterStrength: { value: 0.0 },
    uVignette: { value: 0.72 },
    uCinematicBars: { value: 0.0 },
    uCinemaAspect: { value: 2.39 },
    uFlashColor: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uFlashIntensity: { value: 0.0 },
    uChroma: { value: 0.0004 },
    uTime: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uCinematicAmount: { value: 0.0 },
    uLensQuality: { value: 1.0 },
    uReducedMotion: { value: 0.0 },
    uEarthPaper: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uBrightness;
    uniform float uContrast;
    uniform float uExposure;
    uniform float uSaturation;
    uniform float uGlowBoost;
    uniform vec3 uFilterColor;
    uniform float uFilterStrength;
    uniform float uVignette;
    uniform float uCinematicBars;
    uniform float uCinemaAspect;
    uniform vec3 uFlashColor;
    uniform float uFlashIntensity;
    uniform float uChroma;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uCinematicAmount;
    uniform float uLensQuality;
    uniform float uReducedMotion;
    uniform float uEarthPaper;
    varying vec2 vUv;

    ${CINEMATIC_LENS_GLSL}

    float filmHash(vec2 p) {
      // Interleaved gradient noise: no expensive trig in the full-screen pass.
      return fract(52.9829189 * fract(dot(p + floor(uTime * 12.0) * 0.75487766, vec2(0.06711056, 0.00583715))));
    }

    // ACES-inspired filmic shoulder rolloff prevents blown-out solar & highlight clipping
    vec3 softRolloff(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      if (uCinematicBars > 0.5) {
        float aspect = uResolution.x / max(1.0, uResolution.y);
        float targetAspect = clamp(uCinemaAspect, 0.50, 4.0);
        float ratio = aspect/targetAspect;
        // Letterbox portrait/standard displays, pillarbox wider ones; exact
        // capture output aspect is unmasked (allow a one-pixel rounding error).
        float barHeight = ratio < 0.998 ? (1.0-ratio)*0.5 : 0.0;
        float barWidth = ratio > 1.002 ? (1.0-1.0/ratio)*0.5 : 0.0;
        if (vUv.y < barHeight || vUv.y > 1.0-barHeight ||
            vUv.x < barWidth || vUv.x > 1.0-barWidth) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }
      }

      // Keep exploration/anamorphic-only behavior bit-for-bit unchanged.
      // During the actual Cinema director mode, switch to the HDR lens-grade
      // pipeline; fractional amounts support brief smooth transitions.
      if (uCinematicAmount >= 0.999) {
        gl_FragColor = vec4(renderCinemaGrade(vUv), 1.0);
        return;
      }
      vec2 uvCenter = vUv - vec2(0.5);
      float dist = length(uvCenter);

      // Subtle radial chromatic aberration (amplified dynamically on music drops & supernova)
      vec3 baseCol;
      if (uChroma > 0.00018) {
        vec2 offset = uvCenter * dist * uChroma * 1.85;
        baseCol.r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
        baseCol.g = texture2D(tDiffuse, vUv).g;
        baseCol.b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
      } else {
        baseCol = texture2D(tDiffuse, vUv).rgb;
      }

      // Refined horizontal anamorphic starlight streak strictly on extreme highlights
      if (uGlowBoost > 0.001) {
        vec2 texel = vec2(1.0 / max(1.0, uResolution.x), 0.0);
        vec3 s1 = max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + texel * 10.0, 0.0, 1.0)).rgb - 0.88);
        vec3 s2 = max(vec3(0.0), texture2D(tDiffuse, clamp(vUv - texel * 10.0, 0.0, 1.0)).rgb - 0.88);
        vec3 s3 = max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + texel * 24.0, 0.0, 1.0)).rgb - 0.92);
        vec3 s4 = max(vec3(0.0), texture2D(tDiffuse, clamp(vUv - texel * 24.0, 0.0, 1.0)).rgb - 0.92);
        vec3 streak = min(vec3(0.65), (s1 + s2) * 0.11 + (s3 + s4) * 0.06);
        baseCol += streak * vec3(0.76, 0.90, 1.12) * min(0.55, uGlowBoost * 0.42);
      }

      baseCol = max(vec3(0.0), baseCol) * uExposure;
      baseCol += uBrightness;

      // Hue-preserving filmic shoulder. Applying a separate ACES curve per
      // channel desaturates intense sunsets and coloured nebulae; scale RGB
      // by the peak channel instead. Preserve the black toe so faint dust
      // lanes, night-side planets and pinpoint stars survive contrast.
      baseCol = max(baseCol, vec3(0.0));
      float peak = max(baseCol.r, max(baseCol.g, baseCol.b));
      float mappedPeak = softRolloff(vec3(peak)).r;
      float shoulderMix = smoothstep(0.18, 0.95, peak);
      baseCol *= mix(1.0, mappedPeak / max(peak, 0.0001), shoulderMix);
      baseCol = clamp(baseCol, 0.0, 1.0);
      float luma = dot(baseCol, vec3(0.2126, 0.7152, 0.0722));
      float contrastCurve = clamp(luma + (uContrast-1.0)*4.0*luma*(1.0-luma)*(luma-0.5), 0.0, 1.0);
      baseCol *= contrastCurve / max(luma, 0.0001);
      luma = contrastCurve;

      // Subtle IMAX split-toning: cool deep-space shadows, restrained warm sunlit highlights
      vec3 coolShadow = vec3(0.96, 0.99, 1.05);
      vec3 warmHighlight = vec3(1.03, 1.00, 0.96);
      baseCol *= mix(coolShadow, warmHighlight, smoothstep(0.22, 0.85, luma));

      baseCol = mix(vec3(luma), baseCol, uSaturation);

      vec3 tinted = baseCol * uFilterColor;
      baseCol = mix(baseCol, tinted, uFilterStrength);

      baseCol = mix(baseCol, uFlashColor, uFlashIntensity);

      float vig = 1.0 - smoothstep(0.24, 0.98, dist * uVignette);
      baseCol *= clamp(vig, 0.0, 1.0);

      // Subtle temporally stable dither, concentrated in midtones instead of
      // injecting visible grain into the black background.
      float grain = (filmHash(floor(vUv * uResolution)) - 0.5) * 0.0025 * smoothstep(0.006, 0.20, luma);
      baseCol = clamp(baseCol + grain, 0.0, 1.0);

      // Surface Earth only: stable paper grain and pigment pooling at two
      // scales. Keep highlights airy and darks ink-like without recoloring
      // the authored terrain or dropping contrast at night.
      if (uEarthPaper > 0.5) {
        vec2 paperPx = vUv * vec2(1000.0 * uResolution.x/max(uResolution.y,1.0),1000.0);
        float fibre = fract(52.9829189 * fract(dot(floor(paperPx),vec2(.06711056,.00583715))))-.5;
        float wash = sin(paperPx.x*.047+sin(paperPx.y*.052)*1.8)*sin(paperPx.y*.037+sin(paperPx.x*.018));
        float paperLuma=dot(baseCol,vec3(.2126,.7152,.0722));
        float pigment=smoothstep(.04,.32,paperLuma)*(1.0-smoothstep(.77,1.0,paperLuma));
        baseCol+=fibre*.027*smoothstep(.06,.8,paperLuma) + wash*.013*pigment;
        vec3 ink=vec3(.92,.88,1.03);
        baseCol*=mix(ink,vec3(1.008,1.003,.986),smoothstep(.12,.72,paperLuma));
        baseCol=clamp(baseCol,0.,1.);
      }

      if (uCinematicAmount > 0.001) {
        baseCol = mix(baseCol, renderCinemaGrade(vUv), clamp(uCinematicAmount,0.0,1.0));
      }
      gl_FragColor = vec4(baseCol, 1.0);
    }
  `
};

export const BlackHoleAccretionShader = {
  uniforms: {
    uTime: { value: 0.0 },
    uIntensity: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vLocalPos;
    void main() {
      vUv = uv;
      vLocalPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uIntensity;
    varying vec2 vUv;
    varying vec3 vLocalPos;

    void main() {
      float r = length(vLocalPos.xy);
      float angle = atan(vLocalPos.y, vLocalPos.x);
      float normR = clamp((r - 22.0) / 165.0, 0.0, 1.0);

      // Swirling relativistic plasma filaments
      float spiral1 = sin(angle * 4.0 - normR * 14.0 + uTime * 3.8);
      float spiral2 = cos(angle * 7.0 - normR * 22.0 + uTime * 5.2);
      float streak = 0.5 + 0.3 * spiral1 + 0.2 * spiral2;

      // Relativistic Doppler beaming (brighter on the approaching side)
      float doppler = 0.70 + 0.42 * cos(angle + 0.4);

      vec3 innerHot = vec3(1.0, 0.98, 0.90);
      vec3 midGold = vec3(1.0, 0.52, 0.16);
      vec3 outerCyan = vec3(0.22, 0.78, 1.0);
      vec3 outerMagenta = vec3(0.90, 0.22, 0.70);

      vec3 col = mix(innerHot, midGold, smoothstep(0.0, 0.36, normR));
      col = mix(col, mix(outerMagenta, outerCyan, 0.5 + 0.5 * sin(angle * 2.0 + uTime)), smoothstep(0.32, 0.92, normR));

      float innerEdge = smoothstep(0.0, 0.08, normR);
      float outerFade = 1.0 - smoothstep(0.60, 1.0, normR);
      float alpha = innerEdge * outerFade * (0.48 + 0.52 * streak) * uIntensity;

      gl_FragColor = vec4(col * doppler * (1.28 + streak * 0.85), clamp(alpha, 0.0, 0.95));
    }
  `
};

export const SunShader = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vPosition = position;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float time;
    uniform float uSolarShear;
    uniform vec3 sunTint;
    uniform vec3 uCoreColor;
    uniform vec3 uRimColor;
    uniform float uGranuleScale;
    uniform float uTurbulenceSpeed;
    uniform float uSpotCoverage;
    uniform float uFlareActivity;
    uniform float uAudioBoost;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v) {
      const vec2 C = vec2(1.0/6.0, 1.0/3.0);
      const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i  = floor(v + dot(v, C.yyy));
      vec3 x0 = v - i + dot(i, C.xxx);
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min(g.xyz, l.zxy);
      vec3 i2 = max(g.xyz, l.zxy);
      vec3 x1 = x0 - i1 + C.xxx;
      vec3 x2 = x0 - i2 + C.yyy;
      vec3 x3 = x0 - D.yyy;
      i = mod289(i);
      vec4 p = permute(permute(permute(
                i.z + vec4(0.0, i1.z, i2.z, 1.0))
              + i.y + vec4(0.0, i1.y, i2.y, 1.0))
              + i.x + vec4(0.0, i1.x, i2.x, 1.0));
      float n_ = 0.142857142857;
      vec3 ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_);
      vec4 x = x_ * ns.x + ns.yyyy;
      vec4 y = y_ * ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4(x.xy, y.xy);
      vec4 b1 = vec4(x.zw, y.zw);
      vec4 s0 = floor(b0)*2.0 + 1.0;
      vec4 s1 = floor(b1)*2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
      vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
      vec3 p0 = vec3(a0.xy, h.x);
      vec3 p1 = vec3(a0.zw, h.y);
      vec3 p2 = vec3(a1.xy, h.z);
      vec3 p3 = vec3(a1.zw, h.w);
      vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
      m = m * m;
      return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
    }

    void main() {
      float t = time * uTurbulenceSpeed;
      float gScale = max(0.45, uGranuleScale);

      // The mesh carries the equatorial period. This extra sampling phase
      // lags higher latitudes using the same signed axial clock (25–36 days),
      // not the faster independent convection animation.
      vec3 dirN = normalize(vPosition);
      float latSq = dirN.y * dirN.y;
      float diffAngle = uSolarShear * latSq;
      float cA = cos(diffAngle);
      float sA = sin(diffAngle);
      vec3 shearedPos = vec3(
        vPosition.x * cA - vPosition.z * sA,
        vPosition.y,
        vPosition.x * sA + vPosition.z * cA
      );
      vec3 nPos = shearedPos * gScale;

      // Dual-scale domain-warped convective plasma granulation (incandescent domes + dark intergranular lanes)
      vec3 warp = vec3(
        snoise(nPos * 0.042 + vec3(t * 0.14, 0.0, 0.0)),
        snoise(nPos * 0.042 + vec3(0.0, t * 0.12, 3.7)),
        snoise(nPos * 0.042 + vec3(2.1, 0.0, -t * 0.15))
      ) * 5.0;

      vec3 p = nPos + warp;
      float n1 = snoise(p * 0.065 + vec3(0.0, 0.0, t * 0.25));
      float n2 = snoise(p * 0.158 - vec3(t * 0.20, 0.0, 0.0));
      // Frequency filtering keeps close-up convection crisp without busy
      // boiling alias patterns at orbital distances. Skip high-frequency
      // samples completely if their footprint is too fine to resolve.
      float footprint = length(fwidth(nPos));
      float detailFade = 1.0 - smoothstep(1.6, 3.5, footprint);
      float fineFade = 1.0 - smoothstep(0.9, 2.2, footprint);
      float n3 = detailFade > 0.005 ? snoise(nPos * 0.38 + vec3(0.0, t * 0.15, 0.0)) * detailFade : 0.0;
      float n4 = fineFade > 0.005 ? snoise(p * 0.56 - vec3(0.0, t * 0.11, t * 0.10)) * fineFade : 0.0;

      // Sharp convective cell lanes (dark cool intergranular boundaries contrasting bright plasma domes)
      float cellRaw = abs(snoise(p * 0.28 + vec3(t * 0.09, -t * 0.07, 0.0)));
      float cellDome = smoothstep(0.06, 0.58, cellRaw);
      float ridges = 1.0 - smoothstep(0.0, 0.36, cellRaw);
      float superCell = smoothstep(-0.2, 0.65, n1);
      float granules = cellDome * 0.42 + superCell * 0.34 + n2 * 0.22 + n3 * 0.12 + n4 * 0.06;

      // Active-latitude magnetic faculae networks & realistic sunspot umbra/penumbra groups
      float activeBelt = exp(-pow((abs(dirN.y) - 0.25) * 3.0, 2.0));
      float spotField = snoise(nPos * 0.046 - vec3(t * 0.042, t * 0.022, 0.0));
      float spotDetail = snoise(nPos * 0.12 + vec3(0.0, -t * 0.03, 0.0)) * 0.24;
      float spotThresh = mix(-0.92, -0.24, clamp(uSpotCoverage, 0.0, 1.0) * (0.45 + activeBelt * 0.78));
      float spotPattern = spotField + spotDetail;
      float umbra = 1.0 - smoothstep(spotThresh - 0.15, spotThresh + 0.045, spotPattern);
      float penumbra = (1.0 - smoothstep(spotThresh + 0.035, spotThresh + 0.25, spotPattern)) * (1.0 - umbra);
      float activePlage = smoothstep(0.32, 0.80, n1 + n2 * 0.45) * (0.45 + activeBelt * 0.60) * uFlareActivity;

      // Incandescent magnetic plasma filaments & bright flare knots
      float filament = pow(clamp(1.0 - abs(snoise(p * 0.092 + vec3(t * 0.14, -t * 0.10, 0.0))), 0.0, 1.0), 5.5);

      vec3 deepLane = mix(uRimColor * 0.42, sunTint * 0.48, 0.55);
      vec3 midSurface = sunTint * 1.12;
      vec3 hotCore = uCoreColor;
      vec3 spotUmbra = sunTint * 0.09;
      vec3 spotPenumbra = mix(spotUmbra, deepLane, 0.62);

      float heat = clamp(granules * 0.84 + activePlage * 0.34 + filament * 0.30 * uFlareActivity, 0.0, 1.0);
      vec3 col = mix(deepLane, midSurface, smoothstep(0.08, 0.55, heat));
      col = mix(col, hotCore, smoothstep(0.42, 0.96, heat));

      // Bright incandescent magnetic faculae veins
      col += mix(uRimColor, hotCore, 0.72) * ridges * 0.13 * (0.5 + uFlareActivity * 0.5);
      // Dark magnetic sunspot umbra with striated penumbra rim
      col = mix(col, spotPenumbra, penumbra * 0.70);
      col = mix(col, spotUmbra, umbra * 0.92);

      // Physically based solar limb darkening (deeper orange/red edge, hot core)
      vec3 viewDir = normalize(vViewPosition);
      float ndotv = max(0.0, dot(vNormal, viewDir));
      float limbDarkening = pow(ndotv, 0.52);
      col = mix(col * uRimColor * 1.15, col, mix(0.25, 1.0, limbDarkening));
      col *= mix(0.56, 1.06, limbDarkening);

      // Delicate fiery chromospheric rim glow hugging the horizon
      float rim = 1.0 - ndotv;
      float boost = 1.0 + uAudioBoost * 0.38;
      float rimWave = 0.78 + 0.22 * snoise(dirN * 7.5 + vec3(t * 0.65, -t * 0.45, 0.0));
      col += (uRimColor * 1.25 + uCoreColor * 0.20) * pow(rim, 4.3) * rimWave * (0.76 + uFlareActivity * 0.28) * boost;
      col *= (1.0 + uAudioBoost * 0.14);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export const SunChromosphereShader = {
  vertexShader: `
    uniform float uTime;
    uniform float uTurbulenceSpeed;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;
    void main() {
      vec3 dir = normalize(position);
      float w1 = sin(dir.x * 16.0 + uTime * uTurbulenceSpeed * 2.4) * cos(dir.z * 14.0 - uTime * uTurbulenceSpeed * 1.9);
      float w2 = sin(dir.y * 22.0 - uTime * uTurbulenceSpeed * 3.1 + dir.x * 9.0);
      float spicule = (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5;
      vec3 displaced = position + dir * spicule * 0.75;
      vNormal = normalize(normalMatrix * normal);
      vPosition = dir;
      vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uRimColor;
    uniform vec3 uCoreColor;
    uniform float uFlareActivity;
    uniform float uAudioBoost;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;

    void main() {
      vec3 viewDir = normalize(vViewPosition);
      float ndotv = clamp(dot(vNormal, viewDir), 0.0, 1.0);
      // Narrow boiling ring hugging the photosphere limb (breaks up smooth marble edge!)
      float rim = pow(1.0 - ndotv, 2.4) * smoothstep(0.0, 0.25, 1.0 - ndotv);
      float ang = atan(vPosition.y, vPosition.x);
      float lat = vPosition.z;
      float tongues =
        0.52 +
        0.26 * sin(ang * 19.0 + lat * 12.0 + uTime * 2.2) +
        0.16 * cos(ang * 33.0 - lat * 18.0 - uTime * 3.4) +
        0.12 * sin(ang * 47.0 + uTime * 4.1);
      float flame = clamp(tongues, 0.0, 1.0);
      float alpha = clamp(rim * flame * (0.58 + uFlareActivity * 0.28) * (1.0 + uAudioBoost * 0.25), 0.0, 0.85);
      vec3 col = mix(uRimColor * 1.25, uCoreColor * 1.05, pow(flame, 2.0) * 0.55);
      gl_FragColor = vec4(col, alpha);
    }
  `
};

export const SunCoronaShader = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vPosition = position;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float time;
    uniform vec3 coronaColor;
    uniform float uStreamerContrast;
    uniform float uOpacityScale;
    uniform float uAudioBoost;
    varying vec3 vNormal;
    varying vec3 vPosition;
    varying vec3 vViewPosition;

    void main() {
      // BackSide sphere: ndotv is 1.0 near center (sun disk) and 0.0 at outer edge!
      // Using smooth falloff toward ndotv=0 eliminates the hard outer bubble edge completely.
      vec3 viewDir = normalize(vViewPosition);
      float ndotv = clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0);
      float radialFade = pow(smoothstep(0.02, 0.96, ndotv), 2.55);
      float softHalo = pow(smoothstep(0.0, 0.9, ndotv), 1.65) * 0.32;

      // Delicate radial coronal streamers & equatorial helmet plumes
      float angle = atan(vPosition.y, vPosition.x);
      float lat = atan(vPosition.z, length(vPosition.xy));
      float eqBand = 0.78 + 0.30 * exp(-lat * lat * 3.0);
      float s1 = sin(angle * 7.0 + lat * 2.4 + time * 0.55);
      float s2 = cos(angle * 13.0 - lat * 4.2 - time * 0.92);
      float s3 = sin(angle * 21.0 + lat * 1.6 + time * 1.25);
      float radial = 1.0 - ndotv;
      float rayCrest = pow(0.5 + 0.5 * sin(angle * 9.0 - time * 0.16 + s1 * 0.7 + radial * 1.35), 4.0);
      float braid = pow(0.5 + 0.5*sin(angle*15.0 + s2*0.85 - radial*2.8), 3.5);
      float streamers = (0.58 + s1 * 0.12 + s2 * 0.08 + s3 * 0.05 +
                        (rayCrest * 0.33 + braid * 0.13) * uStreamerContrast) * eqBand;

      float alpha = clamp((radialFade * streamers + softHalo) * uOpacityScale * (0.90 + uAudioBoost * 0.28), 0.0, 0.78);
      vec3 whiteHot = vec3(1.0, 0.96, 0.88);
      vec3 col = mix(coronaColor * 1.02, whiteHot, pow(ndotv, 4.0) * 0.45);

      gl_FragColor = vec4(col, alpha);
    }
  `
};

export const SolarProminenceShader = {
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uColor;
    uniform vec3 uHotColor;
    uniform float uOpacity;
    uniform float uSpeed;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewPosition;

    void main() {
      // Smoothly fade both footpoints where the magnetic arch plunges into the photosphere
      float archMask = sin(vUv.x * 3.14159265);
      archMask = pow(clamp(archMask, 0.0, 1.0), 0.72);

      // Soft tubular edge fade so plasma loops never look like hard geometry pipes
      vec3 viewDir = normalize(vViewPosition);
      float edgeSoft = pow(clamp(abs(dot(vNormal, viewDir)), 0.0, 1.0), 1.35);

      // Travelling plasma knots flowing along the magnetic field line
      float flow1 = 0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * uSpeed * 3.4 + vUv.y * 6.28318);
      float flow2 = 0.5 + 0.5 * cos(vUv.x * 29.0 + uTime * uSpeed * 2.1 - vUv.y * 12.56636);
      float plasma = 0.45 + 0.35 * flow1 + 0.25 * flow2;

      vec3 col = mix(uColor, uHotColor, pow(flow1, 2.2) * archMask * 0.72);
      float alpha = archMask * edgeSoft * plasma * uOpacity;
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
    }
  `
};

export const EarthNightShader = {
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      vWorldCenter = modelMatrix[3].xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tNightLights;
    uniform vec3 uSunPosition;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;

    void main() {
      vec3 sunDir = normalize(uSunPosition - vWorldPosition);
      float sunFacing = dot(normalize(vWorldPosition-vWorldCenter), sunDir);
      // Smooth twilight transition where city lights ignite right after dusk
      float nightFactor = (1.0 - smoothstep(-0.22, 0.14, sunFacing));

      if (nightFactor <= 0.001) {
        discard;
      }

      vec4 lights = texture2D(tNightLights, vUv);
      vec3 goldenGlow = lights.rgb * vec3(1.35, 1.08, 0.78);
      float intensity = max(lights.r, max(lights.g, lights.b));
      // Mask the actual luminous pixels, never imported opaque black texels.
      // Dense urban centres are neutral-warm while faint suburbs retain amber.
      float core = smoothstep(.36,.86,intensity);
      goldenGlow = mix(goldenGlow, lights.rgb*vec3(1.36,1.23,1.05),core*.56);
      float alpha = smoothstep(0.014,0.20,intensity) * nightFactor * .98;
      gl_FragColor = vec4(goldenGlow*(1.0+core*.16), clamp(alpha, 0.0, 1.0));
    }
  `
};

export const OrbitTrailShader = {
  vertexShader: `
    attribute float aAngle;
    varying float vAngle;
    void main() {
      vAngle = aAngle;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uCurrentAngle;
    uniform float uTrailLength;
    uniform float uDirection;
    uniform float uTime;
    uniform vec3 uBaseColor;
    uniform vec3 uHeadColor;
    uniform float uSelected;
    uniform float uBaseOpacity;
    uniform float uTrailOpacity;
    varying float vAngle;

    #define TWO_PI 6.28318530718

    void main() {
      float diff;
      if (uDirection >= 0.0) {
        diff = mod(uCurrentAngle - vAngle, TWO_PI);
      } else {
        diff = mod(vAngle - uCurrentAngle, TWO_PI);
      }

      float trailFactor = 0.0;
      if (diff <= uTrailLength && uTrailLength > 0.0) {
        float norm = diff / uTrailLength;
        trailFactor = pow(clamp(1.0 - norm, 0.0, 1.0), 1.65);
      }

      // Subtle circulating photon pulses gliding along the entire orbit ring
      float pulseA = pow(0.5 + 0.5 * sin(vAngle * 3.0 - uTime * 0.95 * (uDirection >= 0.0 ? 1.0 : -1.0)), 6.0);
      float pulseB = pow(0.5 + 0.5 * cos(vAngle * 5.0 - uTime * 1.55 * (uDirection >= 0.0 ? 1.0 : -1.0)), 8.0);
      float ambientBeam = (pulseA * 0.30 + pulseB * 0.16) * (0.65 + uSelected * 0.75);

      float headFlare = exp(-pow(diff * 18.0, 2.0)) * 0.42;
      float opacity = clamp(mix(uBaseOpacity + ambientBeam * 0.28, uTrailOpacity, trailFactor) + headFlare * 0.32, 0.0, 1.0);
      vec3 col = mix(uBaseColor * (1.0 + ambientBeam * 0.65), uHeadColor, clamp(pow(trailFactor, 2.0) + headFlare, 0.0, 1.0));

      if (uSelected > 0.5) {
        opacity = max(opacity, mix(0.28, 1.0, trailFactor));
        col = mix(col, vec3(0.10, 1.0, 0.78), 0.38);
      }

      gl_FragColor = vec4(col, opacity);
    }
  `
};

export const OrbitBeamRibbonShader = {
  vertexShader: `
    attribute float aAngle;
    attribute float aSide;
    varying float vAngle;
    varying float vSide;
    void main() {
      vAngle = aAngle;
      vSide = aSide;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uCurrentAngle;
    uniform float uTrailLength;
    uniform float uDirection;
    uniform float uTime;
    uniform vec3 uBaseColor;
    uniform vec3 uHeadColor;
    uniform float uSelected;
    uniform float uBaseOpacity;
    uniform float uTrailOpacity;
    varying float vAngle;
    varying float vSide;

    #define TWO_PI 6.28318530718

    void main() {
      float dirSign = uDirection >= 0.0 ? 1.0 : -1.0;
      float diff = uDirection >= 0.0
        ? mod(uCurrentAngle - vAngle, TWO_PI)
        : mod(vAngle - uCurrentAngle, TWO_PI);

      // Silky Gaussian cross-section falloff (0 at edges, luminous filament at center)
      float crossDist = abs(vSide * 2.0 - 1.0);
      float outerGlow = exp(-crossDist * crossDist * 5.2);
      float innerCore = exp(-crossDist * crossDist * 28.0);

      // Main comet tail behind the planet
      float trailFactor = 0.0;
      if (diff <= uTrailLength && uTrailLength > 0.0) {
        float norm = diff / uTrailLength;
        trailFactor = pow(clamp(1.0 - norm, 0.0, 1.0), 1.55);
      }

      // Harmonic circulating light-beam waves traveling cleanly along the orbital track
      float wavePhase = vAngle - uTime * 0.42 * dirSign;
      float shimmer = 0.72 + 0.28 * sin(diff * 14.0 - uTime * 4.2);
      float bead1 = pow(0.5 + 0.5 * sin(wavePhase * 2.0), 10.0);
      float bead2 = pow(0.5 + 0.5 * sin(vAngle * 4.0 + uTime * 0.28 * dirSign), 12.0);
      float circulatingPulse = (bead1 * 0.52 + bead2 * 0.28) * (0.68 + uSelected * 0.55);

      // Bright tapered bow-head right at the planet's trailing edge
      float headGlow = exp(-pow(diff * 14.0, 2.0));

      float longitudinal = clamp(
        uBaseOpacity * 0.36 +
        circulatingPulse * 0.38 +
        trailFactor * uTrailOpacity * 0.58 * shimmer +
        headGlow * 0.52,
        0.0,
        0.92
      );

      // Keep cross-section sleek when idle, gently blooming near planet head & selected orbit
      float beamWidth = mix(outerGlow * 0.42 + innerCore * 0.75, outerGlow * 0.85 + innerCore * 1.0, max(trailFactor, headGlow * 0.9));
      float alpha = longitudinal * beamWidth * mix(0.58, 1.0, uSelected);

      vec3 accentTint = mix(uBaseColor, vec3(0.08, 0.96, 0.84), uSelected * 0.44);
      vec3 coreTint = mix(accentTint * 1.15, uHeadColor, clamp(trailFactor * 0.55 + headGlow * 0.72 + bead1 * 0.32, 0.0, 1.0));
      vec3 col = mix(accentTint, coreTint, clamp(innerCore * 0.85 + trailFactor * 0.35, 0.0, 1.0));

      if (alpha < 0.004) discard;
      gl_FragColor = vec4(col * 0.96, clamp(alpha, 0.0, 0.78));
    }
  `
};

export const AtmosphereShader = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      vWorldCenter = modelMatrix[3].xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform vec3 uSunPosition;
    uniform float uCoefficient;
    uniform float uPower;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;

    void main() {
      vec3 viewDir = normalize(vViewPosition);
      float ndotv = max(0.0, -dot(vNormal, viewDir));
      // Two optical-depth profiles: a diffuse upper haze and a denser
      // near-limb layer. Both are zero at the actual outer-shell silhouette.
      float haze = pow(smoothstep(0.0, .62, ndotv), max(1.15,uPower*.72));
      float dense = pow(smoothstep(.08,.53,ndotv), max(2.0,uPower*1.5));
      float optical = (haze*.42+dense*.58)*uCoefficient;
      vec3 sunDir = normalize(uSunPosition - vWorldPosition);
      vec3 radial = normalize(vWorldPosition-vWorldCenter);
      float sunFacing = dot(radial, sunDir);
      vec3 worldView = normalize(cameraPosition-vWorldPosition);
      float mu = clamp(dot(worldView,-sunDir),-1.,1.);
      float rayleigh=.75*(1.+mu*mu);
      float mie=pow(max(0.,mu),9.);
      float dayLit=mix(.035,1.04,smoothstep(-.23,.33,sunFacing));
      float terminator=exp(-pow((sunFacing+.035)*5.8,2.0));
      vec3 duskTint=mix(uColor,vec3(1.,.50,.27),.50);
      vec3 faintTint=uColor*vec3(.82,.94,1.12);
      vec3 col=mix(faintTint,mix(uColor,vec3(1.),.12),dense);
      col=mix(col,duskTint,terminator*(.23+.56*mie));
      float illuminate=dayLit*(.74+.26*rayleigh)+terminator*mie*.30;
      float alpha=optical*uIntensity*illuminate;
      gl_FragColor = vec4(col*(1.+dense*.20+mie*.11), clamp(alpha,0.,.86));
    }
  `
};

export const EarthAtmosphereShader = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;
    varying vec3 vViewPosition;
    varying vec3 vLocalPos;
    void main() {
      vLocalPos = normalize(position);
      vNormal = normalize(normalMatrix * normal);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      vWorldCenter = modelMatrix[3].xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 uSunPosition;
    uniform vec3 uAtmoColor;
    uniform vec3 uTwilightColor;
    uniform float uIntensity;
    uniform float uPower;
    uniform float uTime;
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    varying vec3 vWorldCenter;
    varying vec3 vViewPosition;
    varying vec3 vLocalPos;

    void main() {
      vec3 viewDir = normalize(vViewPosition);
      float ndotv = max(0.0, -dot(vNormal, viewDir));
      // Exponential-like upper Rayleigh veil plus denser, narrow lower
      // scattering. Near-side geometry occludes the interior naturally.
      float thin = pow(smoothstep(0.0,.55,ndotv),max(1.2,uPower*.72));
      float dense = pow(smoothstep(.05,.40,ndotv),max(2.5,uPower*1.85));
      float rim=thin*.36+dense*.64;

      // Sun terminator angle in world space
      vec3 sunDir = normalize(uSunPosition - vWorldPosition);
      float sunFacing = dot(normalize(vWorldPosition-vWorldCenter), sunDir);
      float dayFactor = mix(.035,1.06,smoothstep(-.24,.38,sunFacing));
      vec3 worldView = normalize(cameraPosition-vWorldPosition);
      float mu=clamp(dot(worldView,-sunDir),-1.,1.);
      float rayleigh=.75*(1.+mu*mu);
      float forwardScatter=pow(max(0.,mu),9.);
      dayFactor*=.73+.27*rayleigh;

      // Warm golden-amber sunset scattering band right at the twilight terminator
      float terminator = exp(-pow(sunFacing * 4.2, 2.0));
      vec3 upperSky=mix(uAtmoColor,vec3(.20,.40,1.),.27);
      vec3 lowerSky=mix(uAtmoColor,vec3(.42,.78,1.),.38);
      vec3 atmoCol=mix(upperSky,lowerSky,dense);
      float warm=terminator*(.20+forwardScatter*.57)*(.25+.75*dense);
      atmoCol=mix(atmoCol,uTwilightColor,warm);
      atmoCol+=vec3(1.,.53,.22)*terminator*forwardScatter*dense*.16;
      dayFactor+=terminator*forwardScatter*.26;

      // Subtle animated polar aurora curtains (emerald/cyan glow near poles on the night side)
      float lon=atan(vLocalPos.z,vLocalPos.x);
      float wavingOval=.805+.018*sin(lon*5.+uTime*.18)+.012*sin(lon*11.-uTime*.21);
      float polarBand=exp(-pow((abs(vLocalPos.y)-wavingOval)*25.,2.));
      float fold=.5+.5*sin(lon*17.+sin(lon*4.-uTime*.26)*2.4+uTime*.42);
      float ribbon=.38+.62*smoothstep(.30,.90,fold);
      float nightMask=1.-smoothstep(-.34,.03,sunFacing);
      vec3 auroraCol=mix(vec3(.10,.95,.55),vec3(.35,.52,1.),fold*fold*.68);
      float auroraStrength=polarBand*ribbon*nightMask*.28;
      float alpha=rim*uIntensity*dayFactor+auroraStrength*smoothstep(0.,.30,ndotv);
      vec3 finalCol=mix(atmoCol,auroraCol,clamp(auroraStrength*2.,0.,.64));

      gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 1.0));
    }
  `
};

export const PlanetaryRingShader = {
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vWorldPosition;
    varying vec3 vNormal;
    varying vec3 vLocalPos;

    void main() {
      vUv = uv;
      vLocalPos = position;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    uniform sampler2D uRingTexture;
    uniform vec3 uSunPosition;
    uniform vec3 uPlanetCenter;
    uniform float uPlanetRadius;
    uniform float uRingOpacity;
    uniform vec3 uRingTint;
    uniform float uTime;

    varying vec2 vUv;
    varying vec3 vWorldPosition;
    varying vec3 vNormal;
    varying vec3 vLocalPos;

    void main() {
      vec4 texColor = texture2D(uRingTexture, vUv);
      if (texColor.a < 0.015) discard;

      float azimuth = atan(vLocalPos.y, vLocalPos.x);

      // 1. Physically accurate planetary shadow with soft penumbra & warm atmospheric refraction fringe
      vec3 sunToPlanet = uPlanetCenter - uSunPosition;
      vec3 shadowDir = normalize(sunToPlanet);
      vec3 relRingPos = vWorldPosition - uPlanetCenter;
      float projAlongShadow = dot(relRingPos, shadowDir);
      vec3 perpVec = relRingPos - projAlongShadow * shadowDir;
      float perpDist = length(perpVec);

      float shadowFactor = 1.0;
      float penumbraGlow = 0.0;
      if (projAlongShadow > 0.0) {
        shadowFactor = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.045, perpDist);
        penumbraGlow = exp(-pow((perpDist - uPlanetRadius * 1.005) / (uPlanetRadius * 0.045), 2.0));
      }

      // 2. Solar Illumination, Henyey-Greenstein Mie forward scatter & opposition surge
      vec3 toSun = normalize(uSunPosition - vWorldPosition);
      vec3 toCam = normalize(cameraPosition - vWorldPosition);
      float nDotL = abs(dot(vNormal, toSun));
      float backScatter = pow(max(0.0, dot(toSun, toCam)), 4.0) * 0.22;
      float forwardScatter = pow(max(0.0, dot(-toSun, toCam)), 6.5) * 0.48;

      // 3. Spiral density waves & subtle braided shepherd-moon harmonics
      float footprint=max(length(dFdx(vUv)),length(dFdy(vUv)));
      float detailFade=1.-smoothstep(.0008,.006,footprint);
      float fineFade=1.-smoothstep(.00025,.002,footprint);
      float warp=.42*sin(azimuth*3.0+vUv.x*27.0);
      float spiralWave=.97+.03*sin(vUv.x*135.-azimuth*2.+warp+uTime*.12)*detailFade;
      float microRinglets=1.+.055*cos(vUv.x*320.+azimuth*3.+warp)*fineFade;
      // Soft dark spoke-like dust shadows over dense icy bands. Analytic
      // filtering means these remain discernible on close fly-bys, never moiré.
      float spokeAngle=azimuth*6.+sin(azimuth*13.+uTime*.045)*.68;
      float spokes=pow(max(0.,cos(spokeAngle)),12.)*smoothstep(.25,.52,vUv.x)*(1.-smoothstep(.67,.87,vUv.x));
      float spokeMask=1.-spokes*.09*detailFade*smoothstep(.84,.95,uRingOpacity);

      // 4. Delicate circulating solar-glint caustic sweeping across icy micro-facets
      float glintAngle = sin(azimuth * 2.0 - uTime * 0.52 + vUv.x * 9.0);
      float glintBand=pow(max(0.,glintAngle),14.)*.20*detailFade;
      float iceSparkle=pow(.5+.5*sin(azimuth*47.+vUv.x*240.-uTime*.8),10.)*.10*fineFade;
      float lit=mix(.16,1.18,sqrt(nDotL))*shadowFactor;
      float lighting=max(lit,.035)+(forwardScatter+backScatter)*shadowFactor+(glintBand+iceSparkle)*shadowFactor*texColor.a;
      vec3 refractedEdge=vec3(1.,.67,.42)*penumbraGlow*.16*texColor.a;
      vec3 iridescentSheen=mix(vec3(1.),vec3(.91,.97,1.04),smoothstep(.5,1.,vUv.x));
      float icy=smoothstep(.84,.96,uRingOpacity);
      vec3 iceTint=mix(uRingTint,vec3(1.,.985,.95),icy*.64);
      float brightness=dot(texColor.rgb,vec3(.2126,.7152,.0722));
      vec3 ringColor=mix(texColor.rgb,vec3(brightness)*vec3(1.04,1.,.96), icy*.30);
      vec3 finalRgb=ringColor*iceTint*iridescentSheen*lighting*spiralWave*microRinglets*spokeMask+refractedEdge;

      // Gently preserve silky translucency without blowing out dense B-ring ice
      float alpha = clamp(texColor.a * uRingOpacity * (0.94 + glintBand * 0.18), 0.0, 0.98);
      gl_FragColor = vec4(finalRgb, alpha);
    }
  `
};

/** Receiver on the planet's upper cloud deck; shares the radial ring alpha
 * texture with the visible rings, so Cassini and Encke gaps transmit light. */
export const PlanetaryRingShadowShader = {
  vertexShader: `
    varying vec3 vWorld;
    varying vec3 vCenter;
    varying vec3 vAxis;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      vWorld=world.xyz;
      vCenter=modelMatrix[3].xyz;
      vAxis=normalize(modelMatrix[1].xyz);
      gl_Position=projectionMatrix*viewMatrix*world;
    }
  `,
  fragmentShader: `
    uniform sampler2D uRingTexture;
    uniform vec3 uSunPosition;
    uniform float uInnerRadius;
    uniform float uOuterRadius;
    uniform float uShadowStrength;
    varying vec3 vWorld;
    varying vec3 vCenter;
    varying vec3 vAxis;
    void main(){
      vec3 local=vWorld-vCenter;
      vec3 axis=normalize(vAxis);
      vec3 sun=normalize(uSunPosition-vWorld);
      float denom=dot(sun,axis);
      if(abs(denom)<.012)discard;
      float t=-dot(local,axis)/denom;
      if(t<=0.)discard;
      float r=length(local+sun*t);
      float u=(r-uInnerRadius)/max(.001,uOuterRadius-uInnerRadius);
      if(u<=0.||u>=1.)discard;
      float blur=clamp(max(fwidth(u)*1.4,.0015+t*.000055),.0015,.035);
      float density=texture2D(uRingTexture,vec2(u,.5)).a*.50
                   +texture2D(uRingTexture,vec2(u-blur,.5)).a*.25
                   +texture2D(uRingTexture,vec2(u+blur,.5)).a*.25;
      float lit=smoothstep(-.045,.20,dot(normalize(local),sun));
      float opacity=clamp((1.-exp(-density*2.0))*uShadowStrength*lit,0.,.72);
      if(opacity<.003)discard;
      gl_FragColor=vec4(.016,.013,.022,opacity);
    }
  `
};
