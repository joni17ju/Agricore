import { useMemo, useState } from 'react';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import { SelectInput, TextArea, TextInput } from '../../common/Form.jsx';
import { ConfirmDialog } from '../../common/Modal.jsx';
import {
  ATTEMPTS, GAME_TYPES, KIND_OF, MAX_CARDS, STEP_XP, cardsFit, gameInfo, gameProblems, isBlank, isTrueFalse, newCard, newGame, newId,
} from '../../../constants/fourAGames.js';
import { FOUR_A_STAGES } from '../../../constants/fourAs.js';
import { FourAQuestionsEditor } from '../../common/lesson/FourAInteraction.jsx';
import GamePreview from './GamePreview.jsx';
import './gameEditor.css';

const LIMITS = { options: 4, pairs: 4, groups: 3, items: 6, steps: 6, flips: 8 };

/** Small list tools: move up, move down, duplicate, remove. */
const move = (list, index, by) => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(Math.max(0, Math.min(next.length, index + by)), 0, item);
  return next;
};

function RowTools({ index, count, onMove, onDuplicate, onRemove, what, min = 0 }) {
  return (
    <span className="ge-tools">
      <button type="button" className="ge-icon" aria-label={`Move ${what} ${index + 1} up`} disabled={index === 0} onClick={() => onMove(-1)}><Icon name="arrow-up" size={16} /></button>
      <button type="button" className="ge-icon" aria-label={`Move ${what} ${index + 1} down`} disabled={index === count - 1} onClick={() => onMove(1)}><Icon name="arrow-down" size={16} /></button>
      {onDuplicate && <button type="button" className="ge-icon" aria-label={`Duplicate ${what} ${index + 1}`} onClick={onDuplicate}><Icon name="copy" size={16} /></button>}
      <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove ${what} ${index + 1}`} disabled={count <= min} onClick={onRemove}><Icon name="trash" size={16} /></button>
    </span>
  );
}

/** The practice type picker: one card per type with its icon and a one line description. */
function Gallery({ stageKey, value, onPick }) {
  return (
    <div className="ge-gallery" role="list" aria-label="Practice types">
      {GAME_TYPES[stageKey].map((type) => (
        <button key={type.key} type="button" role="listitem" className={`ge-gallery__card${value === type.key ? ' is-on' : ''}`} aria-pressed={value === type.key} onClick={() => onPick(type.key)}>
          <span className="ge-gallery__icon" aria-hidden="true"><Icon name={type.icon} size={22} /></span>
          <span className="ge-gallery__label">{type.label}</span>
          <span className="ge-gallery__text">{type.text}</span>
        </button>
      ))}
    </div>
  );
}

/** Choices of a plain card (multiple choice, fill in the blank, farm decision). */
function ChoicesEditor({ card, gameType, onCard }) {
  const options = card.options ?? [];
  const setOption = (index, patch) => onCard({ options: options.map((option, i) => (i === index ? { ...option, ...patch } : option)) });
  const farm = gameType === 'farm-decision';
  return (
    <fieldset className="ge-sub">
      <legend>{farm ? 'Actions to choose from' : isBlank(gameType) ? 'Words to choose from' : 'Choices'}</legend>
      {options.map((option, index) => (
        <div className="ge-choice" key={option.id}>
          <div className="ge-choice__main">
            <TextInput label={`${farm ? 'Action' : 'Choice'} ${index + 1}`} maxLength={500} value={option.text} onChange={(e) => setOption(index, { text: e.target.value })} />
            {farm && <TextInput label="What students read after picking it" maxLength={300} value={option.feedback ?? ''} onChange={(e) => setOption(index, { feedback: e.target.value })} />}
          </div>
          <label className="ge-check">
            <input type="radio" name={`right-${card.id}`} checked={card.correctOptionId === option.id} onChange={() => onCard({ correctOptionId: option.id })} />
            {farm ? 'Best action' : 'Right answer'}
          </label>
          <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove choice ${index + 1}`} disabled={options.length <= 2} onClick={() => onCard({ options: options.filter((_, i) => i !== index), correctOptionId: card.correctOptionId === option.id ? '' : card.correctOptionId })}><Icon name="trash" size={16} /></button>
        </div>
      ))}
      {options.length < LIMITS.options && (
        <Button size="sm" variant="secondary" icon="plus" onClick={() => onCard({ options: [...options, { id: newId('o'), text: '', ...(farm ? { feedback: '' } : {}) }] })}>Add a choice</Button>
      )}
    </fieldset>
  );
}

function TrueFalseEditor({ card, onCard }) {
  return (
    <div className="ge-seg" role="radiogroup" aria-label="Right answer">
      <span className="ge-seg__label">Right answer</span>
      {['true', 'false'].map((id) => (
        <button key={id} type="button" role="radio" aria-checked={card.correctOptionId === id} className={card.correctOptionId === id ? 'is-on' : ''} onClick={() => onCard({ correctOptionId: id })}>
          {id === 'true' ? 'True' : 'False'}
        </button>
      ))}
    </div>
  );
}

/** Match pairs: each word with its partner (the editor keeps the answer; students get the partners shuffled). */
function PairsEditor({ card, onCard }) {
  const pairs = (card.answer ?? []).map((pair) => ({
    left: card.left?.find((item) => item.id === pair.left)?.text ?? '',
    right: card.right?.find((item) => item.id === pair.right)?.text ?? '',
  }));
  const write = (next) => onCard({
    left: next.map((pair, i) => ({ id: `l${i + 1}`, text: pair.left })),
    right: next.map((pair, i) => ({ id: `r${i + 1}`, text: pair.right })),
    answer: next.map((_, i) => ({ left: `l${i + 1}`, right: `r${i + 1}` })),
  });
  return (
    <fieldset className="ge-sub">
      <legend>Pairs (2 to 4)</legend>
      {pairs.map((pair, index) => (
        <div className="ge-pair" key={index}>
          <TextInput label={`Word ${index + 1}`} maxLength={300} value={pair.left} onChange={(e) => write(pairs.map((p, i) => (i === index ? { ...p, left: e.target.value } : p)))} />
          <Icon name="arrow-right" size={18} />
          <TextInput label={`Partner ${index + 1}`} maxLength={300} value={pair.right} onChange={(e) => write(pairs.map((p, i) => (i === index ? { ...p, right: e.target.value } : p)))} />
          <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove pair ${index + 1}`} disabled={pairs.length <= 2} onClick={() => write(pairs.filter((_, i) => i !== index))}><Icon name="trash" size={16} /></button>
        </div>
      ))}
      {pairs.length < LIMITS.pairs && <Button size="sm" variant="secondary" icon="plus" onClick={() => write([...pairs, { left: '', right: '' }])}>Add a pair</Button>}
    </fieldset>
  );
}

function SortEditor({ card, onCard }) {
  const groups = card.groups ?? [];
  const items = (card.cards ?? []).map((item) => ({ ...item, group: (card.answer ?? []).find((entry) => entry.card === item.id)?.group ?? groups[0]?.id ?? '' }));
  const write = (nextGroups, nextItems) => onCard({
    groups: nextGroups,
    cards: nextItems.map(({ id, text }) => ({ id, text })),
    answer: nextItems.map((item) => ({ card: item.id, group: nextGroups.some((g) => g.id === item.group) ? item.group : nextGroups[0]?.id ?? '' })),
  });
  return (
    <>
      <fieldset className="ge-sub">
        <legend>Groups (2 or 3)</legend>
        {groups.map((group, index) => (
          <div className="ge-row" key={group.id}>
            <TextInput label={`Group ${index + 1}`} maxLength={120} value={group.label} onChange={(e) => write(groups.map((g, i) => (i === index ? { ...g, label: e.target.value } : g)), items)} />
            <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove group ${index + 1}`} disabled={groups.length <= 2} onClick={() => write(groups.filter((_, i) => i !== index), items)}><Icon name="trash" size={16} /></button>
          </div>
        ))}
        {groups.length < LIMITS.groups && <Button size="sm" variant="secondary" icon="plus" onClick={() => write([...groups, { id: newId('g'), label: '' }], items)}>Add a group</Button>}
      </fieldset>
      <fieldset className="ge-sub">
        <legend>Items to sort (3 to 6)</legend>
        {items.map((item, index) => (
          <div className="ge-row ge-row--item" key={item.id}>
            <TextInput label={`Item ${index + 1}`} maxLength={300} value={item.text} onChange={(e) => write(groups, items.map((it, i) => (i === index ? { ...it, text: e.target.value } : it)))} />
            <SelectInput label="Goes in" value={item.group} options={groups.map((g, i) => ({ value: g.id, label: g.label || `Group ${i + 1}` }))} onChange={(e) => write(groups, items.map((it, i) => (i === index ? { ...it, group: e.target.value } : it)))} />
            <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove item ${index + 1}`} disabled={items.length <= 3} onClick={() => write(groups, items.filter((_, i) => i !== index))}><Icon name="trash" size={16} /></button>
          </div>
        ))}
        {items.length < LIMITS.items && <Button size="sm" variant="secondary" icon="plus" onClick={() => write(groups, [...items, { id: newId('c'), text: '', group: groups[0]?.id ?? '' }])}>Add an item</Button>}
      </fieldset>
    </>
  );
}

/** Steps typed in the right order; students see them mixed (stored one place down). */
function OrderEditor({ card, onCard }) {
  const inOrder = (card.answer ?? []).map((id) => card.steps?.find((step) => step.id === id)).filter(Boolean);
  const write = (next) => onCard({
    steps: next.length > 1 ? [...next.slice(1), next[0]] : next,
    answer: next.map((step) => step.id),
  });
  return (
    <fieldset className="ge-sub">
      <legend>Steps in the right order (3 to 6)</legend>
      <p className="ge-note">Type them first to last. Students see them mixed up.</p>
      {inOrder.map((step, index) => (
        <div className="ge-row" key={step.id}>
          <span className="ge-num" aria-hidden="true">{index + 1}</span>
          <TextInput label={`Step ${index + 1}`} maxLength={300} value={step.text} onChange={(e) => write(inOrder.map((s, i) => (i === index ? { ...s, text: e.target.value } : s)))} />
          <RowTools what="step" index={index} count={inOrder.length} min={3} onMove={(by) => write(move(inOrder, index, by))} onRemove={() => write(inOrder.filter((_, i) => i !== index))} />
        </div>
      ))}
      {inOrder.length < LIMITS.steps && <Button size="sm" variant="secondary" icon="plus" onClick={() => write([...inOrder, { id: newId('s'), text: '' }])}>Add a step</Button>}
    </fieldset>
  );
}

function FlipCardsEditor({ game, onGame }) {
  const cards = game.flipCards ?? [];
  const write = (next) => onGame({ flipCards: next });
  return (
    <fieldset className="ge-sub">
      <legend>Flip cards (study, not scored)</legend>
      {cards.map((card, index) => (
        <div className="ge-pair" key={index}>
          <TextInput label={`Word ${index + 1}`} maxLength={120} value={card.front} onChange={(e) => write(cards.map((c, i) => (i === index ? { ...c, front: e.target.value } : c)))} />
          <TextInput label={`Meaning ${index + 1}`} maxLength={300} value={card.back} onChange={(e) => write(cards.map((c, i) => (i === index ? { ...c, back: e.target.value } : c)))} />
          <button type="button" className="ge-icon ge-icon--danger" aria-label={`Remove flip card ${index + 1}`} disabled={cards.length <= 2} onClick={() => write(cards.filter((_, i) => i !== index))}><Icon name="trash" size={16} /></button>
        </div>
      ))}
      {cards.length < LIMITS.flips && <Button size="sm" variant="secondary" icon="plus" onClick={() => write([...cards, { front: '', back: '' }])}>Add a flip card</Button>}
      <p className="ge-note">Then add quick questions below: they give the XP.</p>
    </fieldset>
  );
}

function PicturePicker({ label, value, images, onChange, onUpload }) {
  return (
    <div className="ge-picture">
      <SelectInput label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}
        options={[{ value: '', label: 'No picture' }, ...images.map((image) => ({ value: image.assetId, label: image.title || image.caption || 'Lesson picture' }))]} />
      {onUpload && <Button size="sm" variant="secondary" icon="upload" onClick={onUpload}>Upload a picture</Button>}
    </div>
  );
}

const promptLabel = (type) => (isBlank(type) ? 'Sentence (put ___ where the missing word goes)'
  : isTrueFalse(type) ? 'Sentence to judge' : type === 'farm-decision' ? 'The farm problem' : 'Question or task');
const reasonLabel = (type) => (type === 'case-choice' ? 'Reason (shown after a try)'
  : isTrueFalse(type) ? 'Why (shown after a try)' : 'Hint or reason (shown after a try)');

function CardEditor({ card, index, count, gameType, images, onCard, onMove, onDuplicate, onRemove, onUpload }) {
  const kind = KIND_OF[gameType];
  return (
    <section className="ge-card" aria-label={`Card ${index + 1}`}>
      <header className="ge-card__head">
        <strong>Card {index + 1}</strong>
        <RowTools what="card" index={index} count={count} min={1} onMove={onMove} onDuplicate={count < MAX_CARDS ? onDuplicate : null} onRemove={onRemove} />
      </header>
      <TextArea label={promptLabel(gameType)} rows={2} maxLength={1000} value={card.prompt ?? ''} onChange={(e) => onCard({ prompt: e.target.value })} />
      {kind === '' && !isTrueFalse(gameType) && (
        <PicturePicker label="Picture (optional)" value={card.picture?.assetId} images={images} onUpload={onUpload}
          onChange={(assetId) => onCard({ picture: assetId ? { assetId } : undefined })} />
      )}
      {kind === 'match' && <PairsEditor card={card} onCard={onCard} />}
      {kind === 'sort' && <SortEditor card={card} onCard={onCard} />}
      {kind === 'order' && <OrderEditor card={card} onCard={onCard} />}
      {kind === '' && (isTrueFalse(gameType) ? <TrueFalseEditor card={card} onCard={onCard} /> : <ChoicesEditor card={card} gameType={gameType} onCard={onCard} />)}
      <TextArea label={reasonLabel(gameType)} rows={2} maxLength={2000} value={card.explanation ?? ''} onChange={(e) => onCard({ explanation: e.target.value })} />
    </section>
  );
}

function SettingsPanel({ stageKey, game, onGame }) {
  const settings = game.settings ?? {};
  const set = (patch) => onGame({ settings: { ...settings, ...patch } });
  return (
    <div className="ge-panel__body">
      <div className="ge-seg" role="radiogroup" aria-label="Attempts counted">
        <span className="ge-seg__label">Attempts counted</span>
        {ATTEMPTS.map((choice) => (
          <button key={choice.value} type="button" role="radio" aria-checked={(settings.attempts ?? 0) === choice.value} className={(settings.attempts ?? 0) === choice.value ? 'is-on' : ''} onClick={() => set({ attempts: choice.value })}>{choice.label}</button>
        ))}
      </div>
      <p className="ge-note">Students see their try number. They can keep trying, so nobody is stuck.</p>
      <label className="ge-switch"><input type="checkbox" checked={settings.shuffle === true} onChange={(e) => set({ shuffle: e.target.checked })} /> Shuffle the choices</label>
      <label className="ge-switch"><input type="checkbox" checked={settings.hints !== false} onChange={(e) => set({ hints: e.target.checked })} /> Show hints after a wrong try</label>
      <TextInput label="Message when right" placeholder="Correct! Nice work." maxLength={200} value={settings.feedbackCorrect ?? ''} onChange={(e) => set({ feedbackCorrect: e.target.value })} />
      <TextInput label="Message when wrong" placeholder="Not quite. Here is a hint." maxLength={200} value={settings.feedbackRetry ?? ''} onChange={(e) => set({ feedbackRetry: e.target.value })} />
      <div className="ge-xp" role="note">
        <p><Icon name="lock" size={16} /> Worth {STEP_XP[stageKey]} XP, set by the system.</p>
        <p><Icon name="lock" size={16} /> A lesson gives at most 40 XP, with a 10 XP finish bonus. The editor cannot change this.</p>
      </div>
    </div>
  );
}

/**
 * The practice editor of one 4 A's section (Activity, Analysis or Application):
 * Content and Settings on the left, a live preview of the student view on the
 * right (Edit and Preview tabs on phones). It only changes the section in the
 * draft; saving and publishing stay with the lesson editor.
 */
export const GAMES_LOCKED_NOTE = "Ask the program head for the permission to edit 4 A's practice types and settings.";
export const CONTENT_LOCKED_NOTE = "Ask the program head for the permission to edit lesson content.";

/**
 * canGames: pick the practice type and use the Settings tab (permission content.games).
 * canContent: the items, texts and pictures (permission content.edit).
 * A locked part stays visible, with a note. The server checks the same keys.
 */
export default function GameEditor({ stageKey, stage, onChange, mediaAssets = [], missionLevels = [], onUpload = null, canGames = true, canContent = true }) {
  const [panel, setPanel] = useState('content');
  const [phoneView, setPhoneView] = useState('edit');
  const [device, setDevice] = useState('desktop');
  const [picking, setPicking] = useState(false);
  const [pending, setPending] = useState(null);
  const game = stage?.game ?? null;
  const cards = stage?.questions ?? [];
  const images = useMemo(() => mediaAssets.filter((asset) => asset.type === 'image' && asset.url), [mediaAssets]);
  const problems = gameProblems(stageKey, stage);
  const stageLabel = FOUR_A_STAGES.find((item) => item.key === stageKey)?.label ?? stageKey;

  const setGame = (patch) => onChange({ game: { ...game, ...patch } });
  const setCards = (next) => onChange({ questions: next });
  const setCard = (index, patch) => setCards(cards.map((card, i) => (i === index ? { ...card, ...patch } : card)));

  const pick = (type) => {
    setPicking(false);
    if (game?.gameType === type) return;
    if (cardsFit(type, cards)) onChange({ game: newGame(stageKey, type, game) });
    else if (cards.some((card) => String(card.prompt ?? '').trim())) setPending(type);
    else onChange({ game: newGame(stageKey, type, game), questions: [newCard(type)] });
  };
  const confirmPick = () => {
    onChange({ game: newGame(stageKey, pending, game), questions: [newCard(pending)] });
    setPending(null);
  };

  const info = game ? gameInfo(stageKey, game.gameType) : null;
  const pendingInfo = pending ? gameInfo(stageKey, pending) : null;

  return (
    <div className="game-editor-wrap">
    <div className="game-editor" data-view={phoneView}>
      <div className="ge-phone-tabs" role="group" aria-label="Practice editor view">
        <button type="button" className={phoneView === 'edit' ? 'is-on' : ''} aria-pressed={phoneView === 'edit'} onClick={() => setPhoneView('edit')}><Icon name="edit" size={16} /> Edit</button>
        <button type="button" className={phoneView === 'preview' ? 'is-on' : ''} aria-pressed={phoneView === 'preview'} onClick={() => setPhoneView('preview')}><Icon name="eye" size={16} /> Preview</button>
      </div>

      <div className="ge-panel">
        <div className="ge-panel__tabs" role="tablist" aria-label={`${stageLabel} practice`}>
          <button type="button" role="tab" aria-selected={panel === 'content'} className={panel === 'content' ? 'is-on' : ''} onClick={() => setPanel('content')}>Content</button>
          <button type="button" role="tab" aria-selected={panel === 'settings'} className={panel === 'settings' ? 'is-on' : ''} disabled={!game} onClick={() => setPanel('settings')}>Settings</button>
        </div>

        {panel === 'settings' && game ? (
          <>
            {!canGames && <p className="ge-lock" role="note"><Icon name="lock" size={16} /> {GAMES_LOCKED_NOTE}</p>}
            <fieldset disabled={!canGames} className="ge-fieldset"><SettingsPanel stageKey={stageKey} game={game} onGame={setGame} /></fieldset>
          </>
        ) : (
          <div className="ge-panel__body">
            {!game || picking ? (
              <>
                <p className="ge-lead">{game ? 'Pick another practice type.' : `Pick a practice type for ${stageLabel}.`}</p>
                {!canGames && <p className="ge-lock" role="note"><Icon name="lock" size={16} /> {GAMES_LOCKED_NOTE}</p>}
                <fieldset disabled={!canGames} className="ge-fieldset"><Gallery stageKey={stageKey} value={game?.gameType} onPick={pick} /></fieldset>
                {game && <Button size="sm" variant="ghost" onClick={() => setPicking(false)}>Keep {info?.label}</Button>}
                {!game && cards.length > 0 && (
                  <details className="ge-old">
                    <summary>Or keep the current cards (older editor)</summary>
                    <FourAQuestionsEditor stageKey={stageKey} questions={cards} missionLevelNumber={stage?.missionLevelNumber ?? null} onChange={setCards} />
                  </details>
                )}
              </>
            ) : (
              <>
                <div className="ge-type">
                  <span className="ge-gallery__icon" aria-hidden="true"><Icon name={info?.icon ?? 'layers'} size={20} /></span>
                  <span><strong>{info?.label}</strong><small>{info?.text}</small></span>
                  <Button size="sm" variant="secondary" disabled={!canGames} onClick={() => setPicking(true)}>Change</Button>
                </div>
                {!canGames && <p className="ge-lock" role="note"><Icon name="lock" size={16} /> {GAMES_LOCKED_NOTE}</p>}
                {!canContent && <p className="ge-lock" role="note"><Icon name="lock" size={16} /> {CONTENT_LOCKED_NOTE}</p>}
                <fieldset disabled={!canContent} className="ge-fieldset">
                <TextInput label="Title" placeholder={info?.label} maxLength={120} value={game.title ?? ''} onChange={(e) => setGame({ title: e.target.value })} />
                <TextArea label="Short instructions" rows={2} maxLength={500} placeholder="Tell students what to do." value={game.instructions ?? ''} onChange={(e) => setGame({ instructions: e.target.value })} />
                {stageKey === 'analysis' && (
                  <>
                    <TextArea label="The short case" rows={4} maxLength={2000} placeholder="Mang Ben sees yellow leaves on his pechay..." value={game.caseText ?? ''} onChange={(e) => setGame({ caseText: e.target.value })} />
                    <PicturePicker label="Case photo (optional)" value={game.casePicture?.assetId} images={images} onUpload={onUpload}
                      onChange={(assetId) => setGame({ casePicture: assetId ? { assetId } : undefined })} />
                  </>
                )}
                {game.gameType === 'flip' && <FlipCardsEditor game={game} onGame={setGame} />}
                {game.gameType === 'mission' && (
                  <SelectInput label="Mission level it opens" value={stage?.missionLevelNumber ?? ''} onChange={(e) => onChange({ missionLevelNumber: e.target.value ? Number(e.target.value) : null })}
                    options={[{ value: '', label: 'No level (questions only)' }, ...missionLevels.map((level) => ({ value: level.levelNumber, label: level.label }))]} />
                )}
                <div className="ge-cards">
                  {cards.map((card, index) => (
                    <CardEditor
                      key={card.id}
                      card={card}
                      index={index}
                      count={cards.length}
                      gameType={game.gameType}
                      images={images}
                      onUpload={onUpload}
                      onCard={(patch) => setCard(index, patch)}
                      onMove={(by) => setCards(move(cards, index, by))}
                      onDuplicate={() => setCards([...cards.slice(0, index + 1), { ...JSON.parse(JSON.stringify(card)), id: newId() }, ...cards.slice(index + 1)])}
                      onRemove={() => setCards(cards.filter((_, i) => i !== index))}
                    />
                  ))}
                  {cards.length < MAX_CARDS && <Button variant="secondary" icon="plus" onClick={() => setCards([...cards, newCard(game.gameType)])}>Add a card</Button>}
                </div>
                {stageKey === 'analysis' && (
                  <TextInput label="Think about it (optional, not scored)" maxLength={500} placeholder="What would you do first?" value={game.thinkPrompt ?? ''} onChange={(e) => setGame({ thinkPrompt: e.target.value })} />
                )}
                </fieldset>
                {problems.length > 0 ? (
                  <div className="ge-problems" role="status">
                    <p><Icon name="alert" size={16} /> To publish, fix these:</p>
                    <ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
                  </div>
                ) : <p className="ge-ready" role="status"><Icon name="check-circle" size={16} /> This practice is ready.</p>}
              </>
            )}
          </div>
        )}
      </div>

      <div className="ge-preview">
        <div className="ge-preview__bar">
          <span className="ge-preview__title"><Icon name="eye" size={16} /> Live preview</span>
          <div className="ge-seg ge-seg--small" role="radiogroup" aria-label="Preview size">
            <button type="button" role="radio" aria-checked={device === 'desktop'} className={device === 'desktop' ? 'is-on' : ''} onClick={() => setDevice('desktop')}>Desktop</button>
            <button type="button" role="radio" aria-checked={device === 'phone'} className={device === 'phone' ? 'is-on' : ''} onClick={() => setDevice('phone')}>Phone</button>
          </div>
        </div>
        <GamePreview stageKey={stageKey} stage={stage} mediaAssets={mediaAssets} device={device} />
      </div>

      <ConfirmDialog
        isOpen={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={confirmPick}
        title={`Change to ${pendingInfo?.label ?? 'this practice type'}?`}
        message={`Your ${cards.length} card(s) do not fit this practice type. They are replaced by one new card.`}
        confirmLabel="Change the practice type"
      />
    </div>
    </div>
  );
}
