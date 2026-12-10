// js/performers.js — Articulated theatrical performers.
//
// Every performer is a small rig of hinged limbs, not a sprite. Walking
// bends knees and swings arms, dancing raises the whole body, bows hinge
// at the waist, and spins turn the whole costume. Hats and silhouette
// colours make each member of the company readable from the back row.

import * as THREE from 'three';

function limb(radiusTop, radiusBottom, length, mat) {
  const pivot = new THREE.Group();
  const segment = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 8), mat);
  segment.position.y = -length / 2;
  segment.castShadow = true;
  pivot.add(segment);
  return pivot;
}

export class PerformerRig {
  constructor(data, makeTexture) {
    this.id = data.id;
    this.group = new THREE.Group();
    this.phase = (data.id * 1.7) % (Math.PI * 2);
    this.lastX = data.x;
    this.lastZ = data.z;
    this.yaw = data.side > 0 ? -Math.PI / 2 : Math.PI / 2;

    const costume = new THREE.MeshStandardMaterial({ color: data.costume, roughness: 0.62, metalness: 0.08 });
    const trim = new THREE.MeshStandardMaterial({ color: '#e8cf8a', metalness: 0.55, roughness: 0.35 });
    const skin = new THREE.MeshStandardMaterial({ color: '#e8b890', roughness: 0.8 });
    const boot = new THREE.MeshStandardMaterial({ color: '#241a18', roughness: 0.9 });
    this.costume = costume;

    // A soft contact shadow anchors the articulated body to the stage even
    // when adaptive quality disables the shadow map.
    let shadowMaterial;
    if (typeof document !== 'undefined' && makeTexture) {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
      gradient.addColorStop(0, 'rgba(0,0,0,0.72)');
      gradient.addColorStop(0.45, 'rgba(0,0,0,0.38)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 96, 96);
      const texture = makeTexture(canvas);
      shadowMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        toneMapped: false,
      });
    } else {
      shadowMaterial = new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
    }
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), shadowMaterial);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.025;
    this.group.add(this.contactShadow);

    this.hips = new THREE.Group();
    this.hips.position.y = 1.7;
    this.group.add(this.hips);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.74, 1.7, 12), costume);
    torso.position.y = 0.75;
    torso.castShadow = true;
    this.hips.add(torso);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.63, 0.09, 6, 20), trim);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.05;
    this.hips.add(belt);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.09, 6, 16), trim);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.62;
    this.hips.add(collar);

    this.head = new THREE.Group();
    this.head.position.y = 2.25;
    this.hips.add(this.head);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), skin);
    headMesh.castShadow = true;
    this.head.add(headMesh);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), skin);
    nose.position.set(0, 0, 0.42);
    this.head.add(nose);
    // eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1a1212' });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeMat);
      eye.position.set(side * 0.15, 0.08, 0.4);
      this.head.add(eye);
    }
    this.buildHat(data.hat, costume, trim);

    this.armL = limb(0.12, 0.16, 1.35, costume);
    this.armR = limb(0.12, 0.16, 1.35, costume);
    this.armL.position.set(-0.66, 1.45, 0);
    this.armR.position.set(0.66, 1.45, 0);
    this.hips.add(this.armL, this.armR);
    const handMat = skin;
    for (const arm of [this.armL, this.armR]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), handMat);
      hand.position.y = -1.4;
      arm.add(hand);
    }

    this.legL = limb(0.16, 0.13, 1.55, boot);
    this.legR = limb(0.16, 0.13, 1.55, boot);
    this.legL.position.set(-0.28, 0, 0);
    this.legR.position.set(0.28, 0, 0);
    this.hips.add(this.legL, this.legR);
    // the hips sit above the legs; the legs hang to the floor
    this.hips.position.y = 1.55;
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.1, 16, 1, true), costume);
    skirt.position.y = 0.25;
    this.hips.add(skirt);

    // A short half-cloak catches light at the silhouette and gives walking,
    // dancing and bowing a readable secondary motion.
    const cloakMat = new THREE.MeshStandardMaterial({
      color: data.costume,
      roughness: 0.88,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });
    this.cloak = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.65, 4, 5), cloakMat);
    this.cloak.position.set(0, 0.72, -0.43);
    this.cloak.rotation.x = -0.12;
    this.cloak.castShadow = true;
    this.hips.add(this.cloak);

    // selection ring
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.25, 40),
      new THREE.MeshBasicMaterial({ color: '#ffd86a', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.05;
    this.ring.visible = false;
    this.group.add(this.ring);

    // name label
    if (makeTexture) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(20,12,20,0.65)';
      ctx.fillRect(8, 8, 240, 48);
      ctx.strokeStyle = 'rgba(232,207,138,0.8)';
      ctx.strokeRect(8, 8, 240, 48);
      ctx.fillStyle = '#f4e6c8';
      ctx.font = '28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(data.name, 128, 34);
      const texture = makeTexture(canvas);
      if (texture) {
        this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
        this.label.position.y = 4.6;
        this.label.scale.set(2.6, 0.65, 1);
        this.group.add(this.label);
      }
    }

    this.group.position.set(data.x, 0, data.z);
    this.group.rotation.y = this.yaw;
  }

  buildHat(hat, costume, trim) {
    if (hat === 'crown') {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.42, 8), trim);
      crown.position.y = 0.5;
      this.head.add(crown);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), trim);
        spike.position.set(Math.cos(a) * 0.35, 0.82, Math.sin(a) * 0.35);
        this.head.add(spike);
      }
    } else if (hat === 'hood') {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), costume);
      hood.position.y = 0.12;
      this.head.add(hood);
    } else if (hat === 'brim') {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 12), costume);
      hat.position.y = 0.55;
      this.head.add(hat);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.07, 20), costume);
      brim.position.y = 0.3;
      this.head.add(brim);
    } else {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), costume);
      cap.position.y = 0.28;
      this.head.add(cap);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.32), costume);
      brim.position.set(0, 0.24, 0.42);
      this.head.add(brim);
    }
  }

  update(p, dt, time, selected, worldScale) {
    const dx = p.x - this.lastX;
    const dz = p.z - this.lastZ;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.001) {
      const targetYaw = Math.atan2(dx, dz);
      let dy = targetYaw - this.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.yaw += dy * Math.min(1, dt * 8);
    }
    this.lastX = p.x;
    this.lastZ = p.z;

    const walking = p.action === 'walk' && p.moving;
    const speed = walking ? 9 : p.action === 'dance' ? 6.5 : 2.2;
    this.phase += dt * speed;
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    this.group.position.set(p.x, 0, p.z);
    this.group.rotation.y = this.yaw;
    this.group.scale.setScalar(1 + (1 / Math.max(0.5, worldScale) - 1) * 0.25);
    this.ring.visible = selected;
    this.ring.rotation.z += dt * 0.8;
    if (this.label) {
      this.label.material.rotation = 0;
    }

    // reset pose
    this.armL.rotation.set(0, 0, 0.12);
    this.armR.rotation.set(0, 0, -0.12);
    this.legL.rotation.set(0, 0, 0);
    this.legR.rotation.set(0, 0, 0);
    this.hips.rotation.set(0, 0, 0);
    this.hips.position.y = 1.55;
    this.head.rotation.set(0, 0, 0);
    this.cloak.rotation.x = -0.12;
    this.cloak.rotation.z = 0;

    if (walking) {
      this.legL.rotation.x = s * 0.7;
      this.legR.rotation.x = -s * 0.7;
      this.armL.rotation.x = -s * 0.55;
      this.armR.rotation.x = s * 0.55;
      this.hips.position.y += Math.abs(c) * 0.08;
      this.cloak.rotation.x = -0.12 + Math.abs(s) * 0.18;
      this.cloak.rotation.z = s * 0.055;
    } else if (p.action === 'dance') {
      this.armL.rotation.z = -1.1 - s * 0.65;
      this.armR.rotation.z = 1.1 + c * 0.65;
      this.armL.rotation.x = c * 0.5;
      this.armR.rotation.x = -c * 0.5;
      this.legL.rotation.x = Math.max(0, s) * 0.35;
      this.legR.rotation.x = Math.max(0, -s) * 0.35;
      this.hips.position.y += Math.abs(s) * 0.28;
      this.hips.rotation.y = s * 0.22;
      this.head.rotation.y = -s * 0.25;
      this.cloak.rotation.x = 0.08 + Math.abs(c) * 0.28;
      this.cloak.rotation.z = -s * 0.09;
    } else if (p.action === 'bow') {
      const u = clamp01((time * 0.5) % 1.4);
      const bow = Math.sin(u * Math.PI);
      this.hips.rotation.x = bow * 0.95;
      this.hips.position.y -= bow * 0.35;
      this.armL.rotation.z = -0.25 - bow * 0.4;
      this.armR.rotation.z = 0.25 + bow * 0.4;
    } else if (p.action === 'kneel') {
      this.hips.position.y = 0.85;
      this.legL.rotation.x = -1.2;
      this.legR.rotation.x = 0.55;
      this.legR.rotation.z = 0.25;
      this.hips.rotation.x = 0.18;
      this.armL.rotation.x = -0.5;
      this.armR.rotation.x = -0.5;
    } else if (p.action === 'spin') {
      this.group.rotation.y += time * 0.02 + dt * 3.8;
      this.armL.rotation.z = -1.35;
      this.armR.rotation.z = 1.35;
      this.hips.position.y += Math.abs(s) * 0.12;
    } else if (p.action === 'gesture') {
      this.armR.rotation.z = 1.9 + Math.sin(time * 3.2) * 0.35;
      this.armR.rotation.x = -0.5;
      this.armL.rotation.z = -0.35;
      this.head.rotation.y = Math.sin(time * 0.9) * 0.3;
    } else {
      // idle: breathing, weight shift, small head movements
      this.hips.position.y += Math.sin(time * 1.8 + this.id) * 0.025;
      this.armL.rotation.x = Math.sin(time * 1.1 + this.id) * 0.06;
      this.armR.rotation.x = -Math.sin(time * 1.1 + this.id) * 0.06;
      this.head.rotation.y = Math.sin(time * 0.55 + this.id) * 0.22;
      this.head.rotation.x = Math.sin(time * 0.4 + this.id) * 0.05;
      this.cloak.rotation.x = -0.12 + Math.sin(time * 1.15 + this.id) * 0.035;
    }

    const lift = Math.max(0, this.hips.position.y - 1.55);
    const shadowScale = Math.max(0.76, 1 - lift * 0.18);
    this.contactShadow.scale.set(shadowScale, shadowScale, shadowScale);
    this.contactShadow.material.opacity = Math.max(0.28, 0.55 - lift * 0.16);
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
  }
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}
