import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import GameStage, { Burst } from './GameStage.jsx';
import { graphicsTier } from './capability.js';
import Shell3D, { useFinale, useXpPops } from './Shell3D.jsx';
import PopulationPanel from '../missions/population/PopulationPanel.jsx';
import { howToPlay, usePopulationGame, usePopulationKeys } from '../missions/population/usePopulationGame.js';
import { PASSING_SCORE } from '../../constants/rules.js';

/**
 * "Spray or Wait" and any other population-simulator mission, in 3D: a
 * low-poly paddy beside a nipa hut. The crop yellows and droops as damage
 * builds up, pests crawl over it in numbers that follow the density, natural
 * enemies (spiders) hunt among them, a spray drifts across the field, and the
 * sky turns grey during a rainy week.
 *
 * The season itself is the shared engine (usePopulationGame); the panel beside
 * the scene holds the numbers, the live chart and the controls (keyboard and
 * screen-reader friendly). Answers: { actions: [{ day, type }] }.
 */
const FIELD = { x: [-10, 10], z: [-9.5, 1.5] };
const MAX_BUGS = { high: 110, medium: 70, low: 40 };
const BUGS_PER_UNIT = 3.2;

/** Fixed pseudo-random spots over the field (no Math.random: the layout never jumps). */
function spots(count, salt) {
  return Array.from({ length: count }, (_, i) => {
    const a = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
    const b = Math.sin((i + 1) * 39.3468 + salt * 11.135) * 24634.6345;
    const fx = a - Math.floor(a);
    const fz = b - Math.floor(b);
    return { x: FIELD.x[0] + fx * (FIELD.x[1] - FIELD.x[0]), z: FIELD.z[0] + fz * (FIELD.z[1] - FIELD.z[0]), phase: i * 0.77 };
  });
}

/** Instanced crawlers: `count` of `max` are shown and wobble about. */
function Crawlers({ count, max, color, size, height, calm, salt, speed = 1 }) {
  const mesh = useRef();
  const layout = useMemo(() => spots(max, salt), [max, salt]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const invalidate = useThree((s) => s.invalidate);
  const place = (t) => {
    if (!mesh.current) return;
    for (let i = 0; i < max; i += 1) {
      const b = layout[i];
      const wobble = calm ? 0 : Math.sin(t * 2.2 * speed + b.phase) * 0.18;
      const hop = calm ? 0 : Math.abs(Math.sin(t * 3.1 * speed + b.phase * 1.7)) * 0.12;
      dummy.position.set(b.x + wobble, height + hop, b.z + (calm ? 0 : Math.cos(t * 1.7 * speed + b.phase) * 0.15));
      dummy.rotation.set(0, b.phase + t * (calm ? 0 : 0.6), 0);
      dummy.scale.setScalar(i < count ? 1 : 0);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => {
    place(0);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, layout]);
  useFrame(({ clock }) => {
    if (!calm) place(clock.elapsedTime);
  });
  return (
    <instancedMesh ref={mesh} args={[null, null, max]}>
      <sphereGeometry args={[size, 7, 5]} />
      <meshStandardMaterial color={color} roughness={0.6} />
    </instancedMesh>
  );
}

/** A nipa hut on stilts at the edge of the field. */
function Hut({ position }) {
  return (
    <group position={position} rotation={[0, 0.6, 0]}>
      {[[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.45, z]}>
          <cylinderGeometry args={[0.07, 0.08, 0.9, 5]} />
          <meshStandardMaterial color="#6b4b2a" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 1.25, 0]}>
        <boxGeometry args={[1.9, 0.8, 1.5]} />
        <meshStandardMaterial color="#c9a36b" roughness={1} />
      </mesh>
      <mesh position={[0, 2.05, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.6, 0.95, 4]} />
        <meshStandardMaterial color="#8a6a3a" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 1.15, 0.76]}>
        <planeGeometry args={[0.45, 0.6]} />
        <meshStandardMaterial color="#4a3320" />
      </mesh>
    </group>
  );
}

/** Spray mist sweeping across the field, replayed for each spray. */
function SprayMist({ calm }) {
  const group = useRef();
  const start = useRef(null);
  const puffs = useMemo(() => Array.from({ length: calm ? 0 : 26 }, (_, i) => ({ dz: ((i * 7) % 11) - 5, dy: (i % 4) * 0.25, lag: (i % 9) * 0.05 })), [calm]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const t = clock.elapsedTime - start.current;
    const sweep = FIELD.x[0] + Math.min(1, t / 1.8) * (FIELD.x[1] - FIELD.x[0]);
    group.current.children.forEach((puff, i) => {
      const p = puffs[i];
      const local = Math.max(0, t - p.lag);
      puff.position.set(sweep - p.lag * 8, 1.4 + p.dy + local * 0.3, -4 + p.dz * 0.9);
      puff.scale.setScalar(0.4 + local * 0.6);
      puff.material.opacity = Math.max(0, 0.45 - local * 0.2);
    });
    group.current.visible = t < 2.6;
  });
  return (
    <group ref={group}>
      {puffs.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.6, 8, 6]} />
          <meshBasicMaterial color="#eef6f2" transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Falling rain streaks during a rainy week. */
function Rain({ calm }) {
  const mesh = useRef();
  const count = calm ? 0 : graphicsTier() === 'low' ? 60 : 160;
  const drops = useMemo(() => spots(count, 9).map((d, i) => ({ ...d, y: (i * 0.37) % 8 })), [count]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, delta) => {
    if (!mesh.current) return;
    drops.forEach((d, i) => {
      d.y -= delta * 9;
      if (d.y < 0) d.y += 8;
      dummy.position.set(d.x, d.y, d.z + 2);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  if (!count) return null;
  return (
    <instancedMesh ref={mesh} args={[null, null, count]}>
      <boxGeometry args={[0.02, 0.35, 0.02]} />
      <meshBasicMaterial color="#9fb6c8" transparent opacity={0.7} />
    </instancedMesh>
  );
}

/** mode="edit": the first day of the season, held still (the mission content editor). */
export default function PopulationSim3D({ mission, module, onComplete, calm, seed, mode = 'play' }) {
  const data = mission.scenarioData;
  // The how-to is on the mission intro (shared by every game), so the scene starts at once: no second click.
  const [started, setStarted] = useState(true);
  const { pops, pop } = useXpPops();
  const { finale, finish } = useFinale(onComplete, calm);
  const game = usePopulationGame({ scenarioData: data, seed, started, onFinish: finish });
  usePopulationKeys(game, mode !== 'edit' && started && !game.ended && !finale);
  const p = game.params;
  const tier = graphicsTier();
  const maxBugs = MAX_BUGS[tier] ?? 70;
  const bugCount = Math.min(maxBugs, Math.round(game.today.density * BUGS_PER_UNIT));
  const enemyCount = p.enemies.enabled ? Math.min(24, Math.round(game.today.enemies * 4)) : 0;
  const health = game.today.health;
  const mood = game.today.rain || health < 0.85 ? 'stressed' : health < 0.97 ? 'recovering' : 'healthy';
  const wilt = Math.max(0, Math.min(1, (1 - health) * 3));

  // Small pop-ups for each action and for the harvest.
  const seen = useRef({ spray: 0, scout: 0, ended: false });
  useEffect(() => {
    if (game.effects.spray > seen.current.spray) pop(`−${p.crop.currency}${p.spray.cost.toLocaleString()}`, 'warn');
    if (game.effects.scout > seen.current.scout && game.lastScout) pop(`≈ ${game.lastScout.estimate}`, 'warn');
    seen.current.spray = game.effects.spray;
    seen.current.scout = game.effects.scout;
    if (game.ended && !seen.current.ended) {
      seen.current.ended = true;
      const passed = (game.preview?.score ?? 0) >= PASSING_SCORE;
      pop(passed ? 'A good harvest!' : 'A poor harvest', 'warn');
    }
  }, [game.effects, game.ended, game.lastScout, game.preview, p, pop]);

  const harvestGood = game.ended && (game.preview?.score ?? 0) >= PASSING_SCORE;

  return (
    <Shell3D
      kicker={`Module ${module.moduleNumber} · Field simulation`}
      title={data.title}
      started={started}
      onStart={() => setStarted(true)}
      steps={howToPlay(data, p)}
      hud={{ progress: { done: Math.min(game.state.day, p.days), total: p.days } }}
      pops={pops}
      finale={finale}
      landscapeHint
      introNote="Use the buttons beside the field, or the keys S (scout), X (spray), W (next day) and Space (pause)."
      stage={
        <GameStage mood={mood} wilt={wilt} calm={calm} camera={{ position: [0, 6.5, 11], fov: 46 }} target={[0, 0.4, -3]} label={`${data.field?.crop ?? 'Crop'} field on day ${game.state.day}: crop health ${Math.round(health * 100)}%`}>
          <Hut position={[-6.5, 0, -11.5]} />
          <Crawlers count={bugCount} max={maxBugs} color="#3b2416" size={0.09} height={1.05} calm={calm} salt={1} />
          {enemyCount > 0 && <Crawlers count={enemyCount} max={24} color="#b8322a" size={0.12} height={0.95} calm={calm} salt={2} speed={0.6} />}
          {game.today.rain && <Rain calm={calm} />}
          {game.effects.spray > 0 && <SprayMist key={`mist${game.effects.spray}`} calm={calm} />}
          {game.effects.kill > 0 && <Burst key={`kill${game.effects.kill}`} position={[0, 1.3, -4]} color="#6b4b2a" count={28} calm={calm} />}
          {game.effects.scout > 0 && <Burst key={`scout${game.effects.scout}`} position={[-4, 1.2, -1]} color="#8fd18a" count={10} calm={calm} />}
          {harvestGood && <Burst key="harvest" position={[0, 2.5, -3]} count={44} calm={calm} />}
        </GameStage>
      }
      panel={<PopulationPanel game={game} locked={!started || Boolean(finale)} finishing={Boolean(finale)} goal={data.goal} hint={data.hint} />}
    />
  );
}
