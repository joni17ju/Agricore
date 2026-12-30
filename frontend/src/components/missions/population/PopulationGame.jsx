import { useMemo, useState } from 'react';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import PopulationPanel from './PopulationPanel.jsx';
import { howToPlay, previewSeed, usePopulationGame, usePopulationKeys } from './usePopulationGame.js';
import './population.css';

/** A small drawn field: plants coloured by crop health, bugs that follow the density. */
export function FieldSketch({ game }) {
  const { today, params: p } = game;
  const bugs = Math.min(60, Math.round(today.density * 2.5));
  const enemies = p.enemies.enabled ? Math.min(14, Math.round(today.enemies * 3)) : 0;
  const plants = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ x: 8 + (i % 9) * 10.5, y: 22 + Math.floor(i / 9) * 13 })), []);
  const h = today.health;
  const leaf = h > 0.97 ? '#3f8f3a' : h > 0.85 ? '#8aa83a' : '#b59b3a';
  return (
    <svg className="pop-sketch" viewBox="0 0 100 74" role="img" aria-label={`The field on day ${today.day}: crop health ${Math.round(h * 100)}%.`}>
      <rect width="100" height="74" fill={today.rain ? '#c9d3d6' : '#d9ecf5'} />
      <rect y="16" width="100" height="58" fill="#7a5a37" />
      {plants.map((pl, i) => (
        <g key={i} transform={`translate(${pl.x} ${pl.y})`}>
          <path d={`M0 8 L-2 ${h < 0.85 ? 2 : 0} M0 8 L2 ${h < 0.85 ? 2 : 0} M0 8 L0 -1`} stroke={leaf} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      ))}
      {Array.from({ length: bugs }, (_, i) => (
        <circle key={`b${i}`} cx={(i * 37.3) % 98 + 1} cy={20 + ((i * 53.7) % 50)} r="0.9" fill="#2b1a10" />
      ))}
      {Array.from({ length: enemies }, (_, i) => (
        <circle key={`e${i}`} cx={(i * 61.1) % 96 + 2} cy={22 + ((i * 29.3) % 46)} r="1.2" fill="#c0392b" />
      ))}
      <g transform="translate(86 4)">
        <rect x="0" y="5" width="10" height="7" fill="#c9a36b" />
        <path d="M-1 5 L5 0 L11 5 Z" fill="#8a6a3a" />
      </g>
    </svg>
  );
}

/**
 * The population simulator in the simple view: for devices without WebGL
 * (the hidden fallback) and the instructor's preview. Same season, same
 * engine and the same answers as the 3D scene: { actions: [{ day, type }] }.
 *
 * `seed` is the server's seed for this attempt; the preview, which is never
 * submitted, makes its own.
 */
export default function PopulationGame({ mission, module, onComplete, seed, mode = 'play' }) {
  const data = mission.scenarioData;
  const [ownSeed] = useState(previewSeed);
  const editing = mode === 'edit';
  const [started, setStarted] = useState(editing);
  const [finishing, setFinishing] = useState(false);
  const game = usePopulationGame({
    scenarioData: data,
    seed: seed ?? ownSeed,
    started,
    onFinish: (answers) => {
      setFinishing(true);
      onComplete(answers);
    },
  });
  usePopulationKeys(game, !editing && started && !game.ended);
  const steps = howToPlay(data, game.params);

  return (
    <div className="pop-game">
      <header className="pop-game__head">
        <span className="m3d__kicker">Module {module.moduleNumber} · Field simulation</span>
        <h2>{data.title}</h2>
      </header>
      {!started ? (
        <div className="pop-intro">
          <ol>{steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <Button size="lg" icon="play" onClick={() => setStarted(true)}>Start the season</Button>
        </div>
      ) : (
        <div className="pop-game__body">
          <div className="pop-game__field">
            <FieldSketch game={game} />
            <p className="pop-game__caption"><Icon name="bug" size={14} /> {data.field?.crop ?? 'Crop'} field · {data.field?.pest ?? 'pest'}</p>
          </div>
          <PopulationPanel game={game} finishing={finishing} goal={null} hint={data.hint} />
        </div>
      )}
    </div>
  );
}
