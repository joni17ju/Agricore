import { useId } from 'react';
import { GAME_TYPE_INFO, MODULE_GAME_CHOICES } from '../../constants/gameTypes.js';
import Icon from '../common/Icon.jsx';
import { gameIcon } from '../student/CourseMap.jsx';

export const GAME_LOCKED_NOTE = 'This game cannot be changed because the module already has levels or student results.';
export const NO_LEVELS_WARNING = 'This module has no levels yet. Students cannot play it until levels are added.';

/**
 * The "Mission game" picker: one picture card per game, as a radio group.
 * Native radio inputs give arrow key moves and screen reader support for free;
 * the cards are only their labels. A stored value that is not one of the five
 * choices (an older module) is still shown, so the current game never looks
 * missing.
 */
export default function ModuleGamePicker({ value, onChange, locked = false, warning = '', name, hideLegend = false }) {
  const id = useId();
  const groupName = name ?? `module-game-${id}`;
  const choices = MODULE_GAME_CHOICES.some((choice) => choice.value === value) || !value
    ? MODULE_GAME_CHOICES
    : [...MODULE_GAME_CHOICES, { value, label: GAME_TYPE_INFO[value]?.label ?? value, description: GAME_TYPE_INFO[value]?.shortDescription ?? '' }];

  return (
    <fieldset className="game-picker" disabled={locked} aria-describedby={`${id}-help`}>
      {/* Hidden (still read aloud) where a section heading already says "Mission game". */}
      <legend className={hideLegend ? 'visually-hidden' : 'field__label game-picker__legend'}>Mission game</legend>
      <p id={`${id}-help`} className="field__hint game-picker__help">Students play this game after they finish all the lessons in this module.</p>
      <div className="game-picker__grid" role="radiogroup" aria-label="Mission game">
        {choices.map((choice) => {
          const checked = choice.value === value;
          return (
            <label key={choice.value} className={`game-card${checked ? ' is-selected' : ''}`}>
              <input
                type="radio"
                className="game-card__input"
                name={groupName}
                value={choice.value}
                checked={checked}
                onChange={() => onChange?.(choice.value)}
              />
              <span className="game-card__art" aria-hidden="true"><Icon name={gameIcon(choice.value)} size={22} /></span>
              <span className="game-card__text">
                <span className="game-card__name">{choice.label}</span>
                <span className="game-card__desc">{choice.description}</span>
              </span>
              <span className="game-card__check" aria-hidden="true">{checked && <Icon name="check" size={14} />}</span>
            </label>
          );
        })}
      </div>
      {locked && (
        <p className="game-picker__note" role="note"><Icon name="lock" size={14} /> {GAME_LOCKED_NOTE}</p>
      )}
      {warning && (
        <p className="game-picker__warning" role="status"><Icon name="alert" size={14} /> {warning}</p>
      )}
    </fieldset>
  );
}
