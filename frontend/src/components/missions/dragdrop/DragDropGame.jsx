/**
 * Module 4 — Drag-and-Drop game (Proposal Table 1, Fig 21), played like a
 * classic labelling activity on the same stage as the photo labelling
 * engine: a title screen, a how-to-play card, then the weed specimen in the
 * middle with a white label box beside each part, joined to it by an arrow,
 * and the word cards in a green tray at the bottom.
 *
 * The rules are unchanged: one Check (or the clock checks for you), right
 * boxes turn green and wrong ones red with the right answer shown, and the
 * answers sent are the placements that were checked: { placements: { [targetId]: labelId } }.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCountdown } from '../../../hooks/useCountdown.js';
import { formatClock } from '../../../utils/format.js';
import Icon from '../../common/Icon.jsx';
import WeedSpecimen from '../../illustrations/WeedSpecimen.jsx';
import LabelBoard from '../labelling/LabelBoard.jsx';
import { CartoonBackdrop, Celebration, HowToCard, IconStrip, StageDialog, TitleScreen } from '../labelling/LabelScreens.jsx';
import { useFitHeight, useFullscreen, useHowtoSkip } from '../labelling/labelHooks.js';
import { useMissionSound } from '../sound/MissionSound.jsx';
import '../labelling/labelling.css';

const TOAST_MS = 4200;

/** Boxes go on the side of the specimen their part is on; parts near the middle go to the emptier side. */
function boxesFor(targets) {
  const count = { left: 0, right: 0 };
  const sideOf = {};
  for (const t of [...targets].sort((a, b) => Math.abs(b.x - 50) - Math.abs(a.x - 50))) {
    const side = t.x < 45 ? 'left' : t.x > 55 ? 'right' : count.left <= count.right ? 'left' : 'right';
    sideOf[t.id] = side;
    count[side] += 1;
  }
  return targets.map((t) => ({ id: t.id, x: t.x, y: t.y, side: sideOf[t.id] }));
}

export default function DragDropGame({ mission, totalLevels, onComplete }) {
  const data = mission.scenarioData;
  const sound = useMissionSound();
  const [skipHowto, setSkipHowto] = useHowtoSkip();
  const [screen, setScreen] = useState('title');
  const [placements, setPlacements] = useState({}); // targetId → labelId
  const [selected, setSelected] = useState(null);
  const [checked, setChecked] = useState(null); // the placements that were checked
  const [armed, setArmed] = useState(false);
  const [message, setMessage] = useState(null);
  const [showClues, setShowClues] = useState(false);
  const rootRef = useRef(null);
  const sent = useRef(false);
  const full = useFullscreen(rootRef);
  const fit = useFitHeight(rootRef);

  const round = useMemo(() => ({ id: 'specimen', title: data.title, boxes: boxesFor(data.targets) }), [data]);
  const cards = useMemo(() => data.labels.map((l) => ({ id: l.id, text: l.text, hint: l.hint })), [data]);
  const verified = checked !== null;

  const placementsRef = useRef(placements);
  useEffect(() => {
    placementsRef.current = placements;
  }, [placements]);
  const remaining = useCountdown(data.timeLimitSeconds, {
    isRunning: screen === 'play' && !verified,
    onExpire: () => setChecked((c) => c ?? { ...placementsRef.current }),
  });

  const marks = verified ? Object.fromEntries(data.targets.map((t) => [t.id, checked[t.id] === t.correctLabelId])) : {};
  const correct = data.targets.filter((t) => checked?.[t.id] === t.correctLabelId).length;
  const perfect = verified && correct === data.targets.length;
  const labelText = Object.fromEntries(data.labels.map((l) => [l.id, l.text]));
  const reveal = verified ? Object.fromEntries(data.targets.filter((t) => checked[t.id] !== t.correctLabelId).map((t) => [t.id, { text: labelText[t.correctLabelId] }])) : null;

  // Checked by the player or by the clock: all right → a cheer, otherwise a gentle buzz.
  useEffect(() => {
    if (!verified) return;
    if (perfect) sound.victory();
    else {
      if (correct) sound.correct();
      window.setTimeout(() => sound.wrong(), correct ? 250 : 0);
    }
    setSelected(null);
    setMessage({ text: perfect ? 'Every label is right!' : remaining === 0 ? `Time's up: ${correct} of ${data.targets.length} right. The right answers are shown in amber.` : `${correct} of ${data.targets.length} right. The right answers are shown in amber.`, tone: perfect ? 'ok' : 'warn', at: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verified]);

  useEffect(() => {
    if (!message) return undefined;
    const t = window.setTimeout(() => setMessage(null), TOAST_MS);
    return () => window.clearTimeout(t);
  }, [message]);

  const check = () => {
    if (verified) return;
    const filled = Object.keys(placements).length;
    if (filled === 0) {
      setMessage({ text: 'Drag at least one label onto a box first.', tone: 'warn', at: Date.now() });
      sound.wrong();
      return;
    }
    const empty = data.targets.length - filled;
    if (empty > 0 && !armed) {
      setArmed(true);
      setMessage({ text: `${empty} ${empty === 1 ? 'box is' : 'boxes are'} still empty. Press Check again to check anyway (there is only one check).`, tone: 'warn', at: Date.now() });
      return;
    }
    setChecked({ ...placements });
  };

  const finish = () => {
    if (sent.current) return;
    sent.current = true;
    onComplete({ placements: checked });
  };

  const controls = !verified ? (
    <>
      <button type="button" className="lab-check" onClick={check}><Icon name="check" size={18} strokeWidth={3} /> Check</button>
      <button type="button" className="lab-sq" onClick={() => setShowClues(true)} aria-label="Clues for the labels" title="Clues"><Icon name="lightbulb" size={18} /></button>
    </>
  ) : (
    <button type="button" className="lab-check is-next" onClick={finish}><Icon name="trophy" size={18} /> Results</button>
  );

  const roundEnd = verified ? (
    <div className={`lab-roundend ${perfect ? 'is-solved' : ''}`}>
      <Icon name={perfect ? 'award' : 'check-circle'} size={20} />
      <span className="lab-roundend__text">{correct} of {data.targets.length} right</span>
    </div>
  ) : null;

  const clock = data.timeLimitSeconds ? (
    <span className={`lab-chip lab-chip--time ${remaining <= 10 && !verified ? 'is-low' : ''}`} role="timer" aria-label={`${remaining} seconds left`}>
      <Icon name="timer" size={14} /> {formatClock(remaining)}
    </span>
  ) : null;

  return (
    <div
      ref={rootRef}
      className={`lab-game lab-game--${screen} ${full.pseudoFull ? 'is-pseudo-full' : ''} ${full.isFull ? 'is-full' : ''}`}
      style={fit ? { '--lab-fit': `${fit}px` } : undefined}
    >
      <CartoonBackdrop />
      {screen === 'title' && (
        <TitleScreen
          name={data.title}
          meta={`${data.specimen.commonName} · ${data.targets.length} labels${data.timeLimitSeconds ? ` · ${formatClock(data.timeLimitSeconds)}` : ''}`}
          onGo={() => { sound.start?.(); setScreen(skipHowto ? 'play' : 'howto'); }}
        />
      )}

      {screen === 'howto' && (
        <HowToCard
          skip={skipHowto}
          setSkip={setSkipHowto}
          lines={[
            'Or tap a label, then tap a box. Drop a label on a filled box to swap them.',
            'Press Check once when you are done: right labels turn green, wrong ones red.',
            ...(data.timeLimitSeconds ? [`Watch the clock: after ${formatClock(data.timeLimitSeconds)} your labels are checked.`] : []),
          ]}
          onPlay={() => { sound.click?.(); setScreen('play'); }}
        />
      )}

      {screen === 'play' && (
        <section className="lab-play" aria-labelledby="dd-title">
          <header className="lab-top">
            <h3 id="dd-title" className="lab-top__title">{data.specimen.commonName} <em>({data.specimen.scientificName})</em></h3>
            {data.instructions && <p className="lab-top__intro">{data.instructions}</p>}
            <div className="lab-top__chips">
              {clock}
              <span className="lab-chip lab-chip--count" aria-label={`Level ${mission.levelNumber} of ${totalLevels}`}>Level {mission.levelNumber} of {totalLevels}</span>
            </div>
          </header>

          <LabelBoard
            round={round}
            cards={cards}
            placements={verified ? checked : placements}
            onPlace={(next) => { setPlacements(next); setArmed(false); }}
            marks={marks}
            locked={verified}
            reveal={reveal}
            hintBox={null}
            selected={selected}
            setSelected={setSelected}
            sound={sound}
            picture={{ node: <WeedSpecimen imageKey={data.specimen.imageKey} />, aspect: 1, alt: `${data.specimen.commonName} specimen` }}
            controls={controls}
            tools={<IconStrip sound={sound} full={full} />}
            trayContent={roundEnd}
            overlay={(
              <>
                {message && <p key={message.at} className={`lab-toast is-${message.tone}`} role="status">{message.text}</p>}
                {perfect && <Celebration text="Perfect!" />}
                {showClues && (
                  <StageDialog title="Clues" onClose={() => setShowClues(false)}>
                    <ul className="lab-facts">
                      {data.labels.map((l) => (
                        <li key={l.id}><Icon name="sprout" size={16} /><span><strong>{l.text}</strong>: {l.hint}</span></li>
                      ))}
                    </ul>
                  </StageDialog>
                )}
              </>
            )}
          />
        </section>
      )}
    </div>
  );
}
