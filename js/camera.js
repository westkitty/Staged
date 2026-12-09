// js/camera.js — Live cinematic camera direction.
//
// Shots are not cuts: each new shot begins from wherever the camera
// actually is and eases into a moving composition. The dolly shot is the
// signature move — it travels from the auditorium, through the unfolding
// proscenium, and into the landscape itself.

import * as THREE from 'three';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);

export class CameraDirector {
  constructor(camera) {
    this.camera = camera;
    this.shot = 'audience';
    this.shotTime = 0;
    this.target = new THREE.Vector3(0, 7, -8);
    this.desired = new THREE.Vector3();
    this.desiredTarget = new THREE.Vector3();
    this.free = {
      yaw: 0,
      pitch: -0.22,
      position: new THREE.Vector3(0, 10, 34),
      initialized: false,
    };
    this.reducedMotion = false;
    this.dollyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 9, 19),
      new THREE.Vector3(0, 9, 6),
      new THREE.Vector3(0, 11, -20),
      new THREE.Vector3(0, 17, -52),
      new THREE.Vector3(0, 24, -88),
      new THREE.Vector3(0, 28, -128),
    ]);
  }

  reset() {
    this.shot = 'audience';
    this.shotTime = 0;
    this.target.set(0, 7, -8);
    this.free.initialized = false;
    this.free.yaw = 0;
    this.free.pitch = -0.22;
    this.free.position.set(0, 10, 34);
    this.camera.position.set(0, 10, 34);
  }

  setReducedMotion(reduced) {
    this.reducedMotion = !!reduced;
  }

  setShot(shot) {
    if (shot === this.shot) return;
    this.shot = shot;
    this.shotTime = 0;
    if (shot === 'free' && !this.free.initialized) {
      this.free.position.copy(this.camera.position);
      const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.free.yaw = euler.y;
      this.free.pitch = euler.x;
      this.free.initialized = true;
    }
  }

  freeLook(dx, dy) {
    this.free.yaw -= dx * 0.003;
    this.free.pitch -= dy * 0.003;
    this.free.pitch = Math.max(-1.35, Math.min(1.35, this.free.pitch));
  }

  freeMove(forward, right, up, dt) {
    const speed = (keysShift() ? 22 : 10) * dt;
    const dir = new THREE.Vector3(-Math.sin(this.free.yaw), 0, -Math.cos(this.free.yaw));
    const side = new THREE.Vector3(Math.cos(this.free.yaw), 0, -Math.sin(this.free.yaw));
    this.free.position.addScaledVector(dir, forward * speed);
    this.free.position.addScaledVector(side, right * speed);
    this.free.position.y += up * speed;
    this.free.position.y = Math.max(1.2, this.free.position.y);
  }

  update(dt, director, api) {
    const requested = director.state.camera.shot;
    this.setShot(requested);
    this.shotTime += dt;

    if (this.shot === 'free') {
      this.camera.position.copy(this.free.position);
      const euler = new THREE.Euler(this.free.pitch, this.free.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
      return;
    }

    const t = this.shotTime;
    const pos = this.desired;
    const look = this.desiredTarget;
    const cast = director.cast.list;
    const selected = director.state.selectedPerformer;

    switch (this.shot) {
      case 'audience':
        pos.set(0, 10.5, 35);
        look.set(0, 7.2, -7);
        break;
      case 'proscenium':
        pos.set(this.reducedMotion ? 0 : Math.sin(t * 0.11) * 1.2, 9.2, 19.5);
        look.set(0, 7.2, -12);
        break;
      case 'stageLeft':
        pos.set(-19, 8.5, 11);
        look.set(0, 5, -9);
        break;
      case 'stageRight':
        pos.set(19, 8.5, 11);
        look.set(0, 5, -9);
        break;
      case 'crane': {
        const u = this.reducedMotion ? 1 : ease(clamp01(t / 10));
        pos.set(18 - u * 8, 12 + u * 24, 15 - u * 2);
        look.set(0, 4 + u * 4, -26 - u * 24);
        break;
      }
      case 'close': {
        const id = selected || (cast[0] && cast[0].id);
        const p = api.performerPosition(id, new THREE.Vector3());
        pos.set(p.x + 3.4, p.y + 0.9, p.z + 4.8);
        look.set(p.x, p.y - 0.4, p.z);
        break;
      }
      case 'dolly': {
        const u = this.reducedMotion ? 1 : ease(clamp01(t / 16));
        this.dollyCurve.getPoint(u, pos);
        look.set(pos.x * 0.3, 6 + u * 16, pos.z - 32 - u * 16);
        break;
      }
      case 'orbit': {
        const radius = director.state.world === 'celestial' ? 40 : 27;
        const a = this.reducedMotion ? 0.5 : t * 0.16 + 0.5;
        pos.set(Math.sin(a) * radius, 12 + (this.reducedMotion ? 0 : Math.sin(t * 0.22) * 4), -18 + Math.cos(a) * radius);
        look.set(0, 5, -20);
        break;
      }
      default:
        pos.copy(this.camera.position);
        look.copy(this.target);
    }

    const follow = this.reducedMotion ? 6 : this.shot === 'dolly' ? 3.4 : 2.2;
    const blend = 1 - Math.exp(-dt * follow);
    this.camera.position.lerp(pos, blend);
    this.target.lerp(look, blend);
    this.camera.lookAt(this.target);
  }
}

function keysShift() {
  return typeof window !== 'undefined' && window.__stageShift === true;
}
