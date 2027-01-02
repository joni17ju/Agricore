import { useRef, useState } from 'react';
import Icon from '../../common/Icon.jsx';
import { SelectInput, TextArea, TextInput } from '../../common/Form.jsx';
import {
  KIND_OF, MAX_CARDS, cardProblems, isBlank, isThink, isTrueFalse, newCard, newId,
} from '../../../constants/fourAGames.js';
import PictureField from './PictureField.jsx';

const LIMITS = { options: 4, pairs: 4, groups: 3, items: 6, steps: 6, flips: 8 };

/** Moves one item of a list by `by` places. */
export const move = (list, index, by) => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(Math.max(0, Math.min(next.length, index + by)), 0, item);
  return next;
};
const withImage = (image) => (image ? { image } : {});

function IconTool({ label, icon, onClick, disabled, danger }) {
  return (
    <button type="button" className={`se-tool${danger ? ' se-tool--danger' : ''}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={18} />
    </button>
  );
}

function AddButton({ children, onClick, small = false }) {
  return (
    <button type="button" className={`se-add${small ? ' se-add--small' : ''}`} onClick={onClick}>
      <Icon name="plus" size={18} /> {children}
    </button>
  );
}

const Problem = ({ text }) => (text ? <p className="se-error" role="alert"><Icon name="alert" size={16} /> {text}</p> : null);

/** Choices of a plain card (multiple choice, fill in the blank, farm decision, case choice). */
function ChoicesEditor({ card, type, onCard, Picture, problems }) {
  const options = card.options ?? [];
  const setOption = (index, patch) => onCard({ options: options.map((option, i) => (i === index ? { ...option, ...patch } : option)) });
  const farm = type === 'farm-decision';
  const noun = farm ? 'Action' : isBlank(type) ? 'Word' : 'Choice';
  return (
    <fieldset className="se-sub">
      <legend>{farm ? 'Actions to choose from' : isBlank(type) ? 'Words to choose from' : 'Choices'}</legend>
      <div className="se-choices" role="radiogroup" aria-label="Correct answer">
        {options.map((option, index) => (
          <div className={`se-choice${card.correctOptionId === option.id ? ' is-right' : ''}`} key={option.id}>
            <label className="se-right">
              <input type="radio" name={`right-${card.id}`} checked={card.correctOptionId === option.id} onChange={() => onCard({ correctOptionId: option.id })} />
              <span>{farm ? 'Best' : 'Correct'}</span>
            </label>
            <div className="se-choice__main">
              <TextInput label={`${noun} ${index + 1}`} maxLength={500} value={option.text} onChange={(e) => setOption(index, { text: e.target.value })} />
              {farm && <TextInput label="What students read after picking it" maxLength={300} value={option.feedback ?? ''} onChange={(e) => setOption(index, { feedback: e.target.value })} />}
              <Picture compact label={`Picture for ${noun.toLowerCase()} ${index + 1}`} value={option.image} onChange={(image) => setOption(index, { image: image ?? undefined })} />
            </div>
            <IconTool label={`Remove ${noun.toLowerCase()} ${index + 1}`} icon="trash" danger disabled={options.length <= 2}
              onClick={() => onCard({ options: options.filter((_, i) => i !== index), correctOptionId: card.correctOptionId === option.id ? '' : card.correctOptionId })} />
          </div>
        ))}
      </div>
      <Problem text={problems.options} />
      <Problem text={problems.correct} />
      {options.length < LIMITS.options && (
        <AddButton small onClick={() => onCard({ options: [...options, { id: newId('o'), text: '', ...(farm ? { feedback: '' } : {}) }] })}>Add {/^[aeiou]/i.test(noun) ? 'an' : 'a'} {noun.toLowerCase()}</AddButton>
      )}
    </fieldset>
  );
}

function TrueFalseEditor({ card, onCard, problems }) {
  return (
    <fieldset className="se-sub">
      <legend>Correct answer</legend>
      <div className="se-seg" role="radiogroup" aria-label="Correct answer">
        {['true', 'false'].map((id) => (
          <button key={id} type="button" role="radio" aria-checked={card.correctOptionId === id} className={card.correctOptionId === id ? 'is-on' : ''} onClick={() => onCard({ correctOptionId: id })}>
            <Icon name={id === 'true' ? 'check' : 'x'} size={16} /> {id === 'true' ? 'True' : 'False'}
          </button>
        ))}
      </div>
      <Problem text={problems.correct} />
    </fieldset>
  );
}

/** Match pairs: each word with its partner (students get the partners mixed up). */
function PairsEditor({ card, onCard, Picture, problems }) {
  const pairs = (card.answer ?? []).map((pair) => {
    const left = card.left?.find((item) => item.id === pair.left) ?? {};
    const right = card.right?.find((item) => item.id === pair.right) ?? {};
    return { left: left.text ?? '', right: right.text ?? '', leftImage: left.image, rightImage: right.image };
  });
  const write = (next) => onCard({
    left: next.map((pair, i) => ({ id: `l${i + 1}`, text: pair.left, ...withImage(pair.leftImage) })),
    right: next.map((pair, i) => ({ id: `r${i + 1}`, text: pair.right, ...withImage(pair.rightImage) })),
    answer: next.map((_, i) => ({ left: `l${i + 1}`, right: `r${i + 1}` })),
  });
  const set = (index, patch) => write(pairs.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  return (
    <fieldset className="se-sub">
      <legend>Pairs (2 to 4)</legend>
      {pairs.map((pair, index) => (
        <div className="se-pair" key={index}>
          <div className="se-pair__side">
            <TextInput label={`Word ${index + 1}`} maxLength={300} value={pair.left} onChange={(e) => set(index, { left: e.target.value })} />
            <Picture compact label={`Picture for word ${index + 1}`} value={pair.leftImage} onChange={(image) => set(index, { leftImage: image ?? undefined })} />
          </div>
          <span className="se-pair__link" aria-hidden="true"><Icon name="link" size={18} /></span>
          <div className="se-pair__side">
            <TextInput label={`Partner ${index + 1}`} maxLength={300} value={pair.right} onChange={(e) => set(index, { right: e.target.value })} />
            <Picture compact label={`Picture for partner ${index + 1}`} value={pair.rightImage} onChange={(image) => set(index, { rightImage: image ?? undefined })} />
          </div>
          <IconTool label={`Remove pair ${index + 1}`} icon="trash" danger disabled={pairs.length <= 2} onClick={() => write(pairs.filter((_, i) => i !== index))} />
        </div>
      ))}
      <Problem text={problems.items} />
      {pairs.length < LIMITS.pairs && <AddButton small onClick={() => write([...pairs, { left: '', right: '' }])}>Add a pair</AddButton>}
    </fieldset>
  );
}

function SortEditor({ card, onCard, Picture, problems }) {
  const groups = card.groups ?? [];
  const items = (card.cards ?? []).map((item) => ({ ...item, group: (card.answer ?? []).find((entry) => entry.card === item.id)?.group ?? groups[0]?.id ?? '' }));
  const write = (nextGroups, nextItems) => onCard({
    groups: nextGroups,
    cards: nextItems.map(({ id, text, image }) => ({ id, text, ...withImage(image) })),
    answer: nextItems.map((item) => ({ card: item.id, group: nextGroups.some((g) => g.id === item.group) ? item.group : nextGroups[0]?.id ?? '' })),
  });
  const setGroup = (index, patch) => write(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)), items);
  const setItem = (index, patch) => write(groups, items.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  return (
    <>
      <fieldset className="se-sub">
        <legend>Groups (2 or 3)</legend>
        {groups.map((group, index) => (
          <div className="se-row" key={group.id}>
            <div className="se-row__main">
              <TextInput label={`Group ${index + 1}`} maxLength={120} value={group.label} onChange={(e) => setGroup(index, { label: e.target.value })} />
              <Picture compact label={`Picture for group ${index + 1}`} value={group.image} onChange={(image) => setGroup(index, { image: image ?? undefined })} />
            </div>
            <IconTool label={`Remove group ${index + 1}`} icon="trash" danger disabled={groups.length <= 2} onClick={() => write(groups.filter((_, i) => i !== index), items)} />
          </div>
        ))}
        <Problem text={problems.groups} />
        {groups.length < LIMITS.groups && <AddButton small onClick={() => write([...groups, { id: newId('g'), label: '' }], items)}>Add a group</AddButton>}
      </fieldset>
      <fieldset className="se-sub">
        <legend>Items to sort (3 to 6)</legend>
        {items.map((item, index) => (
          <div className="se-row" key={item.id}>
            <div className="se-row__main se-row__main--two">
              <TextInput label={`Item ${index + 1}`} maxLength={300} value={item.text} onChange={(e) => setItem(index, { text: e.target.value })} />
              <SelectInput label="Goes in" value={item.group} options={groups.map((g, i) => ({ value: g.id, label: g.label || `Group ${i + 1}` }))} onChange={(e) => setItem(index, { group: e.target.value })} />
              <Picture compact label={`Picture for item ${index + 1}`} value={item.image} onChange={(image) => setItem(index, { image: image ?? undefined })} />
            </div>
            <IconTool label={`Remove item ${index + 1}`} icon="trash" danger disabled={items.length <= 3} onClick={() => write(groups, items.filter((_, i) => i !== index))} />
          </div>
        ))}
        <Problem text={problems.items} />
        {items.length < LIMITS.items && <AddButton small onClick={() => write(groups, [...items, { id: newId('c'), text: '', group: groups[0]?.id ?? '' }])}>Add an item</AddButton>}
      </fieldset>
    </>
  );
}

/** Steps typed in the right order; students see them mixed (stored one place down). */
function OrderEditor({ card, onCard, Picture, problems }) {
  const inOrder = (card.answer ?? []).map((id) => card.steps?.find((step) => step.id === id)).filter(Boolean);
  const write = (next) => onCard({
    steps: next.length > 1 ? [...next.slice(1), next[0]] : next,
    answer: next.map((step) => step.id),
  });
  const set = (index, patch) => write(inOrder.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  return (
    <fieldset className="se-sub">
      <legend>Steps in the right order (3 to 6)</legend>
      <p className="se-help">Type them first to last. Students see them mixed up.</p>
      {inOrder.map((step, index) => (
        <div className="se-row" key={step.id}>
          <span className="se-badge se-badge--soft" aria-hidden="true">{index + 1}</span>
          <div className="se-row__main">
            <TextInput label={`Step ${index + 1}`} maxLength={300} value={step.text} onChange={(e) => set(index, { text: e.target.value })} />
            <Picture compact label={`Picture for step ${index + 1}`} value={step.image} onChange={(image) => set(index, { image: image ?? undefined })} />
          </div>
          <span className="se-tools">
            <IconTool label={`Move step ${index + 1} up`} icon="arrow-up" disabled={index === 0} onClick={() => write(move(inOrder, index, -1))} />
            <IconTool label={`Move step ${index + 1} down`} icon="arrow-down" disabled={index === inOrder.length - 1} onClick={() => write(move(inOrder, index, 1))} />
            <IconTool label={`Remove step ${index + 1}`} icon="trash" danger disabled={inOrder.length <= 3} onClick={() => write(inOrder.filter((_, i) => i !== index))} />
          </span>
        </div>
      ))}
      <Problem text={problems.items} />
      {inOrder.length < LIMITS.steps && <AddButton small onClick={() => write([...inOrder, { id: newId('s'), text: '' }])}>Add a step</AddButton>}
    </fieldset>
  );
}

function FlipCardsEditor({ game, onGame, Picture, showErrors }) {
  const cards = game.flipCards ?? [];
  const write = (next) => onGame({ flipCards: next });
  const set = (index, patch) => write(cards.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  const missing = showErrors && cards.some((c) => (!c.front?.trim() && !c.frontImage) || (!c.back?.trim() && !c.backImage));
  return (
    <section className="se-item se-item--plain" aria-label="Flip cards">
      <header className="se-item__head"><strong>Flip cards</strong><span className="se-help">Study cards, not scored. Then add quick questions below: they give the XP.</span></header>
      {cards.map((card, index) => (
        <div className="se-pair" key={index}>
          <div className="se-pair__side">
            <TextInput label={`Front ${index + 1} (word)`} maxLength={120} value={card.front} onChange={(e) => set(index, { front: e.target.value })} />
            <Picture compact label={`Picture for front ${index + 1}`} value={card.frontImage} onChange={(image) => set(index, { frontImage: image ?? undefined })} />
          </div>
          <span className="se-pair__link" aria-hidden="true"><Icon name="refresh" size={18} /></span>
          <div className="se-pair__side">
            <TextInput label={`Back ${index + 1} (meaning)`} maxLength={300} value={card.back} onChange={(e) => set(index, { back: e.target.value })} />
            <Picture compact label={`Picture for back ${index + 1}`} value={card.backImage} onChange={(image) => set(index, { backImage: image ?? undefined })} />
          </div>
          <IconTool label={`Remove flip card ${index + 1}`} icon="trash" danger disabled={cards.length <= 2} onClick={() => write(cards.filter((_, i) => i !== index))} />
        </div>
      ))}
      {missing && <Problem text="Fill in both sides of every flip card (a word or a picture)." />}
      {cards.length < LIMITS.flips && <AddButton small onClick={() => write([...cards, { front: '', back: '' }])}>Add a flip card</AddButton>}
    </section>
  );
}

const promptLabel = (type) => (isBlank(type) ? 'Sentence (put ___ where the missing word goes)'
  : isTrueFalse(type) ? 'Sentence to judge' : type === 'farm-decision' ? 'The farm problem' : 'Question');
const reasonLabel = (type) => (type === 'case-choice' ? 'Reason (shown after a try)'
  : isTrueFalse(type) ? 'Why (shown after a try)' : 'Hint or reason (shown after a try)');
const pictureLabel = (type) => (type === 'farm-decision' ? 'Scenario photo (optional)' : isTrueFalse(type) ? 'Picture above the sentence (optional)' : 'Picture for the question (optional)');

/** One question in a tidy card: drag handle, number badge, tools, fields and their checks. */
function ItemCard({ card, index, count, type, onCard, onMove, onDuplicate, onRemove, Picture, showErrors, drag }) {
  const kind = KIND_OF[type];
  const problems = showErrors ? cardProblems(type, card) : {};
  return (
    <section
      className={`se-item${drag.over === index ? ' is-drop' : ''}`}
      aria-label={`Question ${index + 1}`}
      onDragOver={(event) => { if (drag.from !== null) { event.preventDefault(); drag.setOver(index); } }}
      onDrop={(event) => { event.preventDefault(); drag.drop(index); }}
    >
      <header className="se-item__head">
        <span
          className="se-grip"
          draggable
          role="img"
          aria-label={`Drag to move question ${index + 1}`}
          title="Drag to move"
          onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)); drag.start(index); }}
          onDragEnd={drag.end}
        >
          <Icon name="grip" size={18} />
        </span>
        <span className="se-badge">{index + 1}</span>
        <strong className="se-item__title">Question {index + 1}</strong>
        <span className="se-tools">
          <IconTool label={`Move question ${index + 1} up`} icon="arrow-up" disabled={index === 0} onClick={() => onMove(-1)} />
          <IconTool label={`Move question ${index + 1} down`} icon="arrow-down" disabled={index === count - 1} onClick={() => onMove(1)} />
          <IconTool label={`Duplicate question ${index + 1}`} icon="copy" disabled={count >= MAX_CARDS} onClick={onDuplicate} />
          <IconTool label={`Remove question ${index + 1}`} icon="trash" danger disabled={count <= 1} onClick={onRemove} />
        </span>
      </header>
      <div className="se-item__body">
        {kind === '' && <Picture label={pictureLabel(type)} value={card.image} onChange={(image) => onCard({ image: image ?? undefined })} />}
        <TextArea label={promptLabel(type)} rows={2} maxLength={1000} value={card.prompt ?? ''} error={problems.prompt} onChange={(e) => onCard({ prompt: e.target.value })} />
        {kind === 'match' && <PairsEditor card={card} onCard={onCard} Picture={Picture} problems={problems} />}
        {kind === 'sort' && <SortEditor card={card} onCard={onCard} Picture={Picture} problems={problems} />}
        {kind === 'order' && <OrderEditor card={card} onCard={onCard} Picture={Picture} problems={problems} />}
        {kind === '' && (isTrueFalse(type)
          ? <TrueFalseEditor card={card} onCard={onCard} problems={problems} />
          : <ChoicesEditor card={card} type={type} onCard={onCard} Picture={Picture} problems={problems} />)}
        <TextArea label={reasonLabel(type)} rows={2} maxLength={2000} value={card.explanation ?? ''} error={problems.explanation} onChange={(e) => onCard({ explanation: e.target.value })} />
        {card.answerEvidence && (
          <details className="se-source">
            <summary>From the lesson text{card.sourceAnchor ? `, "${card.sourceAnchor}"` : ''}</summary>
            <ul>{card.answerEvidence.split('\n').map((quote) => <li key={quote}>{quote}</li>)}</ul>
          </details>
        )}
      </div>
    </section>
  );
}

/**
 * Step 2: the items of the chosen practice type. Only changes the section in
 * the draft (the lesson editor saves it).
 */
export default function QuestionsStep({ stageKey, type, stage, onChange, missionLevels = [], Picture = PictureField, showErrors = false }) {
  const game = stage?.game ?? {};
  const cards = stage?.questions ?? [];
  const [from, setFrom] = useState(null);
  const [over, setOver] = useState(null);
  const listRef = useRef(null);
  const setGame = (patch) => onChange({ game: { ...game, ...patch } });
  const setCards = (next) => onChange({ questions: next });
  const setCard = (index, patch) => setCards(cards.map((card, i) => (i === index ? { ...card, ...patch } : card)));
  const drag = {
    from,
    over,
    setOver,
    start: setFrom,
    end: () => { setFrom(null); setOver(null); },
    drop: (to) => {
      if (from !== null && from !== to) setCards(move(cards, from, to - from));
      setFrom(null);
      setOver(null);
    },
  };
  const addCard = () => {
    setCards([...cards, newCard(type)]);
    // The new card's first field, once it is drawn.
    window.setTimeout(() => listRef.current?.querySelector('.se-item:last-of-type textarea')?.focus(), 0);
  };
  const isCase = stageKey === 'analysis' && !isThink(type);

  return (
    <div className="se-questions">
      <section className="se-item se-item--plain" aria-label="Title and instructions">
        <div className="se-grid-2">
          <TextInput label="Title (optional)" maxLength={120} value={game.title ?? ''} onChange={(e) => setGame({ title: e.target.value })} />
          <TextInput label="Short instructions (optional)" maxLength={500} placeholder="Tell students what to do." value={game.instructions ?? ''} onChange={(e) => setGame({ instructions: e.target.value })} />
        </div>
        {isCase && (
          <>
            <TextArea label="The short case" rows={4} maxLength={2000} placeholder="Mang Ben sees yellow leaves on his pechay..." value={game.caseText ?? ''}
              error={showErrors && !String(game.caseText ?? '').trim() ? 'Write the short case for students to read.' : undefined}
              onChange={(e) => setGame({ caseText: e.target.value })} />
            <Picture label="Case photo (optional)" value={game.caseImage} onChange={(image) => setGame({ caseImage: image ?? undefined })} />
          </>
        )}
        {isThink(type) && (
          <TextArea label="Question to think about" rows={3} maxLength={500} placeholder="What would you do first if this happened on your farm? Why?" value={game.thinkPrompt ?? ''}
            hint="Students write their thoughts. Nothing is scored or saved."
            error={showErrors && !String(game.thinkPrompt ?? '').trim() ? 'Write the question students think about.' : undefined}
            onChange={(e) => setGame({ thinkPrompt: e.target.value })} />
        )}
        {type === 'mission' && (
          <SelectInput label="Mission level it opens" value={stage?.missionLevelNumber ?? ''} onChange={(e) => onChange({ missionLevelNumber: e.target.value ? Number(e.target.value) : null })}
            options={[{ value: '', label: 'No level (questions only)' }, ...missionLevels.map((level) => ({ value: level.levelNumber, label: level.label }))]} />
        )}
      </section>

      {type === 'flip' && <FlipCardsEditor game={game} onGame={setGame} Picture={Picture} showErrors={showErrors} />}

      {!isThink(type) && (
        <>
          <div className="se-list-head">
            <h3>Questions</h3>
            <span className="se-count" aria-live="polite">{cards.length} {cards.length === 1 ? 'question' : 'questions'}</span>
          </div>
          {!cards.length && showErrors && <Problem text="Add at least one question." />}
          <div className="se-items" ref={listRef}>
            {cards.map((card, index) => (
              <ItemCard
                key={card.id}
                card={card}
                index={index}
                count={cards.length}
                type={type}
                Picture={Picture}
                showErrors={showErrors}
                drag={drag}
                onCard={(patch) => setCard(index, patch)}
                onMove={(by) => setCards(move(cards, index, by))}
                onDuplicate={() => setCards([...cards.slice(0, index + 1), { ...structuredClone(card), id: newId() }, ...cards.slice(index + 1)])}
                onRemove={() => setCards(cards.filter((_, i) => i !== index))}
              />
            ))}
          </div>
          {cards.length < MAX_CARDS
            ? <AddButton onClick={addCard}>Add question</AddButton>
            : <p className="se-help">A section has at most {MAX_CARDS} questions.</p>}
          {isCase && (
            <TextInput label="Think about it (optional, not scored)" maxLength={500} placeholder="What would you do first?" value={game.thinkPrompt ?? ''} onChange={(e) => setGame({ thinkPrompt: e.target.value })} />
          )}
        </>
      )}
    </div>
  );
}
