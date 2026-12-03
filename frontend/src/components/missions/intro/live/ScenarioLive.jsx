import Scene from '../../scenario/Scene.jsx';
import { CHARACTERS, Character, CharacterBadge } from '../../scenario/Characters.jsx';
import { CardBack, CardFace, framesFor } from '../../scenario/DecisionCard.jsx';
import { sceneFor } from '../../scenario/scenes.js';
import { useDemo, useTyped } from './liveHooks.js';
import '../../scenario/scenario.css';

/*
 * Module 1 (the scenario game), in miniature, drawn with the game's own
 * parts: the level's scene with its looping life (clouds, crops, birds,
 * pests, crowds), Ma'am Mila and the villager of the first situation, a
 * speech bubble typing a line of it, and the level's three real decision
 * cards dealt and flipped one by one. One card lifts with a neutral glow
 * (never a right or wrong answer), then the hand is dealt again.
 */
const STEPS = [2600, 420, 420, 420, 700, 1500, 1100, 900];
const STILL = 4; // all three cards face up, no card picked

export default function ScenarioLive({ picture, paused, still, run }) {
  const { level, scenario, line } = picture;
  const sc = sceneFor(level, scenario);
  const [step, cycle] = useDemo(STEPS, { paused, still, run, stillAt: STILL });
  const text = useTyped(line, { restart: cycle, paused, still });
  const choices = scenario.choices;
  const palettes = framesFor(choices);
  const villager = sc.speaker !== 'mila' ? sc.speaker : sc.listener;
  // Steps 1–3 deal a card each (face up), 4 holds, 5–6 lift one, 7 gathers the hand for the next deal.
  const dealt = step === 0 || step === 7 ? 0 : Math.min(step, 3);
  const lifted = step >= 5 && step <= 6 ? 1 : null;
  return (
    <div className="mi-sg">
      <Scene sceneId={sc.scene} variant={sc.variant} label="" />
      <div className="mi-sg__cast">
        <div className="mi-sg__actor is-left"><Character id="mila" expression={sc.speaker === 'mila' ? sc.mood : 'happy'} talking={!still && text.length < line.length && sc.speaker === 'mila'} /></div>
        {villager && villager !== 'mila' && (
          <div className="mi-sg__actor is-right"><Character id={villager} expression={sc.speaker === villager ? sc.mood : 'thinking'} talking={!still && text.length < line.length && sc.speaker === villager} /></div>
        )}
      </div>
      <div className="mi-sg__bubble">
        <div className="mi-sg__tag">
          <CharacterBadge id={sc.speaker} expression={sc.mood} />
          <strong>{CHARACTERS[sc.speaker]?.name}</strong>
        </div>
        <p>{text}<span className="mi-sg__caret" /></p>
      </div>
      <div className="mi-sg__hand">
        {choices.slice(0, 3).map((choice, pos) => (
          <span
            key={choice.id}
            className={`dc ${dealt > pos ? 'is-up is-dealt' : ''} ${lifted === pos ? 'is-lift' : ''}`}
            style={{ '--rot': `${(pos - 1) * 6}deg`, '--lift': `${Math.abs(pos - 1) * 10}px` }}
          >
            <span className="dc__inner">
              <CardFace choice={choice} palette={palettes[pos]} number={pos + 1} />
              <CardBack />
            </span>
          </span>
        ))}
        {step === 6 && <span className="mi-sg__spark" />}
      </div>
    </div>
  );
}
