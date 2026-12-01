import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AvatarPoseState,
  DEFAULT_AVATAR_CONFIG,
  EMOTE_CATALOG,
  EmoteType,
  PairStageAction,
  RoomSeat,
  RoomThemeType,
} from '../types/ioisplay';
import { applyAvatarPose, buildCompositeAvatar } from './Avatar3D';

type StageCameraPreset = 'orbit' | 'stage_front' | 'closeup' | 'overhead';

const STAGE_CAMERA_PRESETS: {
  id: StageCameraPreset;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}[] = [
  { id: 'orbit', label: 'Orbit', pos: [0, 3.1, 6.2], target: [0, 0.9, -0.4] },
  { id: 'stage_front', label: 'Front', pos: [0, 1.85, 4.4], target: [0, 1.0, 0] },
  { id: 'closeup', label: 'Close-Up', pos: [0, 1.55, 2.75], target: [0, 1.05, 0.2] },
  { id: 'overhead', label: 'Overhead', pos: [0, 6.8, 2.2], target: [0, 0.5, -0.3] },
];

interface RoomStage3DProps {
  theme: RoomThemeType;
  seats: RoomSeat[];
  heightClass?: string;
  poseMap?: Record<string, AvatarPoseState>;
  pairAction?: PairStageAction | null;
  enemyUids?: string[];
  onSelectSeatUid?: (uid: string) => void;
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

function createFloorTexture(theme: RoomThemeType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (theme === 'beach') {
      ctx.fillStyle = '#e6c280';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = 'rgba(210, 165, 95, 0.35)';
      for (let i = 0; i < 16; i++) {
        ctx.fillRect(0, i * 16, 256, 3);
      }
    } else if (theme === 'nightclub') {
      const size = 32;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const even = (x + y) % 2 === 0;
          ctx.fillStyle = even ? '#1e1035' : '#2e1654';
          ctx.fillRect(x * size, y * size, size, size);
          ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
          ctx.strokeRect(x * size, y * size, size, size);
        }
      }
    } else if (theme === 'cabin') {
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#3b2312';
      ctx.lineWidth = 3;
      for (let y = 0; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 200, 120, 0.06)';
      ctx.fillRect(0, 0, 256, 256);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createNameplateSprite(name: string, isMicOn: boolean, isRival = false): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isRival ? 'rgba(69, 10, 26, 0.9)' : 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(8, 10, 240, 44, 14);
    ctx.fill();
    ctx.strokeStyle = isRival ? '#f43f5e' : isMicOn ? '#10b981' : '#64748b';
    ctx.lineWidth = isRival ? 4 : 3;
    ctx.stroke();

    ctx.fillStyle = isRival ? '#fb7185' : isMicOn ? '#10b981' : '#94a3b8';
    ctx.beginPath();
    ctx.arc(28, 32, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const prefix = isRival ? '⚔ ' : '';
    const label = `${prefix}${(name || 'Player').slice(0, 12)}`;
    ctx.fillText(label, 44, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.18, 0.29, 1);
  return sprite;
}

function createEmojiSprite(emoji: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '86px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.55, 0.55, 1);
  return sprite;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (obj as THREE.Mesh | THREE.Sprite).material;
    if (mat) {
      if (Array.isArray(mat)) {
        mat.forEach((m) => {
          const map = (m as THREE.MeshStandardMaterial).map;
          if (map) map.dispose();
          m.dispose();
        });
      } else {
        const map = (mat as THREE.MeshStandardMaterial | THREE.SpriteMaterial).map;
        if (map) map.dispose();
        mat.dispose();
      }
    }
  });
}

function buildThemeEnvironment(theme: RoomThemeType): THREE.Group {
  const envGroup = new THREE.Group();
  envGroup.name = 'themeEnv';

  const floorTex = createFloorTexture(theme);
  const stageRadius = theme === 'beach' ? 4.8 : 5.4;
  const stageMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: theme === 'nightclub' ? 0.25 : 0.78,
    metalness: theme === 'nightclub' ? 0.45 : 0.08,
  });
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(stageRadius, stageRadius + 0.2, 0.24, 48), stageMat);
  stage.position.y = -0.12;
  stage.receiveShadow = true;
  envGroup.add(stage);

  if (theme === 'beach') {
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.18,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85,
    });
    const ocean = new THREE.Mesh(new THREE.CircleGeometry(22, 48), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.22;
    ocean.name = 'beachOcean';
    envGroup.add(ocean);

    const sun = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 24), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
    sun.position.set(0, 3.6, -12);
    envGroup.add(sun);

    [-3.8, 3.8].forEach((px) => {
      const palm = new THREE.Group();
      palm.position.set(px, 0, -2.5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 2.8, 10), trunkMat);
      trunk.position.y = 1.4;
      trunk.rotation.z = px < 0 ? -0.12 : 0.12;
      palm.add(trunk);

      for (let i = 0; i < 5; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.35, 6), leafMat);
        const angle = (i / 5) * Math.PI * 2;
        frond.position.set((px < 0 ? 0.16 : -0.16) + Math.cos(angle) * 0.45, 2.75, Math.sin(angle) * 0.45);
        frond.rotation.z = -Math.cos(angle) * 1.15;
        frond.rotation.x = Math.sin(angle) * 1.15;
        palm.add(frond);
      }
      envGroup.add(palm);
    });
  } else if (theme === 'nightclub') {
    const discoGroup = new THREE.Group();
    discoGroup.name = 'discoOrb';
    discoGroup.position.set(0, 3.5, -0.6);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.45, 1),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1, flatShading: true })
    );
    discoGroup.add(orb);
    envGroup.add(discoGroup);

    const beamColors = [0xa855f7, 0x06b6d4, 0xec4899, 0x3b82f6];
    [-3.6, -1.8, 1.8, 3.6].forEach((x, idx) => {
      const col = beamColors[idx % beamColors.length];
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 3.2, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: col, emissiveIntensity: 0.65, roughness: 0.3 })
      );
      tower.position.set(x, 1.6, -3.4);
      tower.name = `eqTower_${idx}`;
      envGroup.add(tower);
    });
  } else if (theme === 'cabin') {
    const hearth = new THREE.Group();
    hearth.position.set(0, 0, -3.5);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 0.75), stoneMat);
    base.position.y = 0.7;
    hearth.add(base);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.8, 0.55), stoneMat);
    chimney.position.y = 2.2;
    hearth.add(chimney);

    const fireMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 10), fireMat);
    fire.position.set(0, 0.42, 0.25);
    fire.name = 'cabinFire';
    hearth.add(fire);

    const fireLight = new THREE.PointLight(0xfb923c, 2.4, 9);
    fireLight.position.set(0, 0.8, 0.75);
    fireLight.name = 'cabinFireLight';
    hearth.add(fireLight);
    envGroup.add(hearth);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    [-3.6, 3.6].forEach((px) => {
      const pine = new THREE.Group();
      pine.position.set(px, 0, -2.8);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 8), trunkMat);
      t.position.y = 0.45;
      pine.add(t);
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.3, 10), pineMat);
      c1.position.y = 1.4;
      pine.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 10), pineMat);
      c2.position.y = 2.15;
      pine.add(c2);
      envGroup.add(pine);
    });
  } else {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(stageRadius - 0.1, 0.05, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02;
    envGroup.add(rim);

    [-3.4, 3.4].forEach((x, idx) => {
      const col = idx === 0 ? 0xf59e0b : 0x06b6d4;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 3.1, 16),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: col,
          emissiveIntensity: 0.5,
          metalness: 0.6,
          roughness: 0.25,
        })
      );
      pillar.position.set(x, 1.55, -3.1);
      envGroup.add(pillar);
    });
  }

  // 4D Ambient Floating Light Particles
  if (!isSoftwareGl) {
    const orbGroup = new THREE.Group();
    orbGroup.name = 'ambientParticles4D';
    const colors = [0x38bdf8, 0xf59e0b, 0xec4899, 0x10b981];
    for (let i = 0; i < 16; i++) {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 0.72 })
      );
      const a = (i / 16) * Math.PI * 2;
      sphere.position.set(Math.cos(a) * (3.2 + (i % 3) * 0.6), 0.7 + (i % 4) * 0.65, Math.sin(a) * (3.2 + (i % 3) * 0.6));
      orbGroup.add(sphere);
    }
    envGroup.add(orbGroup);
  }

  return envGroup;
}

interface SeatRigEntry {
  seatIndex: number;
  uid: string;
  homePos: THREE.Vector3;
  group: THREE.Group;
  emote: EmoteType | '';
  emoteTs: number;
  particles: THREE.Sprite[];
}

export const RoomStage3D: React.FC<RoomStage3DProps> = ({
  theme,
  seats,
  heightClass = 'h-64 sm:h-72',
  poseMap,
  pairAction,
  enemyUids = [],
  onSelectSeatUid,
}) => {
  const [cameraPreset, setCameraPreset] = useState<StageCameraPreset>('orbit');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const envGroupRef = useRef<THREE.Group | null>(null);
  const avatarsRootRef = useRef<THREE.Group | null>(null);
  const pairFxGroupRef = useRef<THREE.Group | null>(null);
  const seatRigsRef = useRef<SeatRigEntry[]>([]);
  const themeRef = useRef<RoomThemeType>(theme);
  const poseMapRef = useRef<Record<string, AvatarPoseState> | undefined>(poseMap);
  const pairActionRef = useRef<PairStageAction | null | undefined>(pairAction);
  const onSelectRef = useRef(onSelectSeatUid);
  const cameraTargetPresetRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    poseMapRef.current = poseMap;
  }, [poseMap]);

  useEffect(() => {
    pairActionRef.current = pairAction;
  }, [pairAction]);

  useEffect(() => {
    onSelectRef.current = onSelectSeatUid;
  }, [onSelectSeatUid]);

  const handleSelectCameraPreset = (preset: StageCameraPreset) => {
    setCameraPreset(preset);
    const meta = STAGE_CAMERA_PRESETS.find((p) => p.id === preset);
    if (!meta) return;
    cameraTargetPresetRef.current = {
      pos: new THREE.Vector3(...meta.pos),
      target: new THREE.Vector3(...meta.target),
    };
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 280;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    scene.fog = new THREE.FogExp2(0x0b1120, 0.045);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 60);
    camera.position.set(0, 3.1, 6.2);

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

    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.98);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.65);
    dirLight.position.set(3.5, 6.0, 4.5);
    dirLight.castShadow = !isSoftwareGl;
    scene.add(dirLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.target.set(0, 0.9, -0.4);
    const handleControlsStart = () => {
      cameraTargetPresetRef.current = null;
    };
    controls.addEventListener('start', handleControlsStart);

    const avatarsRoot = new THREE.Group();
    avatarsRoot.name = 'avatarsRoot';
    avatarsRootRef.current = avatarsRoot;
    scene.add(avatarsRoot);

    // 2-Player Center Stage FX Group (Shockwave ring + floating hearts/sparks + golden ring)
    const pairFxGroup = new THREE.Group();
    pairFxGroup.name = 'pairFxGroup';
    pairFxGroup.visible = false;
    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.035, 12, 48),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.78 })
    );
    shockwave.name = 'pairShockwave';
    shockwave.rotation.x = Math.PI / 2;
    shockwave.position.set(0, 0.14, 0.25);
    pairFxGroup.add(shockwave);

    const proposeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.95, metalness: 0.9 })
    );
    proposeRing.name = 'proposeRingMesh';
    proposeRing.position.set(0, 0.85, 0.25);
    proposeRing.visible = false;
    pairFxGroup.add(proposeRing);

    const fxSprites = ['💖', '💥', '✨', '💋', '🥊', '💍'].map((emoji) => {
      const s = createEmojiSprite(emoji);
      s.name = `fx_${emoji}`;
      s.position.set(0, 1.6, 0.25);
      pairFxGroup.add(s);
      return s;
    });
    pairFxGroupRef.current = pairFxGroup;
    scene.add(pairFxGroup);

    // Click avatar on stage to select player
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPt = { x: 0, y: 0 };
    const handlePointerDown = (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (!onSelectRef.current) return;
      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      if (dist > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(avatarsRoot.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && obj.parent !== avatarsRoot) {
          obj = obj.parent;
        }
        const clickedUid = obj?.userData?.uid as string | undefined;
        if (clickedUid) onSelectRef.current(clickedUid);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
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
      const nowMs = Date.now();

      // Theme & 4D Particle Ambient Animations
      if (envGroupRef.current) {
        const disco = envGroupRef.current.getObjectByName('discoOrb');
        if (disco) disco.rotation.y = t * 0.9;
        const ocean = envGroupRef.current.getObjectByName('beachOcean');
        if (ocean) ocean.position.y = -0.22 + Math.sin(t * 1.4) * 0.03;
        const fire = envGroupRef.current.getObjectByName('cabinFire');
        if (fire) fire.scale.setScalar(0.92 + Math.sin(t * 11) * 0.12);
        const fireLight = envGroupRef.current.getObjectByName('cabinFireLight') as THREE.PointLight | undefined;
        if (fireLight) fireLight.intensity = 2.1 + Math.sin(t * 9.5) * 0.45;
        const p4d = envGroupRef.current.getObjectByName('ambientParticles4D');
        if (p4d) {
          p4d.rotation.y = t * 0.16;
          p4d.position.y = Math.sin(t * 1.2) * 0.12;
        }
      }

      const activePair = pairActionRef.current;
      const pairElapsed = activePair ? (nowMs - activePair.timestampMs) / 1000 : 99;
      const pairLive = Boolean(activePair) && pairElapsed >= 0 && pairElapsed < 6.5;

      // Pair FX Ring + Sprites
      if (pairFxGroupRef.current) {
        pairFxGroupRef.current.visible = pairLive;
        if (pairLive && activePair) {
          const wave = pairFxGroupRef.current.getObjectByName('pairShockwave') as THREE.Mesh | undefined;
          const ringMesh = pairFxGroupRef.current.getObjectByName('proposeRingMesh') as THREE.Mesh | undefined;
          if (wave) {
            const mat = wave.material as THREE.MeshBasicMaterial;
            if (activePair.type === 'fight') mat.color.setHex(0xf97316);
            else if (activePair.type === 'kiss' || activePair.type === 'hug') mat.color.setHex(0xf43f5e);
            else if (activePair.type === 'propose') mat.color.setHex(0xfbbf24);
            else mat.color.setHex(0x06b6d4);
            const pulse = 0.75 + ((t * (activePair.type === 'fight' ? 2.4 : 1.1)) % 1.0) * 0.9;
            wave.scale.setScalar(pulse);
            mat.opacity = Math.max(0.15, 1.3 - pulse * 0.7);
          }
          if (ringMesh) {
            ringMesh.visible = activePair.type === 'propose';
            ringMesh.rotation.y = t * 2.5;
          }
          fxSprites.forEach((s, idx) => {
            let show = false;
            if (activePair.type === 'kiss') show = s.name === 'fx_💖' || s.name === 'fx_💋';
            else if (activePair.type === 'hug') show = s.name === 'fx_💖' || s.name === 'fx_✨';
            else if (activePair.type === 'fight') show = s.name === 'fx_💥' || s.name === 'fx_🥊';
            else if (activePair.type === 'propose') show = s.name === 'fx_💍' || s.name === 'fx_💖';
            else show = s.name === 'fx_✨' || s.name === 'fx_💖';
            s.visible = show;
            if (show) {
              const phase = (t * 0.95 + idx * 0.25) % 1.2;
              s.position.y = 1.45 + phase * 1.15;
              s.position.x = Math.sin(t * 2.8 + idx) * 0.42;
              (s.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - phase / 1.2);
            }
          });
        }
      }

      // Seated 3D avatar animations + Pose Sliders + Emote + 2-Player Center Stage Choreography
      const currentPoses = poseMapRef.current || {};
      const damp = 1 - Math.exp(-8 * dt);

      for (const entry of seatRigsRef.current) {
        const actor = entry.group.getObjectByName('actorRig');
        const torso = entry.group.getObjectByName('torsoGroup');
        const head = entry.group.getObjectByName('headGroup');
        const leftArm = entry.group.getObjectByName('leftArm');
        const rightArm = entry.group.getObjectByName('rightArm');
        const leftForearm = entry.group.getObjectByName('leftForearm');
        const rightForearm = entry.group.getObjectByName('rightForearm');
        const leftLeg = entry.group.getObjectByName('leftLeg');
        const rightLeg = entry.group.getObjectByName('rightLeg');
        const halo = entry.group.getObjectByName('frameHalo');

        const isActorA = pairLive && activePair?.actorAUid === entry.uid;
        const isActorB = pairLive && activePair?.actorBUid === entry.uid;

        if (isActorA || isActorB) {
          const dist =
            activePair?.type === 'kiss'
              ? 0.34
              : activePair?.type === 'hug'
                ? 0.29
                : activePair?.type === 'fight'
                  ? 0.56
                  : 0.48;
          const targetPos = new THREE.Vector3(isActorA ? -dist : dist, 0, 0.25);
          entry.group.position.lerp(targetPos, damp);
          entry.group.lookAt(isActorA ? dist : -dist, 0, 0.25);

          applyAvatarPose(entry.group, currentPoses[entry.uid], t);

          if (activePair?.type === 'kiss') {
            if (torso) torso.rotation.x = 0.28 + Math.sin(t * 3) * 0.04;
            if (head) head.rotation.set(-0.08, 0, isActorA ? 0.16 : -0.16);
            if (leftArm) leftArm.rotation.set(-0.75, 0, -0.35);
            if (rightArm) rightArm.rotation.set(-0.75, 0, 0.35);
          } else if (activePair?.type === 'hug') {
            if (torso) torso.rotation.x = 0.22;
            if (leftArm) leftArm.rotation.set(-1.1, 0, -0.55);
            if (rightArm) rightArm.rotation.set(-1.1, 0, 0.55);
            if (leftForearm) leftForearm.rotation.set(-0.9, 0, 0);
            if (rightForearm) rightForearm.rotation.set(-0.9, 0, 0);
          } else if (activePair?.type === 'fight') {
            const strikePhase = Math.sin(t * 10 + (isActorA ? 0 : Math.PI));
            if (actor) actor.position.y = 0.08 + Math.abs(Math.sin(t * 8)) * 0.11;
            if (torso) torso.rotation.set(strikePhase > 0 ? 0.26 : -0.22, strikePhase * 0.45, 0);
            if (rightArm) rightArm.rotation.set(-1.35 + strikePhase * 0.85, 0, 0.18);
            if (leftArm) leftArm.rotation.set(-1.2 - strikePhase * 0.75, 0, -0.18);
            if (rightForearm) rightForearm.rotation.set(strikePhase > 0 ? -0.15 : -1.25, 0, 0);
            if (leftForearm) leftForearm.rotation.set(strikePhase < 0 ? -0.15 : -1.25, 0, 0);
            if (leftLeg) leftLeg.rotation.set(-0.25, 0, -0.2);
            if (rightLeg) rightLeg.rotation.set(0.25, 0, 0.2);
          } else if (activePair?.type === 'dance') {
            if (actor) {
              actor.position.y = 0.08 + Math.abs(Math.sin(t * 7)) * 0.12;
              actor.rotation.y = Math.sin(t * 4 + (isActorA ? 0 : Math.PI)) * 0.45;
            }
            if (leftArm) leftArm.rotation.z = -1.6 + Math.sin(t * 8) * 0.4;
            if (rightArm) rightArm.rotation.z = 1.6 - Math.sin(t * 8) * 0.4;
          } else if (activePair?.type === 'highfive') {
            const slap = Math.max(0, Math.sin(t * 6));
            if (rightArm) rightArm.rotation.set(-1.8 * slap - 0.5, 0, 0.35);
            if (actor) actor.position.y = 0.08 + slap * 0.18;
          } else if (activePair?.type === 'propose') {
            if (isActorA) {
              if (actor) actor.position.y = -0.16;
              if (leftLeg) leftLeg.rotation.set(-1.25, 0, 0);
              if (rightLeg) rightLeg.rotation.set(-0.4, 0, 0);
              if (rightArm) rightArm.rotation.set(-1.35, 0, 0.1);
            } else {
              if (torso) torso.rotation.x = -0.1;
              if (leftArm) leftArm.rotation.set(-1.45, 0, -0.45);
              if (rightArm) rightArm.rotation.set(-1.45, 0, 0.45);
            }
          }
        } else {
          // Return smoothly to home seat
          entry.group.position.lerp(entry.homePos, damp);
          entry.group.lookAt(0, 0, 2.2);
          if (actor) actor.rotation.y = 0;

          // Apply user's live 3D/4D pose & emotions first
          applyAvatarPose(entry.group, currentPoses[entry.uid], t + entry.seatIndex * 0.4);

          const elapsedEmote = entry.emoteTs ? (nowMs - entry.emoteTs) / 1000 : 99;
          const emoteActive = Boolean(entry.emote) && elapsedEmote >= 0 && elapsedEmote < 5.0;

          if (emoteActive) {
            if (entry.emote === 'wave' && rightArm) {
              rightArm.rotation.z = 2.45 + Math.sin(t * 10) * 0.35;
              rightArm.rotation.x = 0.2;
              if (head) head.rotation.z = Math.sin(t * 5) * 0.12;
            } else if (entry.emote === 'dance') {
              if (actor) {
                actor.rotation.y = Math.sin(t * 4.5) * 0.5;
                actor.position.y = 0.08 + Math.abs(Math.sin(t * 6)) * 0.09;
              }
              if (leftArm) leftArm.rotation.z = -1.2 + Math.sin(t * 9) * 0.5;
              if (rightArm) rightArm.rotation.z = 1.2 + Math.cos(t * 9) * 0.5;
            } else if (entry.emote === 'jump') {
              if (actor) actor.position.y = 0.08 + Math.abs(Math.sin(t * 5.2)) * 0.32;
              if (leftArm) leftArm.rotation.z = -2.3;
              if (rightArm) rightArm.rotation.z = 2.3;
            } else if (entry.emote === 'laugh') {
              if (actor) actor.position.y = 0.08 + Math.abs(Math.sin(t * 11)) * 0.08;
              if (head) head.rotation.x = -0.22 + Math.sin(t * 12) * 0.12;
            } else {
              if (actor) actor.rotation.y = Math.sin(t * 2.5) * 0.28;
              if (leftArm) leftArm.rotation.z = -1.7 + Math.sin(t * 5) * 0.2;
              if (rightArm) rightArm.rotation.z = 1.7 - Math.sin(t * 5) * 0.2;
              if (halo) halo.rotation.z = t * 2.4;
            }
          }

          entry.particles.forEach((p, idx) => {
            p.visible = emoteActive;
            if (emoteActive) {
              const phase = (elapsedEmote * 0.85 + idx * 0.33) % 1.4;
              p.position.y = 1.78 + phase * 0.95;
              p.position.x = (idx - 1) * 0.28 + Math.sin(t * 3.5 + idx) * 0.09;
              const mat = p.material as THREE.SpriteMaterial;
              mat.opacity = Math.max(0, 1 - phase / 1.4);
            }
          });
        }
      }

      const presetGoal = cameraTargetPresetRef.current;
      if (presetGoal) {
        const camLambda = 6;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, presetGoal.pos.x, camLambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, presetGoal.pos.y, camLambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, presetGoal.pos.z, camLambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, presetGoal.target.x, camLambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, presetGoal.target.y, camLambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, presetGoal.target.z, camLambda, dt);
        if (
          camera.position.distanceTo(presetGoal.pos) < 0.03 &&
          controls.target.distanceTo(presetGoal.target) < 0.03
        ) {
          cameraTargetPresetRef.current = null;
        }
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
      controls.removeEventListener('start', handleControlsStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      cancelAnimationFrame(frameReqId);
      clearTimeout(frameReqId);
      if (envGroupRef.current) disposeGroup(envGroupRef.current);
      if (avatarsRootRef.current) disposeGroup(avatarsRootRef.current);
      if (pairFxGroupRef.current) disposeGroup(pairFxGroupRef.current);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    themeRef.current = theme;

    const bgColors: Record<RoomThemeType, number> = {
      lounge: 0x0b1120,
      beach: 0x0f2942,
      nightclub: 0x120826,
      cabin: 0x1a120b,
    };
    const col = new THREE.Color(bgColors[theme] || 0x0b1120);
    scene.background = col;
    scene.fog = new THREE.FogExp2(col.getHex(), theme === 'beach' ? 0.032 : 0.048);

    if (envGroupRef.current) {
      scene.remove(envGroupRef.current);
      disposeGroup(envGroupRef.current);
    }
    const nextEnv = buildThemeEnvironment(theme);
    envGroupRef.current = nextEnv;
    scene.add(nextEnv);
  }, [theme]);

  useEffect(() => {
    const root = avatarsRootRef.current;
    if (!root) return;
    disposeGroup(root);
    root.clear();
    seatRigsRef.current = [];

    const occupied = seats.filter((s) => Boolean(s.occupantUid));
    occupied.forEach((seat, idx) => {
      const total = Math.max(1, occupied.length);
      const spread = Math.min(Math.PI * 0.85, total * 0.38);
      const angle = total === 1 ? 0 : -spread / 2 + (idx / (total - 1)) * spread;
      const radius = 2.65;
      const homePos = new THREE.Vector3(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius + 0.65);

      const wrapper = new THREE.Group();
      wrapper.userData = { uid: seat.occupantUid };
      wrapper.position.copy(homePos);
      wrapper.lookAt(0, 0, 2.2);

      const avatarRig = buildCompositeAvatar(
        seat.occupantAvatar || DEFAULT_AVATAR_CONFIG,
        seat.occupantFrame || 'frame_bronze'
      );
      avatarRig.scale.setScalar(0.86);
      wrapper.add(avatarRig);

      const isRival = enemyUids.includes(seat.occupantUid);
      const label = createNameplateSprite(seat.occupantName, seat.isMicOn, isRival);
      label.position.set(0, 1.62, 0);
      wrapper.add(label);

      const emoteMeta = EMOTE_CATALOG.find((e) => e.id === seat.activeEmote);
      const particles: THREE.Sprite[] = [];
      if (emoteMeta) {
        for (let pIdx = 0; pIdx < 3; pIdx++) {
          const sprite = createEmojiSprite(emoteMeta.emoji);
          sprite.visible = false;
          sprite.position.set((pIdx - 1) * 0.25, 1.85, 0.1);
          wrapper.add(sprite);
          particles.push(sprite);
        }
      }

      root.add(wrapper);
      seatRigsRef.current.push({
        seatIndex: seat.seatIndex,
        uid: seat.occupantUid,
        homePos,
        group: wrapper,
        emote: (seat.activeEmote as EmoteType | '') || '',
        emoteTs: seat.emoteTs || 0,
        particles,
      });
    });
  }, [seats, enemyUids]);

  return (
    <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950`}>
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-white/15 text-[11px] font-medium text-slate-200 pointer-events-none">
        3D/4D High-DPI Stage · Click Avatar or Drag to Orbit
      </div>
      <div className="absolute top-2.5 right-2.5 flex flex-wrap items-center gap-1">
        {STAGE_CAMERA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleSelectCameraPreset(preset.id)}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
              cameraPreset === preset.id
                ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                : 'bg-slate-950/85 text-slate-200 border-white/15 hover:border-cyan-400'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
