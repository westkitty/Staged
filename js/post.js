// js/post.js — restrained filmic finishing for the living stage.
//
// The scene is rendered once into a linear working target. A soft bright-pass
// and separable bloom feed a final photographic composite with per-world
// exposure, split-tone, vignette and static fine grain. The performance tier
// keeps the same photographic grade but drops HDR, multisampling and bloom;
// unsupported GPUs retain a deliberate direct-performance fallback. No post
// effect is a prerequisite for play or controls.

import * as THREE from 'three';
import { copyLook, lookFor, postSettingsFor } from './artdirection.js';

const FULLSCREEN_VERTEX = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BRIGHT_FRAGMENT = /* glsl */`
uniform sampler2D tInput;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec3 color = texture2D(tInput, vUv).rgb;
  float brightness = max(max(color.r, color.g), color.b);
  float soft = brightness - uThreshold + uKnee;
  soft = clamp(soft, 0.0, 2.0 * uKnee);
  soft = soft * soft / max(0.0001, 4.0 * uKnee);
  float contribution = max(soft, brightness - uThreshold) / max(brightness, 0.0001);
  gl_FragColor = vec4(color * max(contribution, 0.0), 1.0);
}
`;

const BLUR_FRAGMENT = /* glsl */`
uniform sampler2D tInput;
uniform vec2 uDirection;
varying vec2 vUv;
void main() {
  vec3 color = texture2D(tInput, vUv).rgb * 0.2270270270;
  color += texture2D(tInput, vUv + uDirection * 1.3846153846).rgb * 0.3162162162;
  color += texture2D(tInput, vUv - uDirection * 1.3846153846).rgb * 0.3162162162;
  color += texture2D(tInput, vUv + uDirection * 3.2307692308).rgb * 0.0702702703;
  color += texture2D(tInput, vUv - uDirection * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(color, 1.0);
}
`;

const COMPOSITE_FRAGMENT = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uResolution;
uniform float uExposure;
uniform float uBloom;
uniform float uVignette;
uniform float uGrain;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
varying vec2 vUv;

vec3 acesFilmic(vec3 x) {
  const mat3 inputMatrix = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 outputMatrix = mat3(
    vec3( 1.60475, -0.10208, -0.00327),
    vec3(-0.53108,  1.10813, -0.07276),
    vec3(-0.07367, -0.00605,  1.07602)
  );
  x = inputMatrix * x;
  vec3 a = x * (x + 0.0245786) - 0.000090537;
  vec3 b = x * (0.983729 * x + 0.4329510) + 0.238081;
  x = a / b;
  return clamp(outputMatrix * x, 0.0, 1.0);
}

float grainHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 scene = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec3 color = (scene + bloom * uBloom) * (uExposure / 0.6);
  color = acesFilmic(color);

  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, uSaturation);
  color = pow(max(color, 0.0), vec3(uContrast));
  vec3 split = mix(uShadowTint, uHighlightTint, smoothstep(0.08, 0.92, luma));
  color *= split;

  float distanceFromCenter = distance(vUv, vec2(0.5));
  float vignette = smoothstep(0.28, 0.78, distanceFromCenter);
  color *= 1.0 - vignette * uVignette;

  // Spatial grain only. It never crawls, flashes or adds input latency.
  float grain = grainHash(gl_FragCoord.xy) - 0.5;
  float grainMask = smoothstep(0.015, 0.12, luma) * (1.0 - smoothstep(0.45, 0.95, luma) * 0.7);
  color += grain * uGrain * grainMask;

  gl_FragColor = vec4(max(color, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function workingTarget(THREE, width, height, { hdr, samples = 0 }) {
  const target = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
  });
  target.texture.name = hdr ? 'Stage linear HDR' : 'Stage linear';
  target.texture.generateMipmaps = false;
  target.samples = samples;
  return target;
}

function effectTarget(THREE, width, height, hdr, name) {
  const target = workingTarget(THREE, width, height, { hdr, samples: 0 });
  target.texture.name = name;
  target.depthBuffer = false;
  return target;
}

export class StagePostProcessing {
  constructor(renderer) {
    this.renderer = renderer;
    this.look = copyLook('mountains');
    this.tier = 'high';
    this.reducedMotion = false;
    this.settings = postSettingsFor('high', { supported: false });
    this.supported = false;
    this.enabled = false;
    this.targets = [];
    this.sceneTarget = null;
    this.brightTarget = null;
    this.blurTargetA = null;
    this.blurTargetB = null;
    this.width = 1;
    this.height = 1;
    this.sceneInfo = { calls: 0, triangles: 0, points: 0, lines: 0 };
    this._size = null;

    const realRenderer = renderer?.isWebGLRenderer === true;
    const webgl2 = renderer?.capabilities?.isWebGL2 === true;
    const floatTargets = renderer?.extensions?.has?.('EXT_color_buffer_float') === true;
    this.supported = !!(realRenderer && webgl2 && floatTargets);
    if (!this.supported) {
      this.settings = postSettingsFor(this.tier, { supported: false });
      return;
    }

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.postScene.add(this.quad);

    const uniforms = (values) => ({ ...values });
    this.brightMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms({
        tInput: { value: null },
        uThreshold: { value: 1.0 },
        uKnee: { value: 0.55 },
      }),
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BRIGHT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms({
        tInput: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) },
      }),
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.compositeMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms({
        tScene: { value: null },
        tBloom: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uExposure: { value: 1 },
        uBloom: { value: 0.2 },
        uVignette: { value: 0.25 },
        uGrain: { value: 0.01 },
        uSaturation: { value: 1 },
        uContrast: { value: 1 },
        uShadowTint: { value: new THREE.Color(1, 1, 1) },
        uHighlightTint: { value: new THREE.Color(1, 1, 1) },
      }),
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this._size = new THREE.Vector2(1, 1);
    this.setQuality('high');
    this.setSize(1, 1);
  }

  setLook(look) {
    if (!look) return;
    this.look = {
      ...look,
      shadowTint: [...look.shadowTint],
      highlightTint: [...look.highlightTint],
      sunDirection: [...look.sunDirection],
    };
    if (!this.compositeMaterial) return;
    const u = this.compositeMaterial.uniforms;
    u.uExposure.value = look.exposure;
    u.uBloom.value = look.bloom * (this.settings.bloomScaleFactor ?? 1);
    u.uVignette.value = look.vignette;
    u.uGrain.value = this.settings.grain;
    u.uSaturation.value = look.saturation;
    u.uContrast.value = look.contrast;
    u.uShadowTint.value.setRGB(...look.shadowTint);
    u.uHighlightTint.value.setRGB(...look.highlightTint);
  }

  setReducedMotion(reduced) {
    this.reducedMotion = !!reduced;
    this.settings = postSettingsFor(this.tier, {
      supported: this.supported,
      reducedMotion: this.reducedMotion,
    });
    if (this.compositeMaterial) this.compositeMaterial.uniforms.uGrain.value = this.settings.grain;
  }

  syncSizeFromRenderer() {
    if (!this.renderer?.getDrawingBufferSize || !this._size) return;
    this.renderer.getDrawingBufferSize(this._size);
    this.width = Math.max(1, Math.floor(this._size.x));
    this.height = Math.max(1, Math.floor(this._size.y));
  }

  setQuality(tier) {
    this.tier = tier || 'high';
    const previous = this.settings;
    // Quality presets also change the renderer's pixel ratio. Read the new
    // drawing-buffer size before deciding whether targets must be rebuilt.
    this.syncSizeFromRenderer();
    this.settings = postSettingsFor(this.tier, {
      supported: this.supported,
      reducedMotion: this.reducedMotion,
    });
    this.enabled = this.supported && this.settings.enabled;
    if (!this.enabled) {
      this.releaseTargets();
      return this.describe();
    }
    const targetWidth = Math.max(1, Math.round(this.width));
    const targetHeight = Math.max(1, Math.round(this.height));
    const needsAllocation = !this.sceneTarget
      || this.sceneTarget.width !== targetWidth
      || this.sceneTarget.height !== targetHeight
      || previous.hdr !== this.settings.hdr
      || previous.samples !== this.settings.samples
      || previous.bloomScale !== this.settings.bloomScale;
    if (needsAllocation) {
      this.releaseTargets();
      this.allocateTargets();
    } else {
      this.setLook(this.look);
    }
    return this.describe();
  }

  allocateTargets() {
    if (!this.supported) return;
    const w = Math.max(1, Math.round(this.width));
    const h = Math.max(1, Math.round(this.height));
    const bw = Math.max(1, Math.round(w * this.settings.bloomScale));
    const bh = Math.max(1, Math.round(h * this.settings.bloomScale));
    const hdr = this.settings.hdr;
    this.sceneTarget = workingTarget(THREE, w, h, { hdr, samples: this.settings.samples });
    this.targets = [this.sceneTarget];
    this.compositeMaterial.uniforms.tScene.value = this.sceneTarget.texture;
    if (this.settings.bloomScaleFactor > 0) {
      this.brightTarget = effectTarget(THREE, bw, bh, hdr, 'Soft bright pass');
      this.blurTargetA = effectTarget(THREE, bw, bh, hdr, 'Bloom horizontal');
      this.blurTargetB = effectTarget(THREE, bw, bh, hdr, 'Bloom vertical');
      this.targets.push(this.brightTarget, this.blurTargetA, this.blurTargetB);
      this.brightMaterial.uniforms.tInput.value = this.sceneTarget.texture;
      this.brightMaterial.uniforms.uThreshold.value = hdr ? 0.92 : 0.72;
      this.blurMaterial.uniforms.tInput.value = this.brightTarget.texture;
      this.compositeMaterial.uniforms.tBloom.value = this.blurTargetB.texture;
    } else {
      // The performance grade still samples a valid texture even though its
      // bloom contribution is exactly zero.
      this.compositeMaterial.uniforms.tBloom.value = this.sceneTarget.texture;
    }
    this.compositeMaterial.uniforms.uResolution.value.set(w, h);
    this.setLook(this.look);
  }

  releaseTargets() {
    for (const target of this.targets) target.dispose();
    this.targets = [];
    this.sceneTarget = null;
    this.brightTarget = null;
    this.blurTargetA = null;
    this.blurTargetB = null;
  }

  setSize(width, height) {
    if (this.renderer?.getDrawingBufferSize && this._size) {
      this.renderer.getDrawingBufferSize(this._size);
      this.width = Math.max(1, this._size.x);
      this.height = Math.max(1, Math.floor(this._size.y));
    } else {
      this.width = Math.max(1, Math.floor(width || 1));
      this.height = Math.max(1, Math.floor(height || 1));
    }
    if (!this.enabled || !this.sceneTarget) return;
    this.releaseTargets();
    this.allocateTargets();
  }

  renderQuad(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.postScene, this.postCamera);
  }

  captureSceneInfo() {
    this.sceneInfo.calls = this.renderer.info.render.calls;
    this.sceneInfo.triangles = this.renderer.info.render.triangles;
    this.sceneInfo.points = this.renderer.info.render.points;
    this.sceneInfo.lines = this.renderer.info.render.lines;
  }

  render(scene, camera) {
    if (!this.enabled || !this.sceneTarget) {
      this.renderer.render(scene, camera);
      this.captureSceneInfo();
      return;
    }
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(scene, camera);
    this.captureSceneInfo();

    if (this.brightTarget) {
      this.renderQuad(this.brightMaterial, this.brightTarget);

      const texelX = 1 / Math.max(1, this.brightTarget.width);
      const texelY = 1 / Math.max(1, this.brightTarget.height);
      this.blurMaterial.uniforms.tInput.value = this.brightTarget.texture;
      this.blurMaterial.uniforms.uDirection.value.set(texelX, 0);
      this.renderQuad(this.blurMaterial, this.blurTargetA);
      this.blurMaterial.uniforms.tInput.value = this.blurTargetA.texture;
      this.blurMaterial.uniforms.uDirection.value.set(0, texelY);
      this.renderQuad(this.blurMaterial, this.blurTargetB);
    }

    this.renderQuad(this.compositeMaterial, null);
  }

  describe() {
    return {
      supported: this.supported,
      enabled: this.enabled,
      tier: this.tier,
      hdr: this.supported && this.settings.hdr,
      samples: this.enabled ? this.settings.samples : 0,
      bloom: this.enabled ? +(this.look.bloom * (this.settings.bloomScaleFactor ?? 1)).toFixed(3) : 0,
      vignette: this.enabled ? +this.look.vignette.toFixed(3) : 0,
      grain: this.enabled ? this.settings.grain : 0,
      target: this.sceneTarget ? `${this.sceneTarget.width}x${this.sceneTarget.height}` : null,
      reason: this.settings.reason,
    };
  }

  dispose() {
    this.releaseTargets();
    this.brightMaterial?.dispose();
    this.blurMaterial?.dispose();
    this.compositeMaterial?.dispose();
    this.quad?.geometry?.dispose();
  }
}

export { workingTarget, lookFor };