import { useEffect, useState } from 'react';
import Icon from '../Icon.jsx';
import { playLessonSound } from './lessonSound.js';

/**
 * The visual and game parts of a 4 A's question card. Each one works with
 * taps only (no dragging), and reports the student's answer through onChange:
 * null while it is not complete, else what is sent to the server. The answer
 * key is never in the browser: the server says right or wrong after Check.
 */

const pictureOf = (assets, assetId) => assets?.[assetId] ?? null;

/** The words to show for a lesson picture when it has no alt text. */
const altOf = (asset, fallback) => asset?.alt || asset?.caption || asset?.title || fallback;

/** A lesson picture above a question, with its caption, credit and a zoom button. */
export function QuestionPicture({ picture, assets, onZoom }) {
  const asset = pictureOf(assets, picture?.assetId);
  if (!asset?.url) return null;
  const alt = altOf(asset, 'Lesson picture');
  return (
    <figure className="qk-picture">
      <div className="qk-picture__frame" style={{ aspectRatio: picture.ratio ? String(picture.ratio) : '4 / 3' }}>
        <img src={asset.url} alt={alt} loading="lazy" decoding="async" />
        {onZoom && (
          <button type="button" className="qk-picture__zoom" onClick={(event) => onZoom({ src: asset.url, alt, caption: asset.caption, opener: event.currentTarget })} aria-label="Make the picture bigger">
            <Icon name="expand" size={18} /> Zoom
          </button>
        )}
      </div>
      {(asset.caption || asset.credit) && (
        <figcaption>
          {asset.caption && <span>{asset.caption}</span>}
          {asset.credit && <span className="qk-picture__credit">{asset.credit}</span>}
        </figcaption>
      )}
    </figure>
  );
}

/** Tap the picture that shows something. Answer: { optionId }. */
export function PictureChoice({ question, assets, value, disabled, result, onChange }) {
  return (
    <div className="qk-pictures" role="radiogroup" aria-label={question.prompt}>
      {question.options.map((option) => {
        const asset = pictureOf(assets, option.assetId);
        const picked = value?.optionId === option.id;
        const state = result && picked ? (result.isCorrect ? 'is-correct' : 'is-wrong') : '';
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={picked}
            className={['qk-pic', picked && 'is-selected', state].filter(Boolean).join(' ')}
            disabled={disabled}
            onClick={() => onChange({ optionId: option.id })}
          >
            <span className="qk-pic__img">{asset?.url && <img src={asset.url} alt={altOf(asset, option.text)} loading="lazy" decoding="async" />}</span>
            <span className="qk-pic__label">
              {picked && <Icon name={state === 'is-wrong' ? 'x' : 'check'} size={16} />}
              {option.text}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ItemFace({ item, assets }) {
  const asset = pictureOf(assets, item.assetId);
  return (
    <>
      {asset?.url && <span className="qk-item__img"><img src={asset.url} alt={altOf(asset, item.text)} loading="lazy" decoding="async" /></span>}
      {item.text && <span className="qk-item__text">{item.text}</span>}
    </>
  );
}

/** Tab colors of the left cards, all dark enough for white text (contrast 4.5 or more). */
const PAIR_COLORS = ['#2e7d32', '#00695c', '#b45309', '#ad1457', '#3949ab', '#6d4c41'];
const letterOf = (index) => String.fromCharCode(65 + index);
const RETRY_PAUSE_MS = 1400;

/**
 * Two columns: numbered items on the left (lesson order), lettered answers on
 * the right (order shuffled by the server). Tap one card on each side to pair
 * them, in either order. Answer: { pairs: [{ left, right }] } once every item
 * has a pair. After Check the right pairs lock and the wrong ones open again.
 */
export function MatchPairs({ question, assets, disabled, result, onChange, onRetry }) {
  const [pairs, setPairs] = useState([]);
  const [locked, setLocked] = useState([]);
  const [active, setActive] = useState(null);
  const [said, setSaid] = useState('');
  const [retried, setRetried] = useState(false);
  const left = question.left ?? [];
  const right = question.right ?? [];
  const numberOf = (id) => left.findIndex((item) => item.id === id) + 1;
  const letterIndex = (id) => right.findIndex((item) => item.id === id);
  const pairOf = (side, id) => pairs.find((pair) => pair[side] === id) ?? null;
  const verdicts = new Map((result?.pairResults ?? []).map((pair) => [pair.left, pair.correct]));
  const isLocked = (leftId) => locked.includes(leftId);

  // After a wrong Check: lock the right pairs, open the wrong ones after a short pause.
  useEffect(() => {
    if (!result?.pairResults || result.isCorrect) return undefined;
    const timer = setTimeout(() => {
      const good = result.pairResults.filter((pair) => pair.correct).map((pair) => pair.left);
      const kept = pairs.filter((pair) => good.includes(pair.left));
      setLocked(good);
      setPairs(kept);
      setRetried(true);
      setSaid(`${good.length} of ${left.length} pairs are right. Try again with the open items.`);
      onChange(null);
      onRetry?.();
    }, RETRY_PAUSE_MS);
    return () => clearTimeout(timer);
    // Runs once per checked result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const report = (next) => {
    setPairs(next);
    onChange(next.length === left.length ? { pairs: next } : null);
  };
  const join = (leftId, rightId) => {
    const next = pairs.filter((pair) => pair.left !== leftId && pair.right !== rightId);
    next.push({ left: leftId, right: rightId });
    report(next);
    setActive(null);
    setSaid(`${numberOf(leftId)} matched with ${letterOf(letterIndex(rightId))}`);
    playLessonSound('chime');
  };
  const unpair = (pair) => {
    report(pairs.filter((item) => item !== pair));
    setActive(null);
    setSaid(`Pair ${numberOf(pair.left)} and ${letterOf(letterIndex(pair.right))} cleared`);
  };
  const tap = (side, id) => {
    if (disabled) return;
    const pair = pairOf(side, id);
    if (pair && isLocked(pair.left)) return;
    if (active && active.side !== side) {
      join(side === 'left' ? id : active.id, side === 'right' ? id : active.id);
      return;
    }
    if (pair) {
      unpair(pair);
      return;
    }
    setActive(active?.id === id ? null : { side, id });
  };

  const help = active
    ? (active.side === 'left' ? 'Now tap its match on the right.' : 'Now tap its match on the left.')
    : retried && !result ? 'Try again: pair the open items, then Check.' : 'Tap an item on the left, then tap its match on the right.';

  const markOf = (leftId) => {
    if (!verdicts.has(leftId)) return null;
    const good = verdicts.get(leftId);
    return (
      <span className={`qk-mp__mark ${good ? 'is-right' : 'is-wrong'}`}>
        <Icon name={good ? 'check' : 'x'} size={16} />
        {good ? 'Right' : 'Try again'}
      </span>
    );
  };

  return (
    <div className="qk-mp">
      <p className="qk-help qk-mp__help">{help}</p>
      <div className="qk-mp__grid">
        <ul className="qk-mp__col" role="list" aria-label="Items">
          {left.map((item, index) => {
            const number = index + 1;
            const pair = pairOf('left', item.id);
            const letter = pair ? letterOf(letterIndex(pair.right)) : '';
            const lock = isLocked(item.id);
            const verdict = verdicts.has(item.id) ? verdicts.get(item.id) : null;
            const label = `Item ${number}, ${item.text || 'picture'}${pair ? `, matched with choice ${letter}` : ''}${verdict === true || lock ? ', right' : verdict === false ? ', not right' : ''}`;
            return (
              <li key={item.id} style={{ gridRow: index + 1, '--pc': PAIR_COLORS[index % PAIR_COLORS.length] }}>
                <button
                  type="button"
                  className={['qk-mp__card', 'qk-mp__card--left', active?.id === item.id && 'is-selected', pair && 'is-paired', lock && 'is-locked', verdict === false && 'is-wrong'].filter(Boolean).join(' ')}
                  aria-label={label}
                  aria-pressed={active?.id === item.id}
                  aria-disabled={disabled || lock || undefined}
                  onClick={() => tap('left', item.id)}
                >
                  <span className="qk-mp__body">
                    <ItemFace item={item} assets={assets} />
                    {markOf(item.id) ?? (lock && <span className="qk-mp__mark is-right"><Icon name="check" size={16} />Right</span>)}
                  </span>
                  <span className="qk-mp__tab" aria-hidden="true">
                    {number}
                    {pair && <span className="qk-mp__chip qk-mp__chip--letter">{letter}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="qk-mp__col" role="list" aria-label="Choices">
          {right.map((item, index) => {
            const letter = letterOf(index);
            const pair = pairOf('right', item.id);
            const number = pair ? numberOf(pair.left) : 0;
            const lock = pair ? isLocked(pair.left) : false;
            const color = pair ? PAIR_COLORS[(number - 1) % PAIR_COLORS.length] : undefined;
            const label = `Choice ${letter}, ${item.text || 'picture'}${pair ? `, matched with item ${number}` : ''}`;
            return (
              <li key={item.id} style={{ gridRow: index + 1, ...(color ? { '--pc': color } : {}) }}>
                <button
                  type="button"
                  className={['qk-mp__card', 'qk-mp__card--right', active?.id === item.id && 'is-selected', pair && 'is-paired', lock && 'is-locked'].filter(Boolean).join(' ')}
                  aria-label={label}
                  aria-pressed={active?.id === item.id}
                  aria-disabled={disabled || lock || undefined}
                  onClick={() => tap('right', item.id)}
                >
                  <span className="qk-mp__tab qk-mp__tab--letter" aria-hidden="true">
                    {letter}
                    {pair && <span className="qk-mp__chip">{number}</span>}
                  </span>
                  <span className="qk-mp__body">
                    <ItemFace item={item} assets={assets} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="visually-hidden" aria-live="polite">{said}</p>
    </div>
  );
}

/** Tap a card, then tap its group. Answer: { placements: [{ card, group }] } once all are placed. */
export function SortGroups({ question, assets, disabled, onChange }) {
  const [placed, setPlaced] = useState({});
  const [active, setActive] = useState(null);
  const report = (next) => {
    setPlaced(next);
    const entries = Object.entries(next);
    onChange(entries.length === question.cards.length ? { placements: entries.map(([card, group]) => ({ card, group })) } : null);
  };
  const place = (group) => {
    if (!active) return;
    report({ ...placed, [active]: group });
    setActive(null);
    playLessonSound('chime');
  };
  const unplace = (card) => {
    const next = { ...placed };
    delete next[card];
    report(next);
  };
  const waiting = question.cards.filter((card) => !placed[card.id]);
  return (
    <div className="qk-sort">
      <p className="qk-help">{active ? 'Now tap the group it belongs to.' : waiting.length ? 'Tap a card first.' : 'All cards are sorted. Tap one to move it back.'}</p>
      {waiting.length > 0 && (
        <ul className="qk-list qk-list--cards" aria-label="Cards to sort">
          {waiting.map((card) => (
            <li key={card.id}>
              <button type="button" disabled={disabled} className={['qk-item', active === card.id && 'is-selected'].filter(Boolean).join(' ')} aria-pressed={active === card.id} onClick={() => setActive(active === card.id ? null : card.id)}>
                <ItemFace item={card} assets={assets} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="qk-groups">
        {question.groups.map((group) => (
          <div key={group.id} className="qk-group">
            <button type="button" className={['qk-group__head', active && 'is-target'].filter(Boolean).join(' ')} disabled={disabled || !active} onClick={() => place(group.id)} aria-label={`Put it in: ${group.label}`}>
              <Icon name="folder" size={18} /> {group.label}
            </button>
            <ul className="qk-list">
              {question.cards.filter((card) => placed[card.id] === group.id).map((card) => (
                <li key={card.id}>
                  <button type="button" disabled={disabled} className="qk-item is-paired" onClick={() => unplace(card.id)} aria-label={`${card.text || 'Picture'}, in ${group.label}. Tap to move it back.`}>
                    <Icon name="check" size={16} />
                    <ItemFace item={card} assets={assets} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tap the steps in order; each tap numbers the card. Answer: { order: [ids] } once all are numbered. */
export function PutInOrder({ question, assets, disabled, onChange }) {
  const [order, setOrder] = useState([]);
  const tap = (id) => {
    const next = order.includes(id) ? order.filter((step) => step !== id) : [...order, id];
    setOrder(next);
    onChange(next.length === question.steps.length ? { order: next } : null);
  };
  return (
    <div className="qk-order">
      <p className="qk-help">Tap the steps from first to last. Tap a numbered step to take it back.</p>
      <ul className="qk-list" aria-label="Steps">
        {question.steps.map((step) => {
          const number = order.indexOf(step.id) + 1;
          return (
            <li key={step.id}>
              <button type="button" disabled={disabled} className={['qk-item', number && 'is-paired'].filter(Boolean).join(' ')} onClick={() => tap(step.id)} aria-label={`${step.text}${number ? `, step ${number}. Tap to take it back.` : ''}`}>
                <span className="qk-number" aria-hidden="true">{number || ''}</span>
                <ItemFace item={step} assets={assets} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Tap the place on a lesson photo. Answer: { x, y } (0 to 1 of the photo's size). Arrow keys move the mark too. */
export function SpotIt({ question, assets, value, disabled, result, onChange }) {
  const asset = pictureOf(assets, question.picture?.assetId);
  if (!asset?.url) return null;
  const point = value ?? null;
  const tap = (event) => {
    if (disabled) return;
    const box = event.currentTarget.getBoundingClientRect();
    onChange({ x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) });
  };
  const onKeyDown = (event) => {
    if (disabled) return;
    const step = 0.05;
    const at = point ?? { x: 0.5, y: 0.5 };
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const [dx, dy] = move ?? [0, 0];
    onChange({ x: Math.min(1, Math.max(0, at.x + dx)), y: Math.min(1, Math.max(0, at.y + dy)) });
  };
  const state = result ? (result.isCorrect ? 'is-correct' : 'is-wrong') : '';
  return (
    <figure className="qk-spot">
      <div
        className={['qk-spot__frame', state].filter(Boolean).join(' ')}
        style={{ aspectRatio: question.picture.ratio ? String(question.picture.ratio) : '4 / 3' }}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${question.prompt} Tap the photo, or use the arrow keys to move the mark.`}
        aria-disabled={disabled || undefined}
        onClick={tap}
        onKeyDown={onKeyDown}
      >
        <img src={asset.url} alt={altOf(asset, 'Lesson photo')} loading="lazy" decoding="async" draggable="false" />
        {point && (
          <span className="qk-spot__mark" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} aria-hidden="true">
            {state === 'is-correct' ? <Icon name="check" size={18} /> : state === 'is-wrong' ? <Icon name="x" size={18} /> : null}
          </span>
        )}
      </div>
      {(asset.caption || asset.credit) && (
        <figcaption>
          {asset.caption && <span>{asset.caption}</span>}
          {asset.credit && <span className="qk-picture__credit">{asset.credit}</span>}
        </figcaption>
      )}
      <p className="qk-help" aria-live="polite">{point ? 'Your mark is on the photo. Tap again to move it, then Check.' : 'Tap the place on the photo.'}</p>
    </figure>
  );
}
