import Icon from '../../common/Icon.jsx';
import { TextInput } from '../../common/Form.jsx';
import { ATTEMPTS, STEP_XP, isThink } from '../../../constants/fourAGames.js';

export const PRACTICE_LOCKED_NOTE = "Ask the program head for the permission to edit 4 A's practice types and settings.";

/** A locked part: still visible, with a lock and the reason. */
export function LockNote({ children }) {
  return <p className="se-lock" role="note"><Icon name="lock" size={16} /> <span>{children}</span></p>;
}

/**
 * Step 3, the settings: tries counted, shuffle, hints and the two feedback
 * texts. XP, the 40 XP cap and the pass mark are shown but never editable.
 * Needs the permission "Edit 4 A's practice types and settings".
 */
export default function SettingsStep({ stageKey, game, onGame, canGames }) {
  const settings = game?.settings ?? {};
  const set = (patch) => onGame({ settings: { ...settings, ...patch } });
  const attempts = settings.attempts ?? 0;
  const think = isThink(game?.gameType);
  return (
    <section className="se-item se-item--plain se-settings" aria-label="Settings">
      <header className="se-item__head"><strong>Settings</strong></header>
      {!canGames && <LockNote>{PRACTICE_LOCKED_NOTE}</LockNote>}
      <fieldset className="se-fieldset" disabled={!canGames}>
        {!think && (
          <>
            <div className="se-setting">
              <span className="se-setting__label" id={`attempts-${stageKey}`}>Tries counted</span>
              <div className="se-seg" role="radiogroup" aria-labelledby={`attempts-${stageKey}`}>
                {ATTEMPTS.map((choice) => (
                  <button key={choice.value} type="button" role="radio" aria-checked={attempts === choice.value} className={attempts === choice.value ? 'is-on' : ''} onClick={() => set({ attempts: choice.value })}>{choice.label}</button>
                ))}
              </div>
              <p className="se-help">Students see their try number. They can keep trying, so nobody gets stuck.</p>
            </div>
            <label className="se-switch">
              <input type="checkbox" role="switch" checked={settings.shuffle === true} onChange={(e) => set({ shuffle: e.target.checked })} />
              <span className="se-switch__track" aria-hidden="true" />
              <span>Shuffle the choices</span>
            </label>
            <label className="se-switch">
              <input type="checkbox" role="switch" checked={settings.hints !== false} onChange={(e) => set({ hints: e.target.checked })} />
              <span className="se-switch__track" aria-hidden="true" />
              <span>Show the hint after a wrong try</span>
            </label>
            <div className="se-grid-2">
              <TextInput label="Message when correct" placeholder="Correct! Nice work." maxLength={200} value={settings.feedbackCorrect ?? ''} onChange={(e) => set({ feedbackCorrect: e.target.value })} />
              <TextInput label="Message when it is a try again" placeholder="Not quite. Here is a hint." maxLength={200} value={settings.feedbackRetry ?? ''} onChange={(e) => set({ feedbackRetry: e.target.value })} />
            </div>
          </>
        )}
        {think && <p className="se-help">Think about it has no tries or feedback to set: students write their thoughts and press "I thought about it".</p>}
      </fieldset>
      <ul className="se-xp" aria-label="Set by the system">
        <li><Icon name="lock" size={16} /> Worth {STEP_XP[stageKey]} XP, set by the system.</li>
        <li><Icon name="lock" size={16} /> A lesson gives at most 40 XP, with a 10 XP finish bonus.</li>
        <li><Icon name="lock" size={16} /> The pass mark is 70%. Nobody can change these in the editor.</li>
      </ul>
    </section>
  );
}
