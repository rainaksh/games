import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, Sparkles, Target, Trophy } from 'lucide-react';
import { recordSpatial3DThrow, startSpatial3DMatch } from '../../firebase/matchService';
import { LiveGameMatch, PlayerProfile } from '../../types/ioisplay';
import { LiveMatchShell } from './LiveMatchShell';
import { audioFx } from '../../utils/audioFx';

interface Spatial3DArenaProps {
  player: PlayerProfile;
  roomId?: string;
  initialMatchId?: string;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onExit: () => void;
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

const Spatial3DLiveBoard: React.FC<{
  player: PlayerProfile;
  match: LiveGameMatch;
  onFinishRound: (coins: number, exp: number, activeness: number, won: boolean) => void;
  onRematch: () => void;
  onExit: () => void;
}> = ({ player, match, onFinishRound, onRematch, onExit }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tossActiveRef = useRef(false);
  const ringPosRef = useRef(new THREE.Vector3(0, 0.9, 2.2));
  const ringVelRef = useRef(new THREE.Vector3(0, 0, 0));
  const rewardedRef = useRef(false);
  const [localStatus, setLocalStatus] = useState('Click Toss Energy Ring when the reticle aligns with the golden post!');

  const meState = match.playersMap[player.uid];
  const throwsLeft = Math.max(0, 5 - (meState?.throwsUsed || 0));
  const throwsLeftRef = useRef(throwsLeft);
  throwsLeftRef.current = throwsLeft;

  const ranked = Object.values(match.playersMap).sort((a, b) => b.score - a.score);

  useEffect(() => {
    if (match.status === 'finished' && !rewardedRef.current) {
      rewardedRef.current = true;
      const won = match.winnerUid === player.uid;
      if (won) audioFx.victory();
      onFinishRound(won ? 200 : 80, won ? 120 : 50, 35, won);
    }
  }, [match.status, match.winnerUid, player.uid, onFinishRound]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = container.clientWidth || 600;
    const h = container.clientHeight || 320;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.06);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 40);
    camera.position.set(0, 2.2, 4.2);
    camera.lookAt(0, 0.6, -1.2);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x0f172a, 0.9);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4d6, 1.8);
    key.position.set(3, 5, 4);
    key.castShadow = !isSoftwareGl;
    scene.add(key);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.5, 0.1, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7, metalness: 0.2 })
    );
    floor.position.y = -0.05;
    scene.add(floor);

    const targetGroup = new THREE.Group();
    targetGroup.position.set(0, 0, -1.4);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.55, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 })
    );
    base.position.y = 0.07;
    targetGroup.add(base);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 1.15, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.18, metalness: 0.92, clearcoat: 0.6 })
    );
    pole.position.y = 0.7;
    targetGroup.add(pole);
    const topper = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.15 })
    );
    topper.position.y = 1.38;
    targetGroup.add(topper);
    scene.add(targetGroup);

    const ringMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 16, 40),
      new THREE.MeshPhysicalMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5, roughness: 0.2, metalness: 0.6 })
    );
    ringMesh.rotation.x = Math.PI / 2;
    scene.add(ringMesh);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 600;
      const nh = container.clientHeight || 320;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      targetGroup.position.x = Math.sin(t * 1.45) * 1.15;
      topper.rotation.y = t * 1.8;

      if (tossActiveRef.current) {
        ringVelRef.current.y -= 9.5 * dt;
        ringPosRef.current.addScaledVector(ringVelRef.current, dt);

        if (ringPosRef.current.y <= 0.18 || ringPosRef.current.z <= -2.2) {
          tossActiveRef.current = false;
          const dist = Math.hypot(
            ringPosRef.current.x - targetGroup.position.x,
            ringPosRef.current.z - targetGroup.position.z
          );
          const hit = dist < 0.48;
          if (hit) {
            audioFx.victory();
            setLocalStatus('Bullseye Ring! +100 pts synced live!');
          } else {
            audioFx.tap();
            setLocalStatus('Missed the post — keep aiming!');
          }
          ringPosRef.current.set(0, 0.9, 2.2);
          recordSpatial3DThrow(player, match.matchId, hit).catch(() => {});
        }
      } else {
        ringPosRef.current.x = Math.sin(t * 2.1) * 0.35;
        ringPosRef.current.y = 0.9 + Math.sin(t * 3) * 0.05;
        ringPosRef.current.z = 2.2;
      }

      ringMesh.position.copy(ringPosRef.current);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.dispose();
    };
  }, [match.matchId, player]);

  const handleToss = () => {
    if (tossActiveRef.current || throwsLeft <= 0 || match.status !== 'playing') return;
    audioFx.dice();
    tossActiveRef.current = true;
    ringVelRef.current.set(-ringPosRef.current.x * 0.5, 4.1, -5.2);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-semibold text-base inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Live 3D Ring Toss · {match.matchId}
          </span>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Your Score: {meState?.score || 0} · Throws Left: {throwsLeft}/5
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          Exit 3D Rainaksh
        </button>
      </div>

      {/* Live Multi-Player Scoreboard */}
      <div className="flex flex-wrap gap-2">
        {ranked.map((p) => (
          <div
            key={p.uid}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
          >
            <strong>{p.name}</strong>: {p.score} pts ({p.throwsUsed}/5)
          </div>
        ))}
      </div>

      {match.status === 'finished' ? (
        <div className="py-8 text-center space-y-3">
          <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
          <h4 className="text-xl font-bold">{match.winnerName} Wins the 3D Rainaksh!</h4>
          <p className="text-sm text-slate-500">{match.statusText}</p>
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            New Live Rainaksh
          </button>
        </div>
      ) : (
        <>
          <div ref={mountRef} className="w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-slate-800" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">{localStatus}</p>
            <button
              type="button"
              disabled={throwsLeft <= 0}
              onClick={handleToss}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-45"
            >
              <Target className="w-4 h-4" />
              {throwsLeft > 0 ? 'Toss Energy Ring' : 'Waiting for other live players...'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export const Spatial3DArena: React.FC<Spatial3DArenaProps> = ({
  player,
  roomId = '',
  initialMatchId = '',
  onFinishRound,
  onExit,
}) => {
  return (
    <LiveMatchShell
      player={player}
      gameType="SPATIAL_3D"
      title="Live 3D Ring Toss"
      subtitle="Compete head-to-head with live players — toss 5 rings onto the oscillating golden post!"
      minPlayers={2}
      maxPlayers={8}
      roomId={roomId}
      initialMatchId={initialMatchId}
      onStartMatch={(m) => startSpatial3DMatch(m.matchId)}
      onExit={onExit}
    >
      {(match, resetToLobby) => (
        <Spatial3DLiveBoard
          player={player}
          match={match}
          onFinishRound={onFinishRound}
          onRematch={resetToLobby}
          onExit={onExit}
        />
      )}
    </LiveMatchShell>
  );
};
