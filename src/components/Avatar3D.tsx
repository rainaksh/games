import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AvatarConfig, AvatarPoseState, DEFAULT_AVATAR_POSE } from '../types/ioisplay';
import { RotateCcw, Sparkles } from 'lucide-react';

interface Avatar3DProps {
  config: AvatarConfig;
  frameId?: string;
  pose?: AvatarPoseState;
  heightClass?: string;
  interactive?: boolean;
  caption?: string;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const AURA_COLORS: Record<AvatarConfig['aura'], number> = {
  none: 0x334155,
  gold: 0xf59e0b,
  cyan: 0x06b6d4,
  emerald: 0x10b981,
  crimson: 0xf43f5e,
};

const FRAME_ACCENT_COLORS: Record<string, number> = {
  frame_bronze: 0xb45309,
  frame_cobalt: 0x2563eb,
  frame_gold: 0xeab308,
  frame_emerald: 0x10b981,
  frame_celestial: 0xa855f7,
  frame_phoenix: 0xf97316,
  frame_unicorn: 0xec4899,
  frame_foxie: 0xf97316,
  frame_bubble_tea: 0x14b8a6,
  frame_rose_scepter: 0xe11d48,
  frame_royal_crest: 0xf59e0b,
};

function createProceduralFabricTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 0; y < 128; y += 4) {
      ctx.fillRect(0, y, 128, 1);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let x = 0; x < 128; x += 4) {
      ctx.fillRect(x, 0, 1, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

export function buildCompositeAvatar(config: AvatarConfig, frameId: string): THREE.Group {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.skinTone),
    roughness: 0.45,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.5,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.hairColor),
    roughness: 0.6,
    metalness: 0.08,
  });

  const fabricTex = createProceduralFabricTexture(config.outfitColor);
  const outfitMat = new THREE.MeshStandardMaterial({
    map: fabricTex,
    roughness: 0.7,
    metalness: 0.06,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.25,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.05,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    metalness: 0.15,
  });

  const irisMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(config.eyeColor),
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.2,
    metalness: 0.1,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: FRAME_ACCENT_COLORS[frameId] || 0xeab308,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.65,
  });

  // 1. Grounded 4D Party Pedestal (y = 0 at bottom)
  const pedestalGroup = new THREE.Group();
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.08, 48), darkMat);
  baseDisc.position.y = 0.04;
  baseDisc.receiveShadow = true;
  pedestalGroup.add(baseDisc);

  const auraColor = AURA_COLORS[config.aura];
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.022, 16, 64),
    new THREE.MeshStandardMaterial({
      color: auraColor,
      emissive: auraColor,
      emissiveIntensity: config.aura === 'none' ? 0.2 : 1.05,
      roughness: 0.18,
      metalness: 0.85,
    })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.085;
  pedestalGroup.add(rimRing);

  // 4D Orbital Energy Ring + Floating Aura Orbs
  const auraOrbRing = new THREE.Group();
  auraOrbRing.name = 'auraOrbRing';
  auraOrbRing.position.y = 0.16;
  const orbMat = new THREE.MeshStandardMaterial({
    color: auraColor,
    emissive: auraColor,
    emissiveIntensity: 1.3,
    roughness: 0.1,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), orbMat);
    orb.position.set(Math.cos(angle) * 0.72, 0, Math.sin(angle) * 0.72);
    auraOrbRing.add(orb);
  }
  pedestalGroup.add(auraOrbRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.082;
  pedestalGroup.add(shadowDisc);
  root.add(pedestalGroup);

  // 2. Articulated Character Rig Pivot standing on pedestal top (y = 0.08)
  const actor = new THREE.Group();
  actor.name = 'actorRig';
  actor.position.y = 0.08;

  // Articulated Hip-Pivoted Legs & Shoes
  [-1, 1].forEach((side) => {
    const legGroup = new THREE.Group();
    legGroup.name = side === -1 ? 'leftLeg' : 'rightLeg';
    legGroup.position.set(side * 0.12, 0.58, 0);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.5, 16), pantsMat);
    leg.position.set(0, -0.24, 0);
    leg.castShadow = true;
    legGroup.add(leg);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.1, 8, 14), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.515, 0.03);
    shoe.castShadow = true;
    legGroup.add(shoe);

    actor.add(legGroup);
  });

  // Articulated Torso Group (pivots at waist y = 0.58 so upper body bends naturally!)
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'torsoGroup';
  torsoGroup.position.y = 0.58;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.56, 24), outfitMat);
  torso.position.y = 0.28;
  torso.scale.set(1.08, 1, 0.72);
  torso.castShadow = true;
  torsoGroup.add(torso);

  // Jacket Collar / Varsity Stripe Accent
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 12, 24), trimMat);
  collar.rotation.x = Math.PI / 2 + 0.15;
  collar.position.set(0, 0.55, 0.01);
  torsoGroup.add(collar);

  if (config.outfitStyle === 'varsity' || config.outfitStyle === 'blazer') {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.28), trimMat);
    stripe.position.set(0, 0.28, 0.01);
    torsoGroup.add(stripe);
  }
  if (config.outfitStyle === 'hoodie') {
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 12, 24, Math.PI * 1.2), outfitMat);
    hood.position.set(0, 0.54, -0.04);
    hood.rotation.x = Math.PI * 0.42;
    hood.rotation.z = -Math.PI * 0.1;
    torsoGroup.add(hood);
  }

  // Two-Joint Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  [-1, 1].forEach((side) => {
    const armGroup = new THREE.Group();
    armGroup.name = side === -1 ? 'leftArm' : 'rightArm';
    armGroup.position.set(side * 0.27, 0.50, 0);

    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.17, 8, 16), outfitMat);
    upperSleeve.position.y = -0.11;
    upperSleeve.rotation.z = side * 0.1;
    upperSleeve.castShadow = true;
    armGroup.add(upperSleeve);

    const forearmGroup = new THREE.Group();
    forearmGroup.name = side === -1 ? 'leftForearm' : 'rightForearm';
    forearmGroup.position.set(side * 0.02, -0.22, 0);

    const lowerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.15, 8, 16), outfitMat);
    lowerSleeve.position.y = -0.10;
    lowerSleeve.castShadow = true;
    forearmGroup.add(lowerSleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), skinMat);
    hand.position.set(0, -0.22, 0.015);
    hand.castShadow = true;
    forearmGroup.add(hand);

    armGroup.add(forearmGroup);
    torsoGroup.add(armGroup);
  });

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 16), skinMat);
  neck.position.y = 0.60;
  torsoGroup.add(neck);

  // Head Group (Sculpted Cranium + Expressive Eyes/Brows/Cheeks/Mouths + Hair + Accessories)
  const headGroup = new THREE.Group();
  headGroup.name = 'headGroup';
  headGroup.position.y = 0.83;

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 28), skinMat);
  cranium.scale.set(0.92, 1.06, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears
  [-0.2, 0.2].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 14), skinMat);
    ear.scale.set(0.55, 1.1, 0.7);
    ear.position.set(x, -0.01, -0.01);
    headGroup.add(ear);
  });

  // Nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.065, 12), skinMat);
  nose.position.set(0, -0.015, 0.21);
  nose.rotation.x = Math.PI * 0.42;
  headGroup.add(nose);

  // Expressive Eyes, Brows & Cheek Blush
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.48 });
  [-1, 1].forEach((side) => {
    const x = side * 0.075;
    const eyeGroup = new THREE.Group();
    eyeGroup.name = side === -1 ? 'eyeLeft' : 'eyeRight';
    eyeGroup.position.set(x, 0.03, 0.185);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 16), scleraMat);
    sclera.scale.set(1.15, 0.9, 0.65);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 14), irisMat);
    iris.scale.set(1, 1, 0.5);
    iris.position.set(0, 0, 0.017);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 10), darkMat);
    pupil.position.set(0, 0, 0.024);
    eyeGroup.add(pupil);

    headGroup.add(eyeGroup);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.013, 0.015), hairMat);
    brow.name = side === -1 ? 'browLeft' : 'browRight';
    brow.position.set(x, 0.078, 0.19);
    brow.rotation.z = side === -1 ? 0.08 : -0.08;
    headGroup.add(brow);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), blushMat);
    blush.name = side === -1 ? 'blushLeft' : 'blushRight';
    blush.scale.set(1.3, 0.65, 0.35);
    blush.position.set(side * 0.115, -0.035, 0.175);
    blush.visible = false;
    headGroup.add(blush);
  });

  // Dynamic Emotion Mouth Variants
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 });
  const mouthHappy = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.009, 8, 20, Math.PI * 0.75),
    new THREE.MeshStandardMaterial({ color: 0xa14242, roughness: 0.45 })
  );
  mouthHappy.name = 'mouthHappy';
  mouthHappy.position.set(0, -0.075, 0.185);
  mouthHappy.rotation.x = Math.PI * 0.1;
  mouthHappy.rotation.z = Math.PI * 1.12;
  headGroup.add(mouthHappy);

  const mouthShock = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.008, 10, 20), lipMat);
  mouthShock.name = 'mouthShock';
  mouthShock.position.set(0, -0.08, 0.19);
  mouthShock.visible = false;
  headGroup.add(mouthShock);

  const mouthAngry = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.015), darkMat);
  mouthAngry.name = 'mouthAngry';
  mouthAngry.position.set(0, -0.08, 0.192);
  mouthAngry.visible = false;
  headGroup.add(mouthAngry);

  // Hair Styles
  if (config.hairStyle === 'fade') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    cap.scale.set(0.95, 1.05, 0.98);
    cap.position.y = 0.015;
    headGroup.add(cap);
    const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.14), hairMat);
    quiff.position.set(0, 0.21, 0.08);
    quiff.rotation.x = -0.25;
    headGroup.add(quiff);
  } else if (config.hairStyle === 'spiky') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    headGroup.add(cap);
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 10), hairMat);
      spike.position.set(i * 0.055, 0.23, 0.04 - Math.abs(i) * 0.02);
      spike.rotation.z = -i * 0.22;
      spike.rotation.x = 0.15;
      headGroup.add(spike);
    }
  } else if (config.hairStyle === 'bob') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.238, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.68), hairMat);
    dome.position.y = 0.01;
    headGroup.add(dome);
    [-0.18, 0.18].forEach((x) => {
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 8, 12), hairMat);
      sideLock.position.set(x, -0.06, 0.02);
      headGroup.add(sideLock);
    });
  } else if (config.hairStyle === 'bun') {
    const baseHair = new THREE.Mesh(new THREE.SphereGeometry(0.228, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    headGroup.add(baseHair);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 18), hairMat);
    bun.position.set(0, 0.23, -0.1);
    headGroup.add(bun);
  } else {
    const topHair = new THREE.Mesh(new THREE.SphereGeometry(0.236, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    headGroup.add(topHair);
    const backCascade = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.42, 20, 1, false, Math.PI * 0.4, Math.PI * 1.2), hairMat);
    backCascade.position.set(0, -0.12, -0.04);
    headGroup.add(backCascade);
  }

  // Accessories
  if (config.accessory === 'glasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.85 });
    [-0.075, 0.075].forEach((x) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 8, 24), frameMat);
      rim.position.set(x, 0.03, 0.215);
      headGroup.add(rim);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.007, 0.007), frameMat);
    bridge.position.set(0, 0.036, 0.216);
    headGroup.add(bridge);
  } else if (config.accessory === 'headphones') {
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.75 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 });
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 10, 32, Math.PI), bandMat);
    headband.position.y = 0.03;
    headGroup.add(headband);
    [-0.235, 0.235].forEach((x) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 20), padMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(x, 0.01, -0.01);
      headGroup.add(cup);
    });
  } else if (config.accessory === 'crown') {
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.06, 16), goldMat);
    crownBase.position.set(0, 0.25, 0);
    headGroup.add(crownBase);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.065, 8), goldMat);
      point.position.set(Math.cos(angle) * 0.1, 0.295, Math.sin(angle) * 0.1);
      headGroup.add(point);
    }
  } else if (config.accessory === 'visor') {
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.215, 0.068, 28, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      visorMat
    );
    visor.position.set(0, 0.032, 0.02);
    headGroup.add(visor);
  }

  torsoGroup.add(headGroup);
  actor.add(torsoGroup);

  // Floating Profile Frame Halo behind avatar matching activeFrame
  const frameHalo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.016, 12, 48), goldMat);
  frameHalo.position.set(0, 1.38, -0.22);
  frameHalo.name = 'frameHalo';
  actor.add(frameHalo);

  root.add(actor);
  return root;
}

/**
 * Applies full-body articulated joint angles, facial expressions, and 3D emote choreography
 */
export function applyAvatarPose(
  root: THREE.Object3D,
  pose: AvatarPoseState | undefined,
  t: number
): void {
  const p = pose || DEFAULT_AVATAR_POSE;
  const actor = root.getObjectByName('actorRig');
  const torso = root.getObjectByName('torsoGroup');
  const head = root.getObjectByName('headGroup');
  const leftArm = root.getObjectByName('leftArm');
  const rightArm = root.getObjectByName('rightArm');
  const leftForearm = root.getObjectByName('leftForearm');
  const rightForearm = root.getObjectByName('rightForearm');
  const leftLeg = root.getObjectByName('leftLeg');
  const rightLeg = root.getObjectByName('rightLeg');
  const halo = root.getObjectByName('frameHalo');
  const auraRing = root.getObjectByName('auraOrbRing');

  // Facial emotion meshes
  const eyeLeft = root.getObjectByName('eyeLeft');
  const eyeRight = root.getObjectByName('eyeRight');
  const browLeft = root.getObjectByName('browLeft');
  const browRight = root.getObjectByName('browRight');
  const blushLeft = root.getObjectByName('blushLeft');
  const blushRight = root.getObjectByName('blushRight');
  const mouthHappy = root.getObjectByName('mouthHappy');
  const mouthShock = root.getObjectByName('mouthShock');
  const mouthAngry = root.getObjectByName('mouthAngry');

  if (auraRing) {
    auraRing.rotation.y = t * 1.15;
    auraRing.position.y = 0.16 + Math.sin(t * 2.6) * 0.04;
  }
  if (halo) {
    halo.rotation.z = t * (p.emote === 'power' ? 2.4 : 0.42);
  }

  // Apply Emotion
  if (blushLeft) blushLeft.visible = p.emotion === 'love' || p.emotion === 'shy';
  if (blushRight) blushRight.visible = p.emotion === 'love' || p.emotion === 'shy';
  if (mouthHappy) mouthHappy.visible = p.emotion === 'happy' || p.emotion === 'love' || p.emotion === 'cool' || p.emotion === 'shy' || p.emotion === 'wink';
  if (mouthShock) mouthShock.visible = p.emotion === 'shocked';
  if (mouthAngry) mouthAngry.visible = p.emotion === 'angry';

  if (eyeLeft) {
    eyeLeft.scale.set(1, p.emotion === 'happy' || p.emotion === 'love' ? 0.85 : p.emotion === 'shocked' ? 1.25 : 1, 1);
  }
  if (eyeRight) {
    eyeRight.scale.set(
      1,
      p.emotion === 'wink' ? 0.18 : p.emotion === 'shocked' ? 1.25 : p.emotion === 'happy' ? 0.85 : 1,
      1
    );
  }
  if (browLeft && browRight) {
    if (p.emotion === 'angry') {
      browLeft.rotation.z = -0.35;
      browRight.rotation.z = 0.35;
    } else if (p.emotion === 'shocked') {
      browLeft.position.y = 0.095;
      browRight.position.y = 0.095;
      browLeft.rotation.z = 0.18;
      browRight.rotation.z = -0.18;
    } else {
      browLeft.position.y = 0.078;
      browRight.position.y = 0.078;
      browLeft.rotation.z = 0.08;
      browRight.rotation.z = -0.08;
    }
  }

  // Base Articulated Sliders + Emote Overlay
  let baseY = 0.08 + Math.sin(t * 2.1) * 0.012;
  let torsoRotX = p.torsoLean * 0.45;
  let torsoRotY = 0;
  let lArmZ = -p.leftArmRaise * 1.45;
  let rArmZ = p.rightArmRaise * 1.45;
  let lArmX = Math.sin(t * 1.8) * 0.05;
  let rArmX = -Math.sin(t * 1.8) * 0.05;
  let lForearmX = -p.leftForearmBend * 1.3;
  let rForearmX = -p.rightForearmBend * 1.3;
  let lLegZ = -p.legSpread * 0.32;
  let rLegZ = p.legSpread * 0.32;
  let lLegX = 0;
  let rLegX = 0;

  if (p.emote === 'wave') {
    rArmZ = 2.45 + Math.sin(t * 10) * 0.32;
    rForearmX = -0.45;
  } else if (p.emote === 'dance') {
    baseY = 0.08 + Math.abs(Math.sin(t * 6)) * 0.09;
    torsoRotY = Math.sin(t * 4.5) * 0.38;
    lArmZ = -1.2 + Math.sin(t * 8) * 0.48;
    rArmZ = 1.2 + Math.cos(t * 8) * 0.48;
    lLegX = Math.sin(t * 6) * 0.25;
    rLegX = -Math.sin(t * 6) * 0.25;
  } else if (p.emote === 'jump') {
    baseY = 0.08 + Math.abs(Math.sin(t * 5.2)) * 0.34;
    lArmZ = -2.2;
    rArmZ = 2.2;
  } else if (p.emote === 'sit') {
    baseY = -0.18;
    lLegX = -1.32;
    rLegX = -1.32;
    torsoRotX += 0.1;
  } else if (p.emote === 'victory') {
    lArmZ = -2.45 + Math.sin(t * 4) * 0.15;
    rArmZ = 2.45 - Math.sin(t * 4) * 0.15;
    baseY = 0.08 + Math.abs(Math.sin(t * 3)) * 0.06;
  } else if (p.emote === 'power') {
    baseY = 0.14 + Math.sin(t * 7) * 0.04;
    torsoRotX -= 0.15;
    lArmX = -0.8;
    rArmX = -0.8;
    lForearmX = -1.1;
    rForearmX = -1.1;
    lLegZ = -0.25;
    rLegZ = 0.25;
  }

  if (actor) actor.position.y = baseY;
  if (torso) {
    torso.rotation.x = torsoRotX;
    torso.rotation.y = torsoRotY;
  }
  if (head) {
    head.rotation.y = p.headYaw * 0.72 + Math.sin(t * 0.9) * 0.06;
    head.rotation.x = p.headPitch * 0.48;
    head.rotation.z = p.emotion === 'shy' ? 0.14 : 0;
  }
  if (leftArm) leftArm.rotation.set(lArmX, 0, lArmZ);
  if (rightArm) rightArm.rotation.set(rArmX, 0, rArmZ);
  if (leftForearm) leftForearm.rotation.set(lForearmX, 0, 0);
  if (rightForearm) rightForearm.rotation.set(rForearmX, 0, 0);
  if (leftLeg) leftLeg.rotation.set(lLegX, 0, lLegZ);
  if (rightLeg) rightLeg.rotation.set(rLegX, 0, rLegZ);
}

export const Avatar3D: React.FC<Avatar3DProps> = ({
  config,
  frameId = 'frame_bronze',
  pose,
  heightClass = 'h-72',
  interactive = true,
  caption,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const avatarGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const poseRef = useRef<AvatarPoseState | undefined>(pose);
  const cameraTargetRef = useRef({ pos: new THREE.Vector3(0, 1.3, 2.35), look: new THREE.Vector3(0, 0.95, 0) });
  const [viewMode, setViewMode] = useState<'full' | 'portrait'>('full');

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 280;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.08);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 40);
    camera.position.copy(cameraTargetRef.current.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    keyLight.position.set(2.8, 4.2, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -1;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-2.5, 2.5, -2.5);
    scene.add(rimLight);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = interactive;
    controls.enableRotate = interactive;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.25;
    controls.maxDistance = 3.8;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.copy(cameraTargetRef.current.look);

    let userInteracting = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
    });

    const avatarGroup = buildCompositeAvatar(config, frameId);
    avatarGroupRef.current = avatarGroup;
    scene.add(avatarGroup);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 280;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let frameReqId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameReqId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameReqId = window.setTimeout(cb, 80);
        }
      };
      frameReqId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      if (avatarGroupRef.current) {
        applyAvatarPose(avatarGroupRef.current, poseRef.current, t);
      }

      if (!userInteracting) {
        const damp = 1 - Math.exp(-5 * dt);
        camera.position.lerp(cameraTargetRef.current.pos, damp);
        controls.target.lerp(cameraTargetRef.current.look, damp);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameReqId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameReqId);
      clearTimeout(frameReqId);
      controls.dispose();
      renderer.dispose();
    };
  }, [interactive]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (avatarGroupRef.current) {
      scene.remove(avatarGroupRef.current);
      avatarGroupRef.current.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
    const nextGroup = buildCompositeAvatar(config, frameId);
    avatarGroupRef.current = nextGroup;
    scene.add(nextGroup);
  }, [config, frameId]);

  const toggleView = () => {
    const next = viewMode === 'full' ? 'portrait' : 'full';
    setViewMode(next);
    if (next === 'portrait') {
      cameraTargetRef.current.pos.set(0, 1.52, 1.38);
      cameraTargetRef.current.look.set(0, 1.42, 0);
    } else {
      cameraTargetRef.current.pos.set(0, 1.3, 2.35);
      cameraTargetRef.current.look.set(0, 0.95, 0);
    }
  };

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900`}>
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        {caption ? (
          <span className="px-3 py-1.5 rounded-xl bg-slate-950/85 text-xs font-medium text-slate-200 border border-white/10 pointer-events-auto">
            {caption}
          </span>
        ) : <span />}
        {interactive && (
          <button
            type="button"
            onClick={toggleView}
            className="rgs-btn-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 text-xs font-medium text-amber-400 border border-white/10 hover:bg-slate-900 pointer-events-auto transition-colors"
          >
            {viewMode === 'full' ? <Sparkles className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
            {viewMode === 'full' ? 'Face Focus' : 'Full Stage'}
          </button>
        )}
      </div>
    </div>
  );
};
