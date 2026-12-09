// tests/stub/three.mjs — Minimal Three.js surface for headless verification.
// It implements the math, object graph, geometries and renderer methods the
// instrument uses, so the real scene code can run in Node without a GPU.

export class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y) { this.x = x; this.y = y; return this; }
}

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
  setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
  normalize() { const length = Math.hypot(this.x, this.y, this.z) || 1; return this.multiplyScalar(1 / length); }
  toArray() { return [this.x, this.y, this.z]; }
}

export class Color {
  constructor(value = '#ffffff') { this.set(value); }
  set(value) {
    if (value && value.isColor) return this.copy(value);
    if (typeof value === 'number') {
      this.r = ((value >> 16) & 255) / 255;
      this.g = ((value >> 8) & 255) / 255;
      this.b = (value & 255) / 255;
    } else if (typeof value === 'string') {
      const hex = value.replace('#', '');
      const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.padEnd(6, '0').slice(0, 6);
      const n = parseInt(full, 16) || 0;
      this.r = ((n >> 16) & 255) / 255;
      this.g = ((n >> 8) & 255) / 255;
      this.b = (n & 255) / 255;
    } else {
      this.r = this.g = this.b = 1;
    }
    this.isColor = true;
    return this;
  }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  clone() { return new Color().copy(this); }
  lerp(c, a) { this.r += (c.r - this.r) * a; this.g += (c.g - this.g) * a; this.b += (c.b - this.b) * a; return this; }
}

export class Euler {
  constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setFromQuaternion() { return this; }
}

export class Quaternion {
  setFromEuler(e) { this.euler = { x: e.x, y: e.y, z: e.z }; return this; }
}

export class BufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
    this.count = array.length / itemSize;
    this.needsUpdate = false;
  }
  getX(i) { return this.array[i * this.itemSize]; }
  getY(i) { return this.array[i * this.itemSize + 1]; }
  getZ(i) { return this.array[i * this.itemSize + 2]; }
  setX(i, v) { this.array[i * this.itemSize] = v; return this; }
  setY(i, v) { this.array[i * this.itemSize + 1] = v; return this; }
  setZ(i, v) { this.array[i * this.itemSize + 2] = v; return this; }
}
export const Float32BufferAttribute = BufferAttribute;

export class BufferGeometry {
  constructor() {
    this.attributes = {};
    const positions = new Float32Array(0);
    this.attributes.position = new BufferAttribute(positions, 3);
  }
  setAttribute(name, attribute) { this.attributes[name] = attribute; return this; }
  getAttribute(name) { return this.attributes[name]; }
  computeVertexNormals() { this.normalsComputed = true; }
  setDrawRange(start, count) { this.drawRange = { start, count }; }
  dispose() {}
}

class PlaneGeometry extends BufferGeometry {
  constructor(width = 1, height = 1, sx = 1, sy = 1) {
    super();
    const verts = [];
    for (let iy = 0; iy <= sy; iy++) {
      for (let ix = 0; ix <= sx; ix++) {
        const x = (ix / sx - 0.5) * width;
        const y = (0.5 - iy / sy) * height;
        verts.push(x, y, 0);
      }
    }
    this.attributes.position = new BufferAttribute(new Float32Array(verts), 3);
  }
  rotateX(angle) {
    const p = this.attributes.position;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const z = p.getZ(i);
      p.setY(i, y * c - z * s);
      p.setZ(i, y * s + z * c);
    }
    return this;
  }
}

class BoxGeometry extends BufferGeometry {
  constructor(width = 1, height = 1, depth = 1) {
    super();
    this.attributes.position = new BufferAttribute(new Float32Array([
      -width / 2, -height / 2, -depth / 2, width / 2, height / 2, depth / 2,
    ]), 3);
    this.width = width; this.height = height; this.depth = depth;
  }
}
class CylinderGeometry extends BufferGeometry {
  constructor(rt = 1, rb = 1, h = 1, seg = 8) { super(); this.rt = rt; this.rb = rb; this.height = h; this.segments = seg; }
}
class SphereGeometry extends BufferGeometry {
  constructor(r = 1, w = 8, h = 6) { super(); this.radius = r; this.widthSegments = w; this.heightSegments = h; }
}
class ConeGeometry extends BufferGeometry {
  constructor(r = 1, h = 1, seg = 8) { super(); this.radius = r; this.height = h; this.segments = seg; }
}
class CircleGeometry extends PlaneGeometry {
  constructor(r = 1, seg = 8) { super(r * 2, r * 2, 1, 1); this.radius = r; this.segments = seg; }
}
class TorusGeometry extends BufferGeometry {
  constructor(r = 1, t = 0.4, rs = 8, ts = 6, arc = Math.PI * 2) { super(); this.radius = r; this.tube = t; this.arc = arc; }
}
class RingGeometry extends BufferGeometry {
  constructor(inner = 0.5, outer = 1, seg = 8) { super(); this.inner = inner; this.outer = outer; this.segments = seg; }
}
class IcosahedronGeometry extends BufferGeometry {
  constructor(r = 1, detail = 0) { super(); this.radius = r; this.detail = detail; }
}

export class CatmullRomCurve3 {
  constructor(points) { this.points = points; }
  getPoint(u, out = new Vector3()) {
    const pts = this.points;
    const scaled = u * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(scaled));
    const t = scaled - i;
    const a = pts[i];
    const b = pts[i + 1];
    return out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }
}

export class Material {
  constructor(params = {}) {
    this.params = params;
    this.color = new Color(params.color || '#ffffff');
    this.emissive = new Color(params.emissive || '#000000');
    this.emissiveIntensity = params.emissiveIntensity ?? 1;
    this.opacity = params.opacity ?? 1;
    this.transparent = !!params.transparent;
    this.depthWrite = params.depthWrite ?? true;
    this.side = params.side;
    this.map = params.map || null;
    this.fog = params.fog;
    this.toneMapped = params.toneMapped ?? true;
    this.rotation = 0;
    this.needsUpdate = false;
  }
  dispose() {}
}
export class MeshStandardMaterial extends Material {}
export class MeshBasicMaterial extends Material {}
export class ShaderMaterial extends Material {
  constructor(params = {}) {
    super(params);
    this.uniforms = params.uniforms || {};
    this.vertexShader = params.vertexShader || '';
    this.fragmentShader = params.fragmentShader || '';
  }
}
export class PointsMaterial extends Material {
  constructor(params = {}) { super(params); this.size = params.size ?? 1; }
}
export class SpriteMaterial extends Material {
  constructor(params = {}) { super(params); this.rotation = 0; }
}

export class Texture {
  constructor(image) {
    this.image = image;
    this.repeat = new Vector2(1, 1);
    this.colorSpace = '';
    this.wrapS = this.wrapT = 0;
    this.anisotropy = 1;
  }
  dispose() {}
}
export class CanvasTexture extends Texture {}
export class DataTexture extends Texture {}

export class Object3D {
  constructor() {
    this.children = [];
    this.parent = null;
    this.position = new Vector3();
    this.rotation = new Euler();
    this.quaternion = new Quaternion();
    this.scale = new Vector3(1, 1, 1);
    this.visible = true;
    this.userData = {};
    this.castShadow = false;
    this.receiveShadow = false;
  }
  add(...objects) {
    for (const object of objects) {
      if (!object) continue;
      object.parent = this;
      this.children.push(object);
    }
    return this;
  }
  remove(object) {
    const i = this.children.indexOf(object);
    if (i >= 0) this.children.splice(i, 1);
    return this;
  }
  traverse(fn) {
    fn(this);
    for (const child of this.children) child.traverse(fn);
  }
  lookAt() { return this; }
}

export class Mesh extends Object3D {
  constructor(geometry = new BufferGeometry(), mat = new Material()) {
    super();
    this.geometry = geometry;
    this.material = mat;
    this.isMesh = true;
  }
}
export class Points extends Object3D {
  constructor(geometry, mat) { super(); this.geometry = geometry; this.material = mat; this.isPoints = true; }
}
export class Sprite extends Object3D {
  constructor(mat) { super(); this.material = mat; this.isSprite = true; }
}

export class Scene extends Object3D {
  constructor() { super(); this.background = new Color('#000000'); this.fog = null; }
}

export class PerspectiveCamera extends Object3D {
  constructor(fov = 50, aspect = 1, near = 0.1, far = 1000) {
    super();
    this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
  }
  updateProjectionMatrix() {}
  lookAt(target) { this.lookTarget = target.clone ? target.clone() : target; }
}

export class FogExp2 {
  constructor(color, density) { this.color = new Color(color); this.density = density; }
}

export class Light extends Object3D {
  constructor(color = '#ffffff', intensity = 1) { super(); this.color = new Color(color); this.intensity = intensity; }
}
export class AmbientLight extends Light {}
export class HemisphereLight extends Light {
  constructor(sky, ground, intensity) { super(sky, intensity); this.groundColor = new Color(ground); }
}
export class DirectionalLight extends Light {
  constructor(color, intensity) { super(color, intensity); this.target = new Object3D(); }
}
export class PointLight extends Light {
  constructor(color, intensity, distance = 0, decay = 2) { super(color, intensity); this.distance = distance; this.decay = decay; }
}
export class SpotLight extends Light {
  constructor(color, intensity, distance = 0, angle = 1, penumbra = 0, decay = 2) {
    super(color, intensity);
    this.distance = distance; this.angle = angle; this.penumbra = penumbra; this.decay = decay;
    this.target = new Object3D();
    this.castShadow = false;
    this.shadow = {
      mapSize: new Vector2(1024, 1024),
      camera: { near: 0.1, far: 500 },
      bias: 0,
    };
  }
}

export class WebGLRenderer {
  constructor() {
    this.domElement = {
      parentNode: null,
      style: {},
      width: 960,
      height: 540,
      toDataURL: () => 'data:image/png;base64,',
    };
    this.shadowMap = { enabled: false, type: 0 };
    this.info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, reset() {} };
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
    this.outputColorSpace = '';
  }
  setPixelRatio() {}
  setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
  render() {}
  dispose() {}
}

export class Raycaster {
  constructor() { this.ray = { intersectPlane: () => null }; }
  setFromCamera() {}
}
export class Plane {
  constructor(normal, constant = 0) { this.normal = normal; this.constant = constant; }
}

export const MathUtils = {
  degToRad: (d) => (d * Math.PI) / 180,
  radToDeg: (r) => (r * 180) / Math.PI,
  clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
};

export const SRGBColorSpace = 'srgb';
export const PCFSoftShadowMap = 2;
export const ACESFilmicToneMapping = 4;
export const RepeatWrapping = 1000;
export const DoubleSide = 2;
export const AdditiveBlending = 2;
export const BackSide = 1;

export {
  PlaneGeometry,
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  ConeGeometry,
  CircleGeometry,
  TorusGeometry,
  RingGeometry,
  IcosahedronGeometry,
};

export class Group extends Object3D {}
