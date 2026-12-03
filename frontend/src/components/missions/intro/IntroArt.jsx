import { Suspense, lazy } from 'react';
import FarmScene from '../../illustrations/FarmScene.jsx';
import GuideCharacter from '../../illustrations/GuideCharacter.jsx';
import LeafSpecimen from '../../illustrations/LeafSpecimen.jsx';
import PestIllustration from '../../illustrations/PestIllustration.jsx';
import WeedSpecimen from '../../illustrations/WeedSpecimen.jsx';
import FarmPreview from '../ipmfarm/FarmPreview.jsx';
import { Greenhouse, LeafSpecimen as ClinicLeaf, PottedPlant } from '../clinic/clinicArt.jsx';
import Icon from '../../common/Icon.jsx';
import LiveFrame from './live/LiveFrame.jsx';

/*
 * The picture at the top of a mission intro, drawn from each game's own
 * original art (SVG illustrations, or the farm's pixel art), never from
 * image files or 3D code. Everything here is vector or a canvas drawn at the
 * screen's pixel density, so it stays sharp at any size.
 */

/** Module 1: the farm scene, the guide, and three decision cards fanned out. */
function DecisionArt({ sceneKey }) {
  return (
    <div className="mi-art mi-art--decision">
      <FarmScene sceneKey={sceneKey} className="mi-art__fill" />
      <div className="mi-art__guide"><GuideCharacter mood="happy" size={120} /></div>
      <div className="mi-art__cards" aria-hidden="true">
        {['A', 'B', 'C'].map((c, i) => (
          <span key={c} className="mi-art__card" style={{ '--i': i }}>
            <b>{c}</b>
            <i /><i /><i />
          </span>
        ))}
      </div>
    </div>
  );
}

/** Module 2: the leaf, with the round scope showing a magnified spot and red marks on the symptoms. */
function LeafArt({ specimenKey, spots = [] }) {
  const list = spots.length ? spots : [{ id: 'a', x: 42, y: 45, radius: 6 }, { id: 'b', x: 62, y: 60, radius: 6 }];
  const focus = list[0];
  const zoom = 2.6;
  return (
    <div className="mi-art mi-art--leaf">
      <LeafSpecimen specimenKey={specimenKey} spots={list} className="mi-art__fill" />
      {list.slice(1).map((s) => (
        <span key={s.id} className="mi-art__mark" style={{ left: `${s.x}%`, top: `${s.y}%` }} aria-hidden="true" />
      ))}
      <div className="mi-art__scope" style={{ left: `${Math.min(78, Math.max(22, focus.x + 14))}%`, top: `${Math.min(70, Math.max(30, focus.y - 8))}%` }} aria-hidden="true">
        <div className="mi-art__scope-in" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, left: `${50 - focus.x * zoom}%`, top: `${50 - focus.y * zoom}%` }}>
          <LeafSpecimen specimenKey={specimenKey} spots={list} className="mi-art__fill" />
        </div>
        <span className="mi-art__mark is-big" />
      </div>
    </div>
  );
}

/** Module 3: a grid of cards, some face up with pests and natural enemies, joined by match lines. */
function MatchingArt({ pests = [] }) {
  const faces = [pests[0] ?? 'rhinoceros-beetle', 'ladybug', pests[1] ?? 'planthopper', pests[2] ?? 'stem-borer'];
  const cells = [faces[0], null, faces[1], faces[2], null, faces[3]];
  return (
    <div className="mi-art mi-art--matching">
      <svg className="mi-art__lines" viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M60 60 C 110 60, 190 60, 240 60" />
        <path d="M60 140 C 120 100, 180 100, 240 140" />
      </svg>
      <div className="mi-art__grid" aria-hidden="true">
        {cells.map((k, i) => (
          <span key={i} className={`mi-art__tile ${k ? 'is-up' : ''}`}>
            {k ? <PestIllustration imageKey={k} size={64} label="" /> : <span className="mi-art__back" />}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Module 4: the cartoon stage, the weed drawing (or the round's photo), label boxes with arrows, the green tray. */
function LabellingArt({ art, image, boxes = [] }) {
  const list = (boxes.length ? boxes : [{ id: 'a', x: 35, y: 30, side: 'left' }, { id: 'b', x: 65, y: 45, side: 'right' }, { id: 'c', x: 40, y: 75, side: 'left' }]).slice(0, 4);
  // Boxes stack on their side in the order of their points, so the arrows never cross.
  const isLeft = (b) => b.side === 'left' || (b.side !== 'right' && b.x < 50);
  const rows = {};
  for (const side of [true, false]) {
    const mine = list.filter((b) => isLeft(b) === side).sort((u, v) => u.y - v.y);
    mine.forEach((b, i) => { rows[b.id] = { left: side, top: mine.length === 1 ? 70 : 34 + (i * 72) / Math.max(1, mine.length - 1) }; });
  }
  return (
    <div className="mi-art mi-art--label">
      <svg className="mi-art__fill" viewBox="0 0 300 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <rect width="300" height="200" fill="#dff2fb" />
        <circle cx="262" cy="30" r="16" fill="#ffe38a" />
        <path d="M0 150 Q60 128 120 146 T240 140 T300 142 V200 H0 Z" fill="#c8e7b0" />
        <path d="M0 170 Q80 156 160 168 T300 166 V200 H0 Z" fill="#a9d88d" />
      </svg>
      <div className="mi-art__photo">
        {image && !art ? <img src={image} alt="" draggable={false} /> : <WeedSpecimen imageKey={art ?? 'goosegrass'} />}
      </div>
      <svg className="mi-art__arrows" viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true">
        {list.map((b) => {
          const r = rows[b.id];
          return <line key={b.id} x1={r.left ? 64 : 236} y1={r.top} x2={105 + (b.x / 100) * 90} y2={22 + (b.y / 100) * 120} />;
        })}
      </svg>
      {list.map((b) => {
        const r = rows[b.id];
        return <span key={b.id} className={`mi-art__box ${r.left ? 'is-left' : 'is-right'}`} style={{ top: `${r.top / 2}%` }} aria-hidden="true" />;
      })}
      <div className="mi-art__tray" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
}

/** Module 2: the Plant Clinic greenhouse, with the zoom scope over a leaf and a few red marks. */
function ClinicArt({ plants = [] }) {
  const spots = [
    { id: 'a', x: 38, y: 40, r: 5, look: 'brown-spot', minZoom: 1 },
    { id: 'b', x: 60, y: 58, r: 4.5, look: 'brown-spot', minZoom: 1 },
    { id: 'c', x: 52, y: 30, r: 2.5, look: 'brown-spot', minZoom: 1 },
  ];
  return (
    <div className="mi-art mi-art--clinic">
      <Greenhouse />
      <div className="mi-clinic__shelf" aria-hidden="true">
        {plants.slice(0, 5).map((p, i) => <PottedPlant key={i} crop={p.crop} look={p.look} />)}
      </div>
      <div className="mi-clinic__scope" aria-hidden="true">
        <ClinicLeaf crop="peanut" spots={spots} zoom={3} />
        <svg viewBox="0 0 100 100" className="mi-clinic__marks">{spots.map((s) => <circle key={s.id} cx={s.x} cy={s.y} r={s.r + 3} />)}</svg>
      </div>
    </div>
  );
}

/*
 * Modules 1 to 3: a live miniature of the level's own game, drawn with that
 * game's art. Each is loaded on its own (lazy), so the intro shows at once
 * with a plain first frame in the game's colours while the art arrives.
 */
const LIVE = {
  scenario: { load: lazy(() => import('./live/ScenarioLive.jsx')), width: 640, height: 360 },
  'decision-live': { load: lazy(() => import('./live/DecisionLive.jsx')), width: 640, height: 420 },
  'population-live': { load: lazy(() => import('./live/PopulationLive.jsx')), width: 640, height: 400 },
  'clinic-live': { load: lazy(() => import('./live/ClinicLive.jsx')), width: 640, height: 420 },
  'matching-live': { load: lazy(() => import('./live/MatchingLive.jsx')), width: 680, height: 420 },
  'pest-live': { load: lazy(() => import('./live/PestLive.jsx')), width: 640, height: 400 },
};
const GENERIC_ICON = { identification: 'microscope', inspection: 'zoom-in', 'strategy-management': 'shield', matching: 'layers', 'decision-making': 'hand' };

/** A clean banner for a level whose game has no miniature of its own. */
function GenericLive({ picture }) {
  return (
    <div className="mi-gen">
      <span className="mi-gen__ring" />
      <span className="mi-gen__icon"><Icon name={GENERIC_ICON[picture.gameType] ?? 'sprout'} size={64} /></span>
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className="mi-gen__dot" style={{ '--i': i }} />)}
    </div>
  );
}

function LiveArt({ picture }) {
  const live = LIVE[picture.kind];
  const Mini = live?.load;
  return (
    <LiveFrame kind={picture.kind} width={live?.width ?? 640} height={live?.height ?? 400}>
      {(state) => (Mini ? (
        <Suspense fallback={<div className={`mi-live__first mi-live__first--${picture.kind}`} />}>
          <Mini picture={picture} {...state} />
        </Suspense>
      ) : <GenericLive picture={picture} />)}
    </LiveFrame>
  );
}

export default function IntroArt({ picture, label }) {
  if (picture?.live) return <LiveArt picture={picture} />;
  const p = picture ?? { kind: 'decision' };
  let art;
  if (p.kind === 'farm' && p.params) art = <FarmPreview params={p.params} label={p.label ?? label} />;
  else if (p.kind === 'leaf') art = <LeafArt specimenKey={p.specimenKey} spots={p.spots} />;
  else if (p.kind === 'matching') art = <MatchingArt pests={p.pests} />;
  else if (p.kind === 'clinic') art = <ClinicArt plants={p.plants} />;
  else if (p.kind === 'labelling') art = <LabellingArt art={p.art} image={p.image} boxes={p.boxes} />;
  else art = <DecisionArt sceneKey={p.sceneKey} />;
  if (p.kind === 'farm') return art;
  return <div className="mi-art__frame" role="img" aria-label={label}>{art}</div>;
}
