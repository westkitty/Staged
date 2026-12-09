// js/scene.js — The physical theater and its five interconnected worlds.
//
// Everything here is driven by the Director's state. There are no loading
// screens: worlds live on a single long rolling stage wagon behind the
// proscenium, scenery rolls in on visible rails, mountains rise on stage
// traps, the revolve rotates, curtains travel, and the auditorium itself
// flies away when the painting becomes a world.

import * as THREE from 'three';
import {
  woodFloorTexture,
  curtainTexture,
  paintingSkyTexture,
  paintingMidTexture,
  paintingForeTexture,
  palaceWallTexture,
  carpetTexture,
  softCircleTexture,
  discTexture,
} from './textures.js';
import { CameraDirector } from './camera.js';
import { PerformerRig } from './performers.js';
import { StagePostProcessing } from './post.js';
import { blendLook, copyLook, lookFor } from './artdirection.js';

const CANVAS_OK =
  typeof document !== 'undefined' &&
  typeof document.createElement === 'function' &&
  !!document.createElement('canvas').getContext;

const WORLD_SLOTS = ['mountains', 'palace', 'coast', 'forest', 'celestial'];
const SLOT_X = 72;

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function smoothstep(a, b, v) {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
}

function ridgeGeometry(width, segments, heights) {
  const positions = [];
  const bottom = -34;
  for (let i = 0; i < segments; i++) {
    const x0 = -width / 2 + (i / segments) * width;
    const x1 = -width / 2 + ((i + 1) / segments) * width;
    const y0 = heights[i];
    const y1 = heights[i + 1];
    positions.push(x0, bottom, 0, x1, bottom, 0, x0, y0, 0);
    positions.push(x1, bottom, 0, x1, y1, 0, x0, y0, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const SKY_VERTEX = /* glsl */`
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */`
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDirection;
uniform float uOpacity;
uniform float uHaze;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float height = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
  float horizonBand = pow(1.0 - abs(direction.y), 6.0);
  vec3 color = mix(uBottom, uTop, smoothstep(0.04, 0.86, height));
  color = mix(color, uHorizon, horizonBand * uHaze * 0.38);
  float sunAmount = max(dot(direction, normalize(uSunDirection)), 0.0);
  color += uSun * (pow(sunAmount, 720.0) * 2.4 + pow(sunAmount, 24.0) * 0.16);
  gl_FragColor = vec4(color, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.78,
    metalness: options.metalness ?? 0.05,
    ...options,
  });
}

function mesh(geometry, mat, parent, x = 0, y = 0, z = 0, options = {}) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(x, y, z);
  m.castShadow = options.cast ?? false;
  m.receiveShadow = options.receive ?? false;
  if (parent) parent.add(m);
  return m;
}

const LIGHTING_PRESETS = {
  house: { key: '#ffd9a0', keyI: 1.0, back: '#8a7ab8', backI: 0.7, hemi: '#8a7a6a', hemiI: 0.45, fog: '#16120e', ambient: 0.35 },
  golden: { key: '#ffc06a', keyI: 1.5, back: '#6a86c8', backI: 0.9, hemi: '#ffd9a0', hemiI: 0.55, fog: '#3a2c1c', ambient: 0.3 },
  dawn: { key: '#ffd2a1', keyI: 1.35, back: '#8fb8ff', backI: 1.0, hemi: '#bfd9ff', hemiI: 0.6, fog: '#a8b8c8', ambient: 0.32 },
  storm: { key: '#a9c2e8', keyI: 0.75, back: '#445588', backI: 0.8, hemi: '#506070', hemiI: 0.4, fog: '#3d4754', ambient: 0.22 },
  moonlight: { key: '#9fc0ff', keyI: 0.8, back: '#5a6aa8', backI: 0.7, hemi: '#4a5a88', hemiI: 0.4, fog: '#141a2c', ambient: 0.2 },
  forest: { key: '#b6ffc9', keyI: 0.85, back: '#4b6dff', backI: 0.8, hemi: '#7aa888', hemiI: 0.42, fog: '#17281e', ambient: 0.22 },
  celestial: { key: '#cfd8ff', keyI: 1.2, back: '#b07aff', backI: 1.1, hemi: '#7a6ac8', hemiI: 0.5, fog: '#0c0a20', ambient: 0.24 },
};

const WORLD_SKY = {
  mountains: ['#5f9fdf', '#d8ecf7'],
  palace: ['#3a2a48', '#c89a5a'],
  coast: ['#1b2938', '#6b7d8e'],
  forest: ['#0b1a18', '#33533f'],
  celestial: ['#05030f', '#241248'],
};

export class StageScene {
  constructor(container, director) {
    this.director = director;
    this.container = container;
    this.time = 0;
    this.random = rng(19);
    this.performerRigs = new Map();
    this.currentSlotX = 0;
    this.targetSlotX = 0;
    this.worldScale = 1;
    this.lightningFlash = 0;
    this.nextLightning = 2;
    this.skyColors = { top: new THREE.Color('#5f9fdf'), bottom: new THREE.Color('#d8ecf7') };

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#16120e');
    this.scene.fog = new THREE.FogExp2('#16120e', 0.004);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
    this.camera.position.set(0, 10, 34);
    this.cameraDirector = new CameraDirector(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.quality = { tier: 'high', pixelRatio: 2, shadows: true, particles: 1, label: 'High' };
    this.contextLost = false;
    this.reducedMotion = false;
    this.look = copyLook(director.state.world);
    this.post = new StagePostProcessing(this.renderer);
    this.post.setLook(this.look);
    this.renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2));
    this.renderer.setSize(container.clientWidth || 960, container.clientHeight || 540);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.textureCache = new Map();
    this.buildLights();
    this.buildTheater();
    this.buildStageMachine();
    this.buildWorlds();
    this.buildSky();

    this.worldWagon.position.x = 0;
    this.unsubscribe = director.on((event) => {
      if (event.action !== 'reset') return;
      this.currentSlotX = 0;
      this.targetSlotX = 0;
      this.worldWagon.position.x = 0;
      this.worldScale = 1;
      this.lightningFlash = 0;
      this.nextLightning = 2;
      this.cameraDirector.reset();
    });
    this.onResize();
    this.handleContextLost = (event) => {
      event.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost();
    };
    this.handleContextRestored = () => {
      this.contextLost = false;
      if (this.onContextRestored) this.onContextRestored();
    };
    this.renderer.domElement.addEventListener?.('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener?.('webglcontextrestored', this.handleContextRestored);
  }

  // --- texture helpers -----------------------------------------------------
  tex(key, factory, repeatX = 1, repeatY = 1) {
    if (this.textureCache.has(key)) return this.textureCache.get(key);
    let texture = null;
    if (CANVAS_OK) {
      try {
        texture = new THREE.CanvasTexture(factory());
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeatX, repeatY);
        texture.anisotropy = 4;
      } catch (error) {
        texture = null;
      }
    }
    this.textureCache.set(key, texture);
    return texture;
  }

  // --- lights --------------------------------------------------------------
  buildLights() {
    this.hemi = new THREE.HemisphereLight('#8a7a6a', '#1a120c', 0.45);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight('#ffffff', 0.3);
    this.scene.add(this.ambient);

    this.key = new THREE.SpotLight('#ffd9a0', 1200, 160, 0.78, 0.55, 1.4);
    this.key.position.set(2, 30, 14);
    this.key.target.position.set(0, 0, -24);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.near = 4;
    this.key.shadow.camera.far = 130;
    this.key.shadow.bias = -0.0004;
    this.scene.add(this.key, this.key.target);

    this.back = new THREE.DirectionalLight('#8a7ab8', 0.9);
    this.back.position.set(-14, 24, -70);
    this.scene.add(this.back);

    this.footlights = [];
    for (const x of [-11, 0, 11]) {
      const light = new THREE.PointLight('#ffd2a0', 90, 34, 1.6);
      light.position.set(x, 0.6, 4.5);
      this.scene.add(light);
      this.footlights.push(light);
    }

    this.houseLight = new THREE.PointLight('#ffb46a', 170, 95, 1.5);
    this.houseLight.position.set(0, 18, 22);
    this.scene.add(this.houseLight);

    this.lightningLight = new THREE.PointLight('#dfeaff', 0, 220, 1.2);
    this.lightningLight.position.set(0, 60, -50);
    this.scene.add(this.lightningLight);

    // A barely-there volumetric cone gives the key light a physical path
    // through the dust above the stage. It is deliberately subtle.
    this.lightShaft = new THREE.Mesh(
      new THREE.ConeGeometry(13, 36, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffe6b0',
        transparent: true,
        opacity: 0.035,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.lightShaft.position.set(3, 18, -7);
    this.scene.add(this.lightShaft);
  }

  // --- the historical auditorium ------------------------------------------
  buildTheater() {
    const theater = new THREE.Group();
    this.theater = theater;
    this.scene.add(theater);
    this.fadingArchitecture = [];

    const gold = material('#c9a227', { metalness: 0.72, roughness: 0.3 });
    const darkGold = material('#8a6d1a', { metalness: 0.6, roughness: 0.42 });
    const plaster = material('#d8c9aa', { roughness: 0.9 });
    const red = material('#6b1420', { roughness: 0.85 });

    // raked auditorium floor
    const floor = mesh(new THREE.BoxGeometry(46, 1, 46), material('#2a1614'), theater, 0, -1.6, 28, { receive: true });
    floor.rotation.x = -0.08;

    // seating
    const seats = new THREE.Group();
    const seatMat = material('#7a1a28', { roughness: 0.75 });
    const seatGeo = new THREE.BoxGeometry(0.95, 0.8, 0.9);
    const backGeo = new THREE.BoxGeometry(0.95, 1.0, 0.22);
    for (let row = 0; row < 9; row++) {
      const z = 13 + row * 3.4;
      const y = -0.9 + row * 0.34;
      for (let col = -7; col <= 7; col++) {
        if (Math.abs(col) === 0 && row > 1) continue; // center aisle
        const x = col * 1.25;
        mesh(seatGeo, seatMat, seats, x, y, z, { cast: true });
        mesh(backGeo, seatMat, seats, x, y + 0.72, z + 0.36);
      }
    }
    theater.add(seats);
    this.fadingArchitecture.push({ group: seats, materials: [seatMat], baseY: 0 });

    // walls, boxes and ceiling — these fly away into darkness in Act I
    const shell = new THREE.Group();
    this.shell = shell;
    theater.add(shell);
    const shellMats = [];
    const wallMat = material('#cbb995', { roughness: 0.92 });
    shellMats.push(wallMat);
    mesh(new THREE.BoxGeometry(1.5, 26, 62), wallMat, shell, -23, 11, 24, { receive: true });
    mesh(new THREE.BoxGeometry(1.5, 26, 62), wallMat, shell, 23, 11, 24, { receive: true });
    mesh(new THREE.BoxGeometry(46, 1.5, 62), material('#3a2020', { roughness: 0.95 }), shell, 0, 23, 24);
    shellMats.push(shell.children[shell.children.length - 1].material);
    mesh(new THREE.BoxGeometry(46, 12, 1.5), wallMat, shell, 0, 6, 53);

    // gilded boxes, three per side
    for (const side of [-1, 1]) {
      for (let level = 0; level < 3; level++) {
        const boxGroup = new THREE.Group();
        boxGroup.position.set(side * 20.5, 5 + level * 5.4, 16 + level * 2);
        const face = material(level === 0 ? '#8a1828' : '#a82030', { roughness: 0.7 });
        shellMats.push(face);
        mesh(new THREE.BoxGeometry(4.4, 1.2, 7.5), face, boxGroup, 0, 0, 0, { cast: true });
        mesh(new THREE.BoxGeometry(0.3, 1.8, 7.5), gold, boxGroup, side * -2.1, 0.9, 0);
        for (let c = -1; c <= 1; c++) {
          mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.6, 8), plaster, boxGroup, side * 1.6, 2.1, c * 2.8);
        }
        shell.add(boxGroup);
      }
    }

    // proscenium: columns, pediment and a great gilded arch
    const proscenium = new THREE.Group();
    this.proscenium = proscenium;
    theater.add(proscenium);
    for (const side of [-1, 1]) {
      const col = mesh(new THREE.CylinderGeometry(1.05, 1.35, 18, 20), plaster, proscenium, side * 17.4, 9, 7, { cast: true, receive: true });
      col.material = plaster;
      mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.8, 20), gold, proscenium, side * 17.4, 0.4, 7);
      mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.8, 20), gold, proscenium, side * 17.4, 17.6, 7);
      mesh(new THREE.BoxGeometry(2.8, 1.2, 2.8), darkGold, proscenium, side * 17.4, 18.4, 7);
    }
    mesh(new THREE.BoxGeometry(38, 2.4, 3), plaster, proscenium, 0, 19, 7, { cast: true });
    const arch = mesh(new THREE.TorusGeometry(16.1, 0.9, 10, 64, Math.PI), gold, proscenium, 0, 9.2, 7);
    arch.rotation.z = 0;
    // laurel crest
    const crest = mesh(new THREE.SphereGeometry(1.6, 16, 12), gold, proscenium, 0, 20.4, 7);
    crest.scale.set(1.8, 0.8, 0.6);
    this.fadingArchitecture.push({ group: proscenium, materials: [plaster, gold, darkGold], baseY: 0, stay: true });

    // chandelier
    const chandelier = new THREE.Group();
    chandelier.position.set(0, 17, 24);
    const ring = mesh(new THREE.TorusGeometry(3.2, 0.18, 8, 32), gold, chandelier);
    ring.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bulb = mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffdca0' }), chandelier, Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2);
      bulb.material.toneMapped = false;
    }
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 6), darkGold, chandelier, 0, 2.5, 0);
    theater.add(chandelier);
    this.chandelier = chandelier;
  }

  // --- the stage machine ---------------------------------------------------
  buildStageMachine() {
    // main stage floor
    const wood = this.tex('wood', woodFloorTexture, 4, 3);
    const floorMat = material('#8a5a30', { map: wood, roughness: 0.82 });
    const floor = mesh(new THREE.BoxGeometry(38, 1, 30), floorMat, this.scene, 0, -0.5, -4, { receive: true, cast: true });
    this.stageFloor = floor;

    // revolve: a rotating stage assembly with its own visible ring
    this.revolve = new THREE.Group();
    this.scene.add(this.revolve);
    const diskMat = material('#6a4222', { map: wood, roughness: 0.8 });
    const disk = mesh(new THREE.CylinderGeometry(14.6, 14.6, 0.55, 64), diskMat, this.revolve, 0, -0.28, -4, { receive: true, cast: true });
    disk.rotation.y = 0;
    const rim = mesh(new THREE.TorusGeometry(14.6, 0.16, 8, 80), material('#c9a227', { metalness: 0.7, roughness: 0.35 }), this.revolve, 0, 0.04, -4);
    rim.rotation.x = Math.PI / 2;
    // six scenic wedges on the revolve, so the rotation is visible
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const wedge = mesh(new THREE.BoxGeometry(1.4, 0.22, 4.4), material('#4a2c18'), this.revolve, Math.sin(a) * 10.8, 0.02, -4 + Math.cos(a) * 10.8);
      wedge.rotation.y = a;
    }

    // the long stage wagon carrying all five worlds, on visible rails
    this.worldWagon = new THREE.Group();
    this.scene.add(this.worldWagon);
    const railMat = material('#3a3430', { metalness: 0.7, roughness: 0.4 });
    for (const z of [-20, 4]) {
      mesh(new THREE.BoxGeometry(430, 0.35, 0.28), railMat, this.worldWagon, 144, -1.1, z);
    }
    const sleeperMat = material('#2a1c12');
    for (let x = -70; x <= 360; x += 8) {
      mesh(new THREE.BoxGeometry(1.2, 0.24, 27), sleeperMat, this.worldWagon, x, -1.28, -8);
    }
    for (let i = 0; i < WORLD_SLOTS.length; i++) {
      const bx = i * SLOT_X;
      for (const z of [-17, 1]) {
        for (const wx of [bx - 22, bx + 22]) {
          const wheel = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 16), railMat, this.worldWagon, wx, -0.95, z);
          wheel.rotation.x = Math.PI / 2;
        }
      }
    }

    // curtains
    const curtainMap = this.tex('curtain', curtainTexture);
    const curtainMat = new THREE.MeshStandardMaterial({
      color: '#7a1526',
      map: curtainMap,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    this.curtains = [];
    for (const side of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(13.4, 19, 12, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, Math.sin(x * 1.8) * 0.32 + Math.sin(x * 0.55) * 0.2);
      }
      geo.computeVertexNormals();
      const curtain = new THREE.Mesh(geo, curtainMat);
      curtain.position.set(side * 6.55, 9.8, 5.7);
      curtain.castShadow = true;
      this.scene.add(curtain);
      this.curtains.push({ mesh: curtain, side, baseX: side * 6.55 });
    }
    // valance and gold tie-backs
    const valance = mesh(new THREE.BoxGeometry(36, 2.4, 1.8), curtainMat, this.scene, 0, 19.2, 5.7);
    this.valance = valance;
    this.tiebacks = [];
    for (const side of [-1, 1]) {
      const tie = mesh(new THREE.TorusGeometry(1.1, 0.16, 8, 24), material('#c9a227', { metalness: 0.7, roughness: 0.3 }), this.scene, side * 12.4, 8.4, 6.2);
      tie.rotation.y = Math.PI / 2;
      this.tiebacks.push(tie);
    }

    // the tiny painted landscape, painted on three hinged layers
    this.painting = new THREE.Group();
    this.scene.add(this.painting);
    const paintFrame = material('#6a4a1a', { metalness: 0.45, roughness: 0.5 });
    const frame = mesh(new THREE.BoxGeometry(15.2, 9.4, 0.5), paintFrame, this.painting, 0, 8.3, -15.3);
    this.paintingFrame = frame;
    this.paintLayers = [];
    const layerDefs = [
      { key: 'paintSky', factory: paintingSkyTexture, z: -14.95, baseY: 8.3 },
      { key: 'paintMid', factory: paintingMidTexture, z: -14.6, baseY: 8.3 },
      { key: 'paintFore', factory: paintingForeTexture, z: -14.25, baseY: 8.3 },
    ];
    for (const [i, def] of layerDefs.entries()) {
      const map = this.tex(def.key, def.factory);
      const mat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map,
        transparent: true,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
        roughness: 0.85,
      });
      const layer = new THREE.Mesh(new THREE.PlaneGeometry(14, 8.2), mat);
      layer.position.set(0, def.baseY, def.z);
      this.painting.add(layer);
      this.paintLayers.push({ mesh: layer, mat, baseY: def.baseY, baseZ: def.z, index: i });
    }

    // stage trap platform and its piston
    this.trapLift = new THREE.Group();
    this.scene.add(this.trapLift);
    mesh(new THREE.CylinderGeometry(4.6, 5.2, 1.4, 32), material('#3a3028', { metalness: 0.5, roughness: 0.5 }), this.trapLift, 0, -0.7, -22, { cast: true });
    mesh(new THREE.CylinderGeometry(0.6, 0.8, 18, 12), material('#241d18', { metalness: 0.6 }), this.trapLift, 0, -9, -22);
  }

  // --- the five worlds on the wagon ---------------------------------------
  buildWorlds() {
    this.worldGroups = {};
    WORLD_SLOTS.forEach((name, i) => {
      const group = new THREE.Group();
      group.position.set(i * SLOT_X, 0, -4);
      group.userData.world = name;
      this.worldWagon.add(group);
      this.worldGroups[name] = group;
    });
    this.buildPalace(this.worldGroups.palace);
    this.buildMountains(this.worldGroups.mountains);
    this.buildCoast(this.worldGroups.coast);
    this.buildForest(this.worldGroups.forest);
    this.buildCelestial(this.worldGroups.celestial);
  }

  buildPalace(group) {
    const random = rng(101);
    const floor = mesh(new THREE.BoxGeometry(58, 1, 112), material('#b8a888', { roughness: 0.6 }), group, 0, -0.4, -56, { receive: true });
    const carpet = this.tex('carpet', carpetTexture, 1, 4);
    mesh(new THREE.PlaneGeometry(13, 92), new THREE.MeshStandardMaterial({ color: '#8a1a28', map: carpet, roughness: 0.85 }), group, 0, 0.13, -52).rotation.x = -Math.PI / 2;
    const wallMap = this.tex('palaceWall', palaceWallTexture, 1, 1);
    const wallMat = material('#e0d2b4', { map: wallMap, roughness: 0.85 });
    mesh(new THREE.BoxGeometry(58, 27, 2), wallMat, group, 0, 13.5, -108, { cast: true, receive: true });
    // coffered ceiling
    mesh(new THREE.BoxGeometry(58, 1, 108), material('#c9b896'), group, 0, 27, -56);
    for (let x = -24; x <= 24; x += 8) {
      for (let z = -100; z <= -12; z += 8) {
        mesh(new THREE.BoxGeometry(7.4, 0.3, 7.4), material('#b8a074'), group, x, 26.3, z);
      }
    }
    const columnMat = material('#e8dcc4', { roughness: 0.55 });
    const gold = material('#c9a227', { metalness: 0.65, roughness: 0.35 });
    for (const side of [-1, 1]) {
      for (let z = -12; z >= -104; z -= 16) {
        const col = mesh(new THREE.CylinderGeometry(0.85, 1.05, 23, 16), columnMat, group, side * 25, 11.5, z, { cast: true });
        mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.7, 16), gold, group, side * 25, 0.35, z);
        mesh(new THREE.CylinderGeometry(1.3, 1.1, 0.9, 16), gold, group, side * 25, 22.8, z);
      }
    }
    // rising architectural towers on stage lifts
    this.palaceTowers = [];
    for (const side of [-1, 1]) {
      const tower = new THREE.Group();
      tower.position.set(side * 19, 0, -72);
      for (let level = 0; level < 3; level++) {
        const y = level * 7;
        mesh(new THREE.BoxGeometry(9, 0.8, 10), columnMat, tower, 0, y + 0.4, 0, { cast: true });
        for (const cx of [-3.4, 3.4]) {
          for (const cz of [-3.6, 3.6]) {
            mesh(new THREE.CylinderGeometry(0.35, 0.45, 6.2, 10), columnMat, tower, cx, y + 3.8, cz);
          }
        }
      }
      const dome = mesh(new THREE.SphereGeometry(4.8, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold, tower, 0, 21.4, 0, { cast: true });
      dome.scale.y = 0.8;
      group.add(tower);
      this.palaceTowers.push(tower);
    }
    // chandeliers
    this.palaceChandeliers = [];
    for (let z = -28; z >= -96; z -= 22) {
      const ch = new THREE.Group();
      ch.position.set(0, 20, z);
      const ring = mesh(new THREE.TorusGeometry(2.6, 0.14, 8, 32), gold, ch);
      ring.rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe2a8' }), ch, Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
      }
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 7, 6), gold, ch, 0, 3.5, 0);
      group.add(ch);
      this.palaceChandeliers.push(ch);
    }
    // gilded doors on the back wall
    mesh(new THREE.BoxGeometry(12, 17, 0.6), material('#5a3418', { roughness: 0.5 }), group, 0, 8.5, -106.4);
    mesh(new THREE.TorusGeometry(6, 0.3, 8, 32, Math.PI), gold, group, 0, 8.5, -106.4);
    for (let i = 0; i < 8; i++) {
      const x = -26 + random() * 52;
      mesh(new THREE.BoxGeometry(0.8, 3 + random() * 5, 0.8), gold, group, x, 1.5, -105.8);
    }

    // Processional banners alternate down the side walls. Their gentle sway
    // is the only movement; the architecture itself remains ceremonial.
    this.palaceBanners = [];
    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#7a1730',
      roughness: 0.9,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = -22 - i * 24;
        const bannerGeo = new THREE.PlaneGeometry(4.2, 10, 4, 6);
        const bp = bannerGeo.attributes.position;
        for (let v = 0; v < bp.count; v++) {
          const y = bp.getY(v);
          bp.setZ(v, Math.sin(y * 0.7 + i) * 0.18);
        }
        bannerGeo.computeVertexNormals();
        const banner = mesh(bannerGeo, bannerMat, group, side * 27.7, 13, z);
        banner.rotation.y = side * -Math.PI / 2;
        banner.userData.baseRotation = banner.rotation.y;
        banner.userData.phase = i * 1.7 + side;
        this.palaceBanners.push(banner);
        mesh(new THREE.CylinderGeometry(0.09, 0.09, 5, 8), gold, group, side * 27.65, 18.2, z, { cast: true });
      }
    }

    // Candle stands mark the carpet's edge and provide small warm anchors in
    // the long perspective. The flames are emissive geometry, not lights.
    this.palaceFlames = [];
    const candleMat = material('#ead9b8', { roughness: 0.82 });
    for (const side of [-1, 1]) {
      for (const z of [-24, -52, -80]) {
        const stand = new THREE.Group();
        stand.position.set(side * 17.5, 0, z);
        mesh(new THREE.CylinderGeometry(0.65, 0.9, 0.32, 12), gold, stand, 0, 0.16, 0);
        mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.8, 8), gold, stand, 0, 2.1, 0);
        for (const [cx, cy, cz] of [[0, 4.5, 0], [-0.65, 4.05, 0], [0.65, 4.05, 0]]) {
          mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.9, 8), candleMat, stand, cx, cy, cz);
          const flame = mesh(
            new THREE.SphereGeometry(0.13, 8, 6),
            new THREE.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }),
            stand,
            cx, cy + 0.62, cz,
          );
          flame.scale.y = 1.7;
          flame.userData.phase = random() * Math.PI * 2;
          this.palaceFlames.push(flame);
        }
        group.add(stand);
      }
    }
  }

  buildMountains(group) {
    this.mountainRig = new THREE.Group();
    group.add(this.mountainRig);

    // valley floor near the stage stays put
    const valley = mesh(new THREE.CircleGeometry(62, 64), material('#4a6a3c', { roughness: 1 }), this.mountainRig, 0, -0.15, -58, { receive: true });
    valley.rotation.x = -Math.PI / 2;
    valley.scale.set(1, 1.8, 1);

    const size = 190;
    const geo = new THREE.PlaneGeometry(size, size, 70, 70);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const cLow = new THREE.Color('#4a6a3c');
    const cHigh = new THREE.Color('#8a867c');
    const cSnow = new THREE.Color('#eef4f8');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 58;
      let h = 2.2 * Math.sin(x * 0.06) + 1.8 * Math.cos(z * 0.05) + Math.sin(x * 0.13 + z * 0.09) * 1.2;
      const peaks = [
        [-34, -58, 30, 30], [30, -72, 38, 34], [2, -118, 52, 40],
        [-58, -112, 36, 30], [58, -126, 44, 34], [-22, -148, 40, 28],
      ];
      for (const [px, pz, ph, pr] of peaks) {
        const d = Math.hypot(x - px, z - pz);
        h += ph * Math.pow(Math.max(0, 1 - d / pr), 1.45);
      }
      // keep the performance valley flat
      const flatten = smoothstep(-8, -28, -z);
      h = h * flatten - 2.2;
      pos.setY(i, h);
      const t = clamp01((h + 4) / 46);
      const color = t > 0.78 ? cSnow : cHigh.clone().lerp(cLow, 1 - t);
      colors.push(color.r, color.g, color.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    this.mountainTerrain = mesh(geo, terrainMat, this.mountainRig, 0, 0, 0, { receive: true, cast: true });

    // snow-capped hero peaks as dimensional scenic pieces
    this.heroPeaks = [];
    const peakDefs = [
      [-36, -70, 26, 15], [32, -84, 34, 18], [0, -126, 46, 22], [-62, -132, 32, 16], [62, -140, 38, 19],
    ];
    for (const [x, z, h, r] of peakDefs) {
      const peak = new THREE.Group();
      peak.position.set(x, 0, z);
      const rock = mesh(new THREE.ConeGeometry(r, h, 7), material('#7d817b', { flatShading: true, roughness: 1 }), peak, 0, h / 2 - 1, 0, { cast: true, receive: true });
      rock.rotation.y = (x + z) * 0.03;
      const cap = mesh(new THREE.ConeGeometry(r * 0.46, h * 0.38, 7), material('#eef4f8', { flatShading: true, roughness: 0.95 }), peak, 0, h * 0.81 - 1, 0);
      cap.rotation.y = rock.rotation.y;
      this.mountainRig.add(peak);
      this.heroPeaks.push(peak);
    }

    // Two quiet ridgelines behind the hero peaks. They are painted silhouettes,
    // not more geometry to collide with: their job is to make the valley feel
    // as if it continues beyond the last visible mountain.
    const ridgeRandom = rng(1201);
    const farHeights = Array.from({ length: 17 }, (_, i) => 16 + ridgeRandom() * 26 + Math.sin(i * 0.8) * 6);
    const nearHeights = Array.from({ length: 15 }, (_, i) => 10 + ridgeRandom() * 20 + Math.cos(i * 0.7) * 5);
    const farRidge = mesh(
      ridgeGeometry(330, 16, farHeights),
      new THREE.MeshBasicMaterial({ color: '#8194a4', transparent: true, opacity: 0.34, depthWrite: false }),
      this.mountainRig,
      0, 0, -192,
    );
    farRidge.name = 'Far atmospheric ridge';
    const nearRidge = mesh(
      ridgeGeometry(290, 14, nearHeights),
      new THREE.MeshBasicMaterial({ color: '#566c72', transparent: true, opacity: 0.44, depthWrite: false }),
      this.mountainRig,
      0, -2, -166,
    );
    nearRidge.name = 'Near atmospheric ridge';

    // pine forest on the lower slopes
    const random = rng(202);
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 3, 6);
    const crownGeo = new THREE.ConeGeometry(2, 6, 7);
    const trunkMat = material('#3a2a1a', { roughness: 1 });
    const pineMat = material('#24482e', { flatShading: true, roughness: 1 });
    for (let i = 0; i < 95; i++) {
      const x = -72 + random() * 144;
      const z = -28 - random() * 120;
      const s = 0.7 + random() * 1.4;
      const tree = new THREE.Group();
      tree.position.set(x, -1, z);
      tree.scale.setScalar(s);
      mesh(trunkGeo, trunkMat, tree, 0, 1.5, 0, { cast: true });
      mesh(crownGeo, pineMat, tree, 0, 5.4, 0, { cast: true });
      mesh(crownGeo, pineMat, tree, 0, 8, 0).scale.setScalar(0.72);
      this.mountainRig.add(tree);
    }

    // alpine lake
    const lake = mesh(new THREE.PlaneGeometry(44, 58), new THREE.MeshStandardMaterial({ color: '#5f9fc8', transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.35 }), this.mountainRig, 4, -1.7, -72);
    lake.rotation.x = -Math.PI / 2;
    this.alpineLake = lake;

    // drifting cloud banks live in the mountain world
    this.mountainClouds = new THREE.Group();
    this.mountainRig.add(this.mountainClouds);
    this.mountainClouds.position.set(0, 38, 0);
  }

  buildCoast(group) {
    const random = rng(303);
    // cliff island base
    mesh(new THREE.CylinderGeometry(58, 44, 14, 28), material('#4a4238', { flatShading: true, roughness: 1 }), group, 0, -8, -62, { receive: true, cast: true });
    // Thin strata make the island read as geology rather than a single cone.
    const strataMat = material('#625747', { flatShading: true, roughness: 1 });
    for (const [y, radius] of [[-3.2, 56], [-6.1, 52.5], [-9.2, 48.7], [-12.1, 45.4]]) {
      const stratum = mesh(new THREE.TorusGeometry(radius, 0.18, 5, 48), strataMat, group, 0, y, -62);
      stratum.rotation.x = Math.PI / 2;
    }
    // sea
    const geo = new THREE.PlaneGeometry(230, 210, 44, 38);
    geo.rotateX(-Math.PI / 2);
    this.seaGeo = geo;
    this.seaBase = Float32Array.from(geo.attributes.position.array);
    const sea = mesh(geo, new THREE.MeshStandardMaterial({ color: '#1c4a64', transparent: true, opacity: 0.9, roughness: 0.22, metalness: 0.45, flatShading: true }), group, 0, -2.2, -70, { receive: true });
    this.sea = sea;

    // jagged rocks and sea stacks
    const rockMat = material('#3b3833', { flatShading: true, roughness: 1 });
    this.coastFoam = [];
    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (24 + random() * 46);
      const z = -12 - random() * 130;
      const h = 4 + random() * 15;
      const radius = 3 + random() * 5;
      const rock = mesh(new THREE.ConeGeometry(radius, h, 5 + (i % 3)), rockMat, group, x, h / 2 - 2, z, { cast: true });
      rock.rotation.y = random() * Math.PI;
      if (i % 2 === 0) {
        const foam = mesh(
          new THREE.RingGeometry(radius * 0.95, radius * 1.48, 28),
          new THREE.MeshBasicMaterial({ color: '#d6e6e8', transparent: true, opacity: 0.18, depthWrite: false }),
          group,
          x, -2.1, z,
        );
        foam.rotation.x = -Math.PI / 2;
        foam.userData.phase = random() * Math.PI * 2;
        this.coastFoam.push(foam);
      }
    }
    // natural arches
    for (const [x, z, s] of [[-34, -44, 1.2], [40, -92, 1.6]]) {
      const arch = mesh(new THREE.TorusGeometry(9 * s, 2.4 * s, 7, 18, Math.PI), rockMat, group, x, -1, z, { cast: true });
      arch.rotation.y = (x > 0 ? 1 : -1) * 0.5;
    }
    // lighthouse on the cliff
    this.lighthouse = new THREE.Group();
    this.lighthouse.position.set(28, 0, -64);
    mesh(new THREE.CylinderGeometry(2.6, 4.4, 26, 12), material('#d8d2c4', { roughness: 0.8 }), this.lighthouse, 0, 13, 0, { cast: true });
    const towerRadiusAt = (y) => 4.4 - (1.8 * y) / 26;
    for (let i = 0; i < 4; i++) {
      const y = 3 + i * 6;
      // The white tower tapers around these bands. Match that taper so the
      // red masonry sits proud of the wall instead of disappearing inside it.
      const top = towerRadiusAt(y + 1.2) + 0.04;
      const bottom = towerRadiusAt(y - 1.2) + 0.04;
      mesh(new THREE.CylinderGeometry(top, bottom, 2.4, 12), material('#8a2020'), this.lighthouse, 0, y, 0);
    }
    mesh(new THREE.CylinderGeometry(2.4, 2.4, 2.6, 12), material('#2a2420', { metalness: 0.5 }), this.lighthouse, 0, 27.2, 0);
    // Lantern gallery, a dark seaward door, and three warm watch windows give
    // the tower a human scale against the weather.
    const iron = material('#24282a', { metalness: 0.72, roughness: 0.38 });
    const gallery = mesh(new THREE.TorusGeometry(2.9, 0.14, 6, 32), iron, this.lighthouse, 0, 25.85, 0);
    gallery.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 5), iron, this.lighthouse, Math.cos(a) * 2.85, 26.5, Math.sin(a) * 2.85);
    }
    mesh(new THREE.BoxGeometry(1.25, 3.1, 0.28), material('#211a16', { roughness: 0.9 }), this.lighthouse, 0, 1.55, towerRadiusAt(1.55) + 0.03);
    const watchGlow = new THREE.MeshStandardMaterial({ color: '#ffd58a', emissive: '#ffbd62', emissiveIntensity: 1.5, roughness: 0.5 });
    for (const y of [8.5, 14.2, 19.8]) {
      mesh(new THREE.BoxGeometry(0.62, 1.05, 0.14), watchGlow, this.lighthouse, 0, y, towerRadiusAt(y) + 0.04);
    }
    this.lighthouseRotor = new THREE.Group();
    this.lighthouseRotor.position.set(0, 27.2, 0);
    this.lighthouseBeam = new THREE.Mesh(
      new THREE.ConeGeometry(13, 60, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: '#fff2b8', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.lighthouseBeam.rotation.z = -Math.PI / 2;
    this.lighthouseBeam.position.set(30, 0, 0);
    this.lighthouseRotor.add(this.lighthouseBeam);
    this.lighthouse.add(this.lighthouseRotor);
    this.lighthouseLamp = mesh(new THREE.SphereGeometry(1.3, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff2b8' }), this.lighthouse, 0, 27.2, 0);
    group.add(this.lighthouse);
    // storm cloud ceiling
    this.stormClouds = new THREE.Group();
    group.add(this.stormClouds);
  }

  buildForest(group) {
    const random = rng(404);
    mesh(new THREE.CircleGeometry(74, 48), material('#14281c', { roughness: 1 }), group, 0, -0.1, -66, { receive: true }).rotation.x = -Math.PI / 2;
    const barkMat = material('#3a2a24', { roughness: 1 });
    const leafMats = [
      material('#1d4a30', { flatShading: true, roughness: 1 }),
      material('#2a5c3a', { flatShading: true, roughness: 1 }),
      material('#345c44', { flatShading: true, roughness: 1 }),
    ];
    this.forestTrees = [];
    for (let i = 0; i < 64; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (12 + random() * 58);
      const z = -8 - random() * 138;
      const h = 12 + random() * 16;
      const tree = new THREE.Group();
      tree.position.set(x, 0, z);
      const trunk = mesh(new THREE.CylinderGeometry(0.7, 1.5 + random() * 0.8, h, 7), barkMat, tree, 0, h / 2, 0, { cast: true });
      trunk.rotation.z = (random() - 0.5) * 0.16;
      const crown = mesh(new THREE.IcosahedronGeometry(4.5 + random() * 3.5, 1), leafMats[i % 3], tree, 0, h + 2, 0, { cast: true });
      crown.scale.y = 0.85 + random() * 0.5;
      this.forestTrees.push(tree);
      group.add(tree);
    }
    // Hanging vines and a few restrained light wells give the canopy a
    // layered, inhabited depth. The vines barely move; the forest should
    // breathe, not wave like a field.
    this.forestVines = [];
    const vineMat = material('#294431', { roughness: 1 });
    for (let i = 0; i < 24; i++) {
      const x = (random() - 0.5) * 116;
      const z = -12 - random() * 132;
      const length = 2.5 + random() * 5.5;
      const y = 10 + random() * 9;
      const vine = mesh(new THREE.CylinderGeometry(0.025, 0.06, length, 5), vineMat, group, x, y - length / 2, z);
      vine.userData.phase = random() * Math.PI * 2;
      vine.userData.baseY = vine.position.y;
      this.forestVines.push(vine);
    }
    this.forestLightWells = [];
    for (const [x, z, h] of [[-24, -58, 32], [4, -96, 38], [28, -132, 34]]) {
      const well = mesh(
        new THREE.ConeGeometry(9, h, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#c8ffdd',
          transparent: true,
          opacity: 0.018,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
        group,
        x, h / 2 + 2, z,
      );
      well.userData.baseOpacity = 0.018;
      this.forestLightWells.push(well);
    }

    // glowing mushrooms and standing stones
    this.mushrooms = [];
    const glowMat = new THREE.MeshStandardMaterial({ color: '#8affc8', emissive: '#3aff9a', emissiveIntensity: 1.6, roughness: 0.5 });
    for (let i = 0; i < 34; i++) {
      const x = (random() - 0.5) * 110;
      const z = -12 - random() * 128;
      const h = 0.5 + random() * 2.2;
      const m = new THREE.Group();
      m.position.set(x, 0, z);
      mesh(new THREE.CylinderGeometry(0.09, 0.14, h, 6), material('#d8e8d0'), m, 0, h / 2, 0);
      const cap = mesh(new THREE.SphereGeometry(0.35 + h * 0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glowMat, m, 0, h, 0);
      cap.scale.y = 0.6;
      group.add(m);
      this.mushrooms.push(m);
    }
    for (let i = 0; i < 9; i++) {
      const stone = mesh(new THREE.CylinderGeometry(1.4, 2, 7 + random() * 4, 6), material('#5a6a60', { flatShading: true, roughness: 1 }), group, (random() - 0.5) * 110, 3, -20 - random() * 110, { cast: true });
      stone.rotation.y = random() * Math.PI;
    }
    // a moonlit clearing backdrop
    const halo = mesh(new THREE.CircleGeometry(26, 48), new THREE.MeshBasicMaterial({ color: '#b8d8c0', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false }), group, 0, 28, -138);
    halo.lookAt(0, 28, 0);
  }

  buildCelestial(group) {
    const random = rng(505);
    this.celestialRig = new THREE.Group();
    group.add(this.celestialRig);
    // the enormous abstract floor
    const floor = mesh(new THREE.CylinderGeometry(74, 60, 3, 64), material('#12102a', { metalness: 0.6, roughness: 0.35 }), this.celestialRig, 0, -2.5, -70, { receive: true });
    const ringMat = new THREE.MeshStandardMaterial({ color: '#8a6ad8', emissive: '#5a3ac8', emissiveIntensity: 1.3, metalness: 0.6, roughness: 0.3 });
    this.celestialRings = [];
    for (let i = 0; i < 5; i++) {
      const ring = mesh(new THREE.TorusGeometry(18 + i * 12, 0.35, 10, 96), ringMat, this.celestialRig, 0, 0.6 + i * 3.2, -70);
      ring.rotation.x = Math.PI / 2;
      this.celestialRings.push(ring);
    }
    // Broken outer arcs imply an instrument much larger than the visible
    // stage. Their gaps are deliberate: the mechanism is not a diagram.
    this.celestialArcs = [];
    for (const [radius, arc, tilt, y] of [[66, 2.7, 0.34, 10], [78, 1.9, -0.28, 18], [92, 2.2, 0.2, 26]]) {
      const arcMesh = mesh(
        new THREE.TorusGeometry(radius, 0.18, 6, 96, arc),
        new THREE.MeshBasicMaterial({ color: '#9c83e0', transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }),
        this.celestialRig,
        0, y, -70,
      );
      arcMesh.rotation.x = Math.PI / 2 + tilt;
      arcMesh.rotation.z = radius * 0.03;
      this.celestialArcs.push(arcMesh);
    }

    // A sparse field of cooled fragments turns the empty volume into depth.
    this.celestialShards = new THREE.Group();
    this.celestialShards.position.set(0, 0, -70);
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#75679c',
      emissive: '#3a2868',
      emissiveIntensity: 0.8,
      metalness: 0.55,
      roughness: 0.48,
      flatShading: true,
    });
    for (let i = 0; i < 42; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 24 + random() * 70;
      const shard = mesh(
        new THREE.IcosahedronGeometry(0.25 + random() * 0.85, 0),
        shardMat,
        this.celestialShards,
        Math.sin(angle) * radius,
        2 + random() * 52,
        Math.cos(angle) * radius,
      );
      shard.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
      shard.userData.spin = (random() - 0.5) * 0.4;
    }
    this.celestialRig.add(this.celestialShards);

    // floating architectural platforms on rising pistons
    this.celestialPlatforms = [];
    const platMat = material('#2a2448', { metalness: 0.65, roughness: 0.3 });
    const glowMat = new THREE.MeshStandardMaterial({ color: '#b8a8ff', emissive: '#7a5aff', emissiveIntensity: 1.5, metalness: 0.5, roughness: 0.3 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = i === 0 ? 0 : 26 + (i % 3) * 16;
      const p = new THREE.Group();
      p.position.set(Math.sin(a) * r, 0, -70 + Math.cos(a) * r);
      p.userData.baseY = (i % 3) * 4;
      p.userData.lift = 6 + (i % 4) * 4;
      mesh(new THREE.CylinderGeometry(6 - (i % 2), 4.6 - (i % 2) * 0.8, 1.6, 12), platMat, p, 0, 0, 0, { cast: true });
      const ring = mesh(new THREE.TorusGeometry(5.4 - (i % 2), 0.22, 8, 40), glowMat, p, 0, 1, 0);
      ring.rotation.x = Math.PI / 2;
      if (i % 3 === 0) {
        const obelisk = mesh(new THREE.ConeGeometry(1.8, 15, 4), glowMat, p, 0, 8.5, 0, { cast: true });
        obelisk.rotation.y = Math.PI / 4;
      }
      this.celestialRig.add(p);
      this.celestialPlatforms.push(p);
    }
    // planet and its orbiting bodies
    this.celestialPlanet = new THREE.Group();
    this.celestialPlanet.position.set(0, 42, -112);
    const planet = mesh(new THREE.SphereGeometry(18, 40, 28), new THREE.MeshStandardMaterial({ color: '#6a4ac8', emissive: '#2a1a58', emissiveIntensity: 0.9, roughness: 0.55 }), this.celestialPlanet);
    planet.scale.y = 0.96;
    const atmosphere = mesh(
      new THREE.SphereGeometry(19.2, 40, 28),
      new THREE.MeshBasicMaterial({ color: '#9a7aff', transparent: true, opacity: 0.075, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      this.celestialPlanet,
    );
    atmosphere.scale.y = 0.98;
    const planetRing = mesh(new THREE.TorusGeometry(27, 1.4, 8, 96), ringMat, this.celestialPlanet);
    planetRing.rotation.x = Math.PI / 2.6;
    this.celestialRig.add(this.celestialPlanet);
    this.moons = [];
    for (let i = 0; i < 4; i++) {
      const moon = mesh(new THREE.SphereGeometry(1.4 + random() * 1.8, 16, 12), material('#c8c0e8', { roughness: 0.8 }), this.celestialRig, 0, 0, 0);
      moon.userData.orbit = 22 + i * 5;
      moon.userData.speed = 0.25 + i * 0.1;
      moon.userData.phase = random() * Math.PI * 2;
      this.moons.push(moon);
    }
    // aurora ribbons
    this.auroraRibbons = [];
    const auroraColors = ['#5affc8', '#7a8aff', '#c86aff', '#5ad8ff'];
    for (let i = 0; i < 5; i++) {
      const ribbon = mesh(
        new THREE.PlaneGeometry(180, 26, 24, 1),
        new THREE.MeshBasicMaterial({ color: auroraColors[i % 4], transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
        this.celestialRig,
        0,
        48 + i * 6,
        -96 - i * 12,
      );
      ribbon.rotation.x = 0.25;
      ribbon.userData.baseY = 48 + i * 6;
      this.auroraRibbons.push(ribbon);
    }
    // distant star field for the celestial world
    const starGeo = new THREE.BufferGeometry();
    const starPositions = [];
    for (let i = 0; i < 1400; i++) {
      const a = random() * Math.PI * 2;
      const y = random() * 150 - 10;
      const r = 120 + random() * 130;
      starPositions.push(Math.cos(a) * r, y, Math.sin(a) * r - 60);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.celestialStars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#dfe6ff', size: 0.7, transparent: true, opacity: 0.9, depthWrite: false }));
    this.celestialRig.add(this.celestialStars);
  }

  // --- sky and weather -----------------------------------------------------
  buildSky() {
    this.weatherRig = new THREE.Group();
    this.scene.add(this.weatherRig);
    this.skyUniforms = {
      uTop: { value: new THREE.Color('#5f9fdf') },
      uBottom: { value: new THREE.Color('#d8ecf7') },
      uHorizon: { value: new THREE.Color(lookFor('mountains').horizon) },
      uSun: { value: new THREE.Color(lookFor('mountains').sun) },
      uSunDirection: { value: new THREE.Vector3(...lookFor('mountains').sunDirection) },
      uOpacity: { value: 0 },
      uHaze: { value: lookFor('mountains').haze },
    };
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(240, 32, 18),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        fog: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.skyDome.position.set(0, 30, -70);
    this.weatherRig.add(this.skyDome);

    const soft = this.tex('soft', softCircleTexture);
    this.clouds = [];
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.SpriteMaterial({
        map: soft,
        color: '#ffffff',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const x = (this.random() - 0.5) * 170;
      const y = 20 + this.random() * 36;
      const z = -18 - this.random() * 150;
      const s = 16 + this.random() * 26;
      sprite.position.set(x, y, z);
      sprite.scale.set(s, s * 0.45, 1);
      sprite.userData.speed = 1.2 + this.random() * 2.4;
      sprite.userData.baseOpacity = 0.25 + this.random() * 0.4;
      this.weatherRig.add(sprite);
      this.clouds.push(sprite);
    }

    // High, slow cloud banks belong to the alpine world. They sit above the
    // rising mountain rig so the reveal gains a second atmospheric layer.
    if (this.mountainClouds) {
      for (let i = 0; i < 14; i++) {
        const mat = new THREE.SpriteMaterial({
          map: soft,
          color: '#eef2f4',
          transparent: true,
          opacity: 0.16 + this.random() * 0.12,
          depthWrite: false,
        });
        const cloud = new THREE.Sprite(mat);
        cloud.position.set((this.random() - 0.5) * 190, this.random() * 14, -50 - this.random() * 130);
        cloud.scale.set(28 + this.random() * 32, 8 + this.random() * 8, 1);
        cloud.userData.baseOpacity = mat.opacity;
        cloud.userData.phase = this.random() * Math.PI * 2;
        this.mountainClouds.add(cloud);
      }
    }

    // The storm ceiling is made of broad, dark, slow sheets rather than the
    // small fair-weather sprites. It only appears when cloud cover is called.
    if (this.stormClouds) {
      for (let i = 0; i < 20; i++) {
        const mat = new THREE.SpriteMaterial({
          map: soft,
          color: '#46515e',
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        });
        const cloud = new THREE.Sprite(mat);
        cloud.position.set((this.random() - 0.5) * 170, 28 + this.random() * 28, -8 - this.random() * 170);
        cloud.scale.set(32 + this.random() * 34, 10 + this.random() * 12, 1);
        cloud.userData.baseOpacity = 0.3 + this.random() * 0.28;
        cloud.userData.speed = 0.5 + this.random() * 0.9;
        this.stormClouds.add(cloud);
      }
    }

    // Low mist catches the forest's green light without adding another
    // particle system. Every bank is bounded and softly fades at its edges.
    this.forestMists = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        map: soft,
        color: '#a8c8b8',
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
      });
      const mist = new THREE.Sprite(mat);
      mist.position.set((this.random() - 0.5) * 96, 0.8 + this.random() * 2.4, -14 - this.random() * 126);
      mist.scale.set(24 + this.random() * 24, 3.2 + this.random() * 2.8, 1);
      mist.userData.baseX = mist.position.x;
      mist.userData.phase = this.random() * Math.PI * 2;
      this.worldGroups.forest.add(mist);
      this.forestMists.push(mist);
    }

    // rain
    const rainCount = 1800;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (this.random() - 0.5) * 120;
      rainPositions[i * 3 + 1] = this.random() * 60;
      rainPositions[i * 3 + 2] = 10 - this.random() * 170;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    this.rain = new THREE.Points(
      this.rainGeo,
      new THREE.PointsMaterial({ color: '#b8d4f0', size: 0.16, transparent: true, opacity: 0.65, depthWrite: false }),
    );
    this.weatherRig.add(this.rain);

    // fireflies
    const flyCount = 180;
    this.flyBase = [];
    const flyPositions = new Float32Array(flyCount * 3);
    for (let i = 0; i < flyCount; i++) {
      const x = (this.random() - 0.5) * 90;
      const y = 1 + this.random() * 12;
      const z = -8 - this.random() * 120;
      this.flyBase.push([x, y, z, this.random() * Math.PI * 2]);
      flyPositions.set([x, y, z], i * 3);
    }
    this.flyGeo = new THREE.BufferGeometry();
    this.flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPositions, 3));
    this.fireflies = new THREE.Points(
      this.flyGeo,
      new THREE.PointsMaterial({ color: '#d8ff7a', size: 0.32, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.weatherRig.add(this.fireflies);

    // stars
    const starPositions = [];
    for (let i = 0; i < 1100; i++) {
      const a = this.random() * Math.PI * 2;
      const elevation = this.random() * Math.PI * 0.48;
      const r = 210;
      starPositions.push(
        Math.cos(a) * Math.cos(elevation) * r,
        Math.sin(elevation) * r + 12,
        Math.sin(a) * Math.cos(elevation) * r - 60,
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#eef2ff', size: 0.65, transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
    this.weatherRig.add(this.stars);

    // moon / sun disc
    const disc = this.tex('disc', () => discTexture('#f4f0d8', 'rgba(244,240,216,0)'));
    this.celestialDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: disc, color: '#f4f0d8', transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.celestialDisc.position.set(-70, 80, -160);
    this.celestialDisc.scale.set(28, 28, 1);
    this.weatherRig.add(this.celestialDisc);

    // Dust caught in the key light. Small, slow, and bounded so it reads
    // as atmosphere rather than confetti.
    const moteCount = 140;
    this.moteBase = [];
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const x = (this.random() - 0.5) * 26;
      const y = this.random() * 24;
      const z = 4 - this.random() * 42;
      this.moteBase.push([x, y, z, this.random() * Math.PI * 2]);
      motePositions.set([x, y, z], i * 3);
    }
    this.moteGeo = new THREE.BufferGeometry();
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.motes = new THREE.Points(
      this.moteGeo,
      new THREE.PointsMaterial({ color: '#ffe2ae', size: 0.075, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.weatherRig.add(this.motes);
  }

  // --- per-frame state application ----------------------------------------
  update(dt) {
    this.time += dt;
    const state = this.director.state;
    const k = 1 - Math.exp(-dt * 2.6); // gentle mechanical damping

    // One photographic instrument, five restrained world treatments. The
    // transition is eased so changing worlds never snaps the grade.
    blendLook(this.look, lookFor(state.world), 1 - Math.exp(-dt * 1.5));
    this.renderer.toneMappingExposure = this.look.exposure;
    if (this.post) this.post.setLook(this.look);

    // world wagon
    const slot = Math.max(0, WORLD_SLOTS.indexOf(state.world));
    this.targetSlotX = slot * SLOT_X;
    this.currentSlotX += (this.targetSlotX - this.currentSlotX) * (1 - Math.exp(-dt * 1.4));
    this.worldWagon.position.x = -this.currentSlotX;
    this.weatherRig.position.x = this.currentSlotX;

    // scale transformation: only the active world monumentalizes
    this.worldScale += (state.worldScale - this.worldScale) * k;
    for (const name of WORLD_SLOTS) {
      const g = this.worldGroups[name];
      const target = name === state.world ? this.worldScale : 1;
      const s = g.scale.x + (target - g.scale.x) * k;
      g.scale.setScalar(s);
    }

    // curtains travel open/closed
    for (const { mesh: curtain, side, baseX } of this.curtains) {
      const open = state.curtains;
      curtain.position.x = baseX + side * open * 9.6;
      curtain.scale.x = 1 - open * 0.62;
      curtain.rotation.y = side * open * 0.22;
    }
    for (const tie of this.tiebacks) tie.visible = state.curtains > 0.35;

    // revolve
    const targetAngle = THREE.MathUtils.degToRad(state.turntable);
    let delta = targetAngle - this.revolve.rotation.y;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.revolve.rotation.y += delta * (1 - Math.exp(-dt * 1.6));

    // stage trap and rising architecture
    this.trapLift.position.y = state.traps * 3.6;
    for (const tower of this.palaceTowers) {
      tower.position.y = -24 + state.platform * 24 + Math.sin(this.time * 0.8) * 0.15;
    }
    for (const p of this.celestialPlatforms) {
      p.position.y = p.userData.baseY + state.platform * p.userData.lift;
    }

    // signature moment: the painting unfolds into dimensional layers,
    // the mountains rise from beneath the stage, the house dissolves.
    const u = state.unfold;
    this.mountainRig.position.y = -62 + state.traps * 62;
    this.mountainRig.scale.set(0.25 + u * 0.75, 0.25 + u * 0.75, 0.25 + u * 0.75);
    this.paintingFrame.material.transparent = true;
    this.paintingFrame.material.opacity = 1 - smoothstep(0.72, 0.98, u);
    for (const layer of this.paintLayers) {
      const { mesh: m, mat, index } = layer;
      const spread = [2.8, 3.2, 3.6][index];
      const targetZ = [-30, -20, -8][index];
      m.scale.set(1 + u * (spread - 1), 1 + u * (index === 0 ? 0.8 : 1.25), 1);
      m.position.y = 8.3 + u * (index === 0 ? 10 : index === 1 ? 6 : 2.5);
      m.position.z = layer.baseZ + u * (targetZ - layer.baseZ);
      m.rotation.x = u * (index === 2 ? 0.16 : index === 1 ? -0.08 : 0);
      m.rotation.y = u * (index === 0 ? 0 : index === 1 ? -0.08 : 0.1);
      mat.opacity = 1 - smoothstep(0.9, 1, u);
    }
    this.applyWallsFade(state.wallsFade);

    this.updateWorldAnimation(dt, state);
    this.updateWeather(dt, state);
    this.updateLighting(dt, state);
    this.updatePerformers(dt);
    this.cameraDirector.update(dt, this.director, {
      performerPosition: (id) => this.performerPosition(id),
      worldCenter: (out) => out.set(0, 6, -24),
    });
  }

  applyWallsFade(amount) {
    if (!this.shell) return;
    this.shell.position.y = amount * 34;
    this.shell.visible = amount < 0.999;
    for (const mat of this.shell.userData.materials || []) {
      mat.transparent = true;
      mat.opacity = 1 - amount;
    }
    // fade all shell materials, collected lazily
    if (!this.shell.userData.materials) {
      const mats = new Set();
      this.shell.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of list) {
            m.transparent = true;
            mats.add(m);
          }
        }
      });
      this.shell.userData.materials = [...mats];
      for (const m of this.shell.userData.materials) m.transparent = true;
    }
    for (const m of this.shell.userData.materials) m.opacity = 1 - amount;
    this.chandelier.position.y = 17 + amount * 30;
    this.chandelier.visible = amount < 0.999;
    // seats and other house elements rise and dissolve with the shell
    for (const entry of this.fadingArchitecture) {
      if (entry.stay) continue;
      entry.group.position.y = entry.baseY + amount * 22;
      entry.group.visible = amount < 0.999;
      for (const mat of entry.materials) {
        mat.transparent = true;
        mat.opacity = 1 - amount;
      }
    }
  }

  updateWorldAnimation(dt, state) {
    // sea
    if (this.seaGeo) {
      const pos = this.seaGeo.attributes.position;
      const arr = pos.array;
      const storm = 0.7 + state.weather.rain * 1.8;
      for (let i = 0; i < pos.count; i++) {
        const x = this.seaBase[i * 3];
        const z = this.seaBase[i * 3 + 2];
        arr[i * 3 + 1] = Math.sin(x * 0.18 + this.time * 1.5) * 0.6 * storm + Math.cos(z * 0.14 + this.time * 1.1) * 0.45 * storm;
      }
      pos.needsUpdate = true;
      this.seaGeo.computeVertexNormals();
    }
    if (this.lighthouseRotor) this.lighthouseRotor.rotation.y = this.time * 0.32;
    if (this.lighthouseBeam) this.lighthouseBeam.material.opacity = 0.08 + state.weather.lightning * 0.1;
    if (this.coastFoam) {
      for (const [i, foam] of this.coastFoam.entries()) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.75 + foam.userData.phase);
        const scale = 1 + pulse * 0.08;
        foam.scale.set(scale, scale, scale);
        foam.material.opacity = 0.1 + pulse * 0.11;
      }
    }

    // forest dream motion
    for (const [i, tree] of this.forestTrees.entries()) {
      tree.rotation.z = Math.sin(this.time * 0.35 + i) * 0.012;
    }
    if (this.forestVines) {
      for (const [i, vine] of this.forestVines.entries()) {
        vine.rotation.z = Math.sin(this.time * 0.45 + vine.userData.phase) * 0.035;
        vine.position.y = vine.userData.baseY + Math.sin(this.time * 0.3 + i) * 0.08;
      }
      for (const [i, well] of this.forestLightWells.entries()) {
        well.material.opacity = well.userData.baseOpacity * (0.8 + Math.sin(this.time * 0.22 + i) * 0.2);
      }
    }
    for (const [i, m] of this.mushrooms.entries()) {
      m.scale.setScalar(1 + Math.sin(this.time * 1.3 + i * 2) * 0.08);
    }

    // celestial mechanics
    if (this.celestialRings) {
      for (const [i, ring] of this.celestialRings.entries()) {
        ring.rotation.z += dt * (0.05 + i * 0.025) * (i % 2 ? -1 : 1);
      }
      this.celestialPlanet.rotation.y += dt * 0.05;
      for (const [i, moon] of this.moons.entries()) {
        const a = this.time * moon.userData.speed + moon.userData.phase;
        moon.position.set(Math.sin(a) * moon.userData.orbit, 42 + Math.sin(a * 0.7) * 8, -112 + Math.cos(a) * moon.userData.orbit);
      }
      for (const [i, ribbon] of this.auroraRibbons.entries()) {
        ribbon.position.y = ribbon.userData.baseY + Math.sin(this.time * 0.3 + i) * 4;
        ribbon.rotation.z = Math.sin(this.time * 0.16 + i * 1.7) * 0.08;
        ribbon.material.opacity = state.weather.aurora * (0.1 + (i % 3) * 0.03);
      }
      this.celestialStars.material.opacity = 0.5 + state.weather.stars * 0.5;
      if (this.celestialArcs) {
        for (const [i, arc] of this.celestialArcs.entries()) arc.rotation.z += dt * (0.004 + i * 0.002);
      }
      if (this.celestialShards) {
        this.celestialShards.rotation.y += dt * 0.008;
        for (const shard of this.celestialShards.children) shard.rotation.y += dt * shard.userData.spin;
      }
    }
    if (this.palaceBanners) {
      for (const banner of this.palaceBanners) {
        banner.rotation.y = banner.userData.baseRotation + Math.sin(this.time * 0.55 + banner.userData.phase) * 0.025;
      }
      for (const flame of this.palaceFlames) {
        const flicker = 0.9 + Math.sin(this.time * 7.3 + flame.userData.phase) * 0.12 + Math.sin(this.time * 13.1 + flame.userData.phase) * 0.06;
        flame.scale.y = 1.7 * flicker;
        flame.scale.x = 1 / Math.sqrt(flicker);
      }
    }
    if (this.alpineLake) this.alpineLake.material.opacity = 0.68 + Math.sin(this.time * 0.6) * 0.08;
  }

  updateWeather(dt, state) {
    const w = state.weather;
    // clouds travel through the revealed environment
    const cloudBudget = Math.floor(this.clouds.length * (this.quality.particles ?? 1));
    if (!this.cloudTint) this.cloudTint = new THREE.Color('#f4f1e8');
    this.cloudTint.lerp(new THREE.Color(lookFor(state.world).cloud), 1 - Math.exp(-dt * 1.5));
    this.clouds.forEach((cloud, index) => {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 95) cloud.position.x = -95;
      cloud.material.color.copy(this.cloudTint);
      cloud.material.opacity = cloud.userData.baseOpacity * w.clouds;
      cloud.visible = w.clouds > 0.01 && index < cloudBudget;
    });
    if (this.mountainClouds) {
      this.mountainClouds.visible = state.world === 'mountains' && w.clouds > 0.02;
      for (const [i, cloud] of this.mountainClouds.children.entries()) {
        cloud.position.x += dt * (0.25 + (i % 3) * 0.08);
        if (cloud.position.x > 105) cloud.position.x = -105;
        cloud.material.opacity = cloud.userData.baseOpacity * w.clouds;
      }
    }
    this.stormClouds.visible = state.world === 'coast' && w.clouds > 0.25;
    if (this.stormClouds.visible) {
      for (const cloud of this.stormClouds.children) {
        cloud.position.x += dt * cloud.userData.speed;
        if (cloud.position.x > 100) cloud.position.x = -100;
        cloud.material.opacity = cloud.userData.baseOpacity * Math.min(1, w.clouds * 1.25);
      }
    }
    if (this.forestMists) {
      for (const [i, mist] of this.forestMists.entries()) {
        mist.visible = state.world === 'forest' && w.fog > 0.01;
        mist.position.x = mist.userData.baseX + Math.sin(this.time * 0.08 + mist.userData.phase) * 7;
        mist.material.opacity = (0.025 + w.fog * 0.09) * (0.75 + Math.sin(this.time * 0.17 + i) * 0.25);
      }
    }

    // rain falls
    this.rain.visible = w.rain > 0.01;
    if (this.rain.visible) {
      const arr = this.rainGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * (26 + (i % 13));
        arr[i] -= dt * 3;
        if (arr[i + 1] < 0) {
          arr[i + 1] = 55 + this.random() * 10;
          arr[i] = (this.random() - 0.5) * 120;
        }
      }
      this.rainGeo.attributes.position.needsUpdate = true;
      this.rain.material.opacity = 0.25 + w.rain * 0.65;
    }

    // fireflies wander
    this.fireflies.visible = w.fireflies > 0.01;
    if (this.fireflies.visible) {
      const arr = this.flyGeo.attributes.position.array;
      for (let i = 0; i < this.flyBase.length; i++) {
        const [x, y, z, phase] = this.flyBase[i];
        arr[i * 3] = x + Math.sin(this.time * 0.7 + phase) * 3;
        arr[i * 3 + 1] = y + Math.sin(this.time * 1.1 + phase * 2) * 1.4;
        arr[i * 3 + 2] = z + Math.cos(this.time * 0.5 + phase) * 2;
      }
      this.flyGeo.attributes.position.needsUpdate = true;
      this.fireflies.material.opacity = w.fireflies;
    }

    // Dust drifts only where the stage light can catch it.
    if (this.motes) {
      const arr = this.moteGeo.attributes.position.array;
      for (let i = 0; i < this.moteBase.length; i++) {
        const [x, y, z, phase] = this.moteBase[i];
        arr[i * 3] = x + Math.sin(this.time * 0.3 + phase) * 0.8;
        arr[i * 3 + 1] = (y + this.time * 0.22) % 24;
        arr[i * 3 + 2] = z + Math.cos(this.time * 0.24 + phase) * 0.5;
      }
      this.moteGeo.attributes.position.needsUpdate = true;
      this.motes.visible = this.quality.tier !== 'low';
    }

    // lightning
    this.nextLightning -= dt;
    if (w.lightning > 0.05 && this.nextLightning <= 0) {
      this.lightningFlash = 0.7 + this.random() * 0.3;
      this.nextLightning = 2.5 + this.random() * 7 * (1.1 - w.lightning);
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.6);
    this.lightningOutput = this.lightningFlash * (this.reducedMotion ? 0.22 : 1);
    this.lightningLight.intensity = this.lightningOutput * 2600;

    this.stars.material.opacity = w.stars * 0.9;
    this.stars.visible = w.stars > 0.01;
    this.celestialDisc.material.opacity = 0.3 + w.stars * 0.7;

    // atmospheric fog follows the weather rig
    const targetFog = new THREE.Color(LIGHTING_PRESETS[state.lighting.preset]?.fog || '#16120e');
    this.scene.fog.color.lerp(targetFog, 1 - Math.exp(-dt * 1.8));
    this.scene.background.copy(this.scene.fog.color);
    const targetDensity = 0.0012 + w.fog * 0.026 + (this.lightningOutput || 0) * 0.002;
    this.scene.fog.density += (targetDensity - this.scene.fog.density) * (1 - Math.exp(-dt * 2));
  }

  updateLighting(dt, state) {
    const preset = LIGHTING_PRESETS[state.lighting.preset] || LIGHTING_PRESETS.house;
    const k = 1 - Math.exp(-dt * 3);
    const lightningBoost = this.lightningFlash * 4;
    this.key.color.lerp(new THREE.Color(state.lighting.color), k);
    this.key.intensity += ((state.lighting.rigs.key ? preset.keyI * 1200 * state.lighting.intensity : 0) + lightningBoost * 1200 - this.key.intensity) * k;
    this.back.color.lerp(new THREE.Color(preset.back), k);
    this.back.intensity += ((state.lighting.rigs.back ? preset.backI * state.lighting.intensity : 0) - this.back.intensity) * k;
    this.hemi.color.lerp(new THREE.Color(preset.hemi), k);
    this.hemi.intensity += (preset.hemiI - this.hemi.intensity) * k;
    this.ambient.intensity += (preset.ambient + lightningBoost - this.ambient.intensity) * k;
    for (const light of this.footlights) {
      light.intensity += ((state.lighting.rigs.foot ? 90 * state.lighting.intensity : 0) - light.intensity) * k;
    }
    this.houseLight.intensity += ((state.lighting.rigs.house ? state.houseLights * 200 : 0) - this.houseLight.intensity) * k;
    if (this.lightShaft) {
      const shaftTarget = state.lighting.rigs.key ? 0.014 + state.lighting.intensity * 0.022 : 0;
      this.lightShaft.material.opacity += (shaftTarget - this.lightShaft.material.opacity) * k;
      this.lightShaft.material.color.copy(this.key.color);
      this.lightShaft.visible = this.quality.tier !== 'low';
    }
    // world sky colour
    const [top, bottom] = WORLD_SKY[state.world] || WORLD_SKY.mountains;
    this.skyColors.top.lerp(new THREE.Color(top), k);
    this.skyColors.bottom.lerp(new THREE.Color(bottom), k);
    if (this.skyUniforms) {
      const look = lookFor(state.world);
      this.skyUniforms.uTop.value.copy(this.skyColors.top);
      this.skyUniforms.uBottom.value.copy(this.skyColors.bottom);
      this.skyUniforms.uHorizon.value.lerp(new THREE.Color(look.horizon), k);
      this.skyUniforms.uSun.value.lerp(new THREE.Color(look.sun), k);
      this.skyUniforms.uSunDirection.value.lerp(new THREE.Vector3(...look.sunDirection), k).normalize();
      this.skyUniforms.uHaze.value += (look.haze - this.skyUniforms.uHaze.value) * k;
    }
    const skyAmount = state.world === 'palace'
      ? 0
      : state.world === 'mountains'
        ? smoothstep(0, 0.45, state.unfold)
        : 1;
    if (this.skyUniforms) this.skyUniforms.uOpacity.value = skyAmount;
    else this.skyDome.material.opacity = skyAmount;
    this.skyDome.visible = skyAmount > 0.002;
  }

  updatePerformers(dt) {
    const cast = this.director.cast.list;
    const alive = new Set();
    for (const p of cast) {
      alive.add(p.id);
      let rig = this.performerRigs.get(p.id);
      if (!rig) {
        rig = new PerformerRig(p, CANVAS_OK ? (canvas) => {
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          return texture;
        } : null);
        this.scene.add(rig.group);
        this.performerRigs.set(p.id, rig);
      }
      rig.update(p, dt, this.time, this.director.state.selectedPerformer === p.id, this.worldScale);
    }
    for (const [id, rig] of this.performerRigs) {
      if (!alive.has(id)) {
        this.scene.remove(rig.group);
        rig.dispose();
        this.performerRigs.delete(id);
      }
    }
  }

  performerPosition(id, out = new THREE.Vector3()) {
    const p = this.director.cast.list.find((entry) => entry.id === id) || this.director.cast.list[0];
    if (!p) return out.set(0, 3, -4);
    return out.set(p.x, 3, p.z);
  }

  setQuality(quality) {
    if (!quality) return this.quality;
    this.quality = { ...this.quality, ...quality };
    const ratio = Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      this.quality.pixelRatio || 1,
    );
    this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = this.quality.shadows !== false;
    if (this.post) this.post.setQuality(this.quality.tier);
    const scale = this.quality.particles ?? 1;
    for (const [points, total] of [[this.rain, 1800], [this.fireflies, 180], [this.stars, 1100], [this.motes, 140]]) {
      if (points?.geometry?.setDrawRange) points.geometry.setDrawRange(0, Math.max(1, Math.floor(total * scale)));
    }
    this.onResize();
    return this.quality;
  }

  setReducedMotion(reduced) {
    this.reducedMotion = !!reduced;
    if (this.post) this.post.setReducedMotion(this.reducedMotion);
  }

  onResize() {
    const width = this.container.clientWidth || 960;
    const height = this.container.clientHeight || 540;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.post) this.post.setSize(width, height);
  }

  render() {
    if (this.contextLost) return;
    if (this.post) {
      this.post.render(this.scene, this.camera);
      this.renderInfo = this.post.sceneInfo;
    } else {
      this.renderer.render(this.scene, this.camera);
      this.renderInfo = this.renderer.info.render;
    }
  }

  dispose() {
    if (this.unsubscribe) this.unsubscribe();
    if (this.post) this.post.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
  }
}
