import { useState } from 'react';
import Button from '../Button.jsx';
import Icon from '../Icon.jsx';
import { QuestionPicture } from './QuestionKinds.jsx';
import QuestionImage from './QuestionImage.jsx';

/**
 * The parts a game style section adds around its cards (only when the section
 * has a `game`; older lessons show none of this). Shared by the student lesson
 * and the game editor's live preview.
 */

/** Title, short instructions and, in Analysis, the short case with its photo. */
export function GameIntro({ game, assets, onZoom }) {
  if (!game) return null;
  const hasCase = Boolean(game.caseText || game.casePicture || game.caseImage);
  if (!game.title && !game.instructions && !hasCase) return null;
  return (
    <div className="game-intro">
      {game.title && <h3 className="game-intro__title">{game.title}</h3>}
      {game.instructions && <p className="game-intro__text">{game.instructions}</p>}
      {hasCase && (
        <div className="game-case">
          <p className="game-case__label"><Icon name="search" size={16} /> Read the case</p>
          {game.caseImage ? <QuestionImage image={game.caseImage} assets={assets} /> : game.casePicture && <QuestionPicture picture={game.casePicture} assets={assets} onZoom={onZoom} />}
          {game.caseText && <p className="game-case__text">{game.caseText}</p>}
        </div>
      )}
    </div>
  );
}

/** Flip cards: a word on the front, its meaning on the back. Study only, not scored. */
export function FlipDeck({ cards = [], assets = {} }) {
  const [flipped, setFlipped] = useState(() => new Set());
  const shown = cards.filter((card) => card.front || card.back || card.frontImage || card.backImage);
  if (!shown.length) return null;
  const toggle = (index) => setFlipped((now) => {
    const next = new Set(now);
    if (next.has(index)) next.delete(index); else next.add(index);
    return next;
  });
  return (
    <div className="flip-deck">
      <p className="flip-deck__help"><Icon name="copy" size={16} /> Tap a card to flip it. Study them, then answer the questions below.</p>
      <ul className="flip-deck__list">
        {shown.map((card, index) => {
          const isBack = flipped.has(index);
          return (
            <li key={`${index}-${card.front}`}>
              <button type="button" className={`flip-card${isBack ? ' is-back' : ''}`} aria-pressed={isBack} onClick={() => toggle(index)}>
                <span className="flip-card__side">{isBack ? 'Meaning' : 'Word'}</span>
                {(isBack ? card.backImage : card.frontImage) && <span className="flip-card__img"><QuestionImage image={isBack ? card.backImage : card.frontImage} assets={assets} size="small" /></span>}
                <span className="flip-card__text">{isBack ? card.back : card.front}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * "Think about it": a question to think over. Nothing written is scored or
 * saved. onDone (only for the "Think about it" practice type) adds a button
 * that finishes the section.
 */
export function ThinkPrompt({ prompt, onDone = null, done = false }) {
  const [busy, setBusy] = useState(false);
  if (!prompt) return null;
  const finish = async () => {
    setBusy(true);
    try { await onDone(); } finally { setBusy(false); }
  };
  return (
    <div className="game-think">
      <p className="game-think__title"><Icon name="lightbulb" size={18} /> Think about it</p>
      <p className="game-think__text">{prompt}</p>
      <textarea className="game-think__box" rows={3} aria-label="Your thoughts (not scored, not saved)" placeholder="Write your thoughts here. This is not scored and not saved." />
      {onDone && (done
        ? <p className="game-think__done"><Icon name="check-circle" size={16} /> Done. Nice thinking.</p>
        : <Button icon="check" className="game-think__button" onClick={finish} isLoading={busy}>I thought about it</Button>)}
    </div>
  );
}

/** A sentence with ___ shows the gap as a box. */
export function BlankSentence({ text }) {
  const parts = String(text ?? '').split(/_{3,}/);
  return (
    <>
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 && <span className="game-blank" aria-label="blank">&nbsp;</span>}
        </span>
      ))}
    </>
  );
}

/** A stable shuffled copy for one card (the order stays while the card is open). */
export function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
