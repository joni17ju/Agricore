/**
 * One small flat illustration per practice type, all in the same style: a
 * 160 by 100 box, rounded shapes, the brand green, a soft green, an earth
 * tone and a sun yellow (colors come from the theme through the classes in
 * stepEditor.css). No text inside. Original drawings for AgriCore.
 */

const Leaf = ({ x, y, s = 1, c = 'c1' }) => (
  <path className={c} transform={`translate(${x} ${y}) scale(${s})`} d="M0 10C0 3 6-2 14-2c0 8-5 14-12 14H0z" />
);
const Sprout = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="s1" d="M0 0v-14" />
    <path className="c2" d="M0-10c-9 0-13-5-13-11 7 0 13 4 13 11z" />
    <path className="c1" d="M0-13c0-7 5-12 13-12 0 7-5 12-13 12z" />
  </g>
);
const Soil = () => <rect className="c4" x="10" y="80" width="140" height="12" rx="6" />;
const Sun = ({ x = 136, y = 18, r = 9 }) => <circle className="c5" cx={x} cy={y} r={r} />;
const Tile = ({ x, y, w = 40, h = 18, c = 'c6' }) => <rect className={`${c} se-ill__line`} x={x} y={y} width={w} height={h} rx="6" />;
const Check = ({ x, y }) => <path className="s6" d={`M${x - 5} ${y}l4 4 7-8`} />;
const Cross = ({ x, y }) => <path className="s6" d={`M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10`} />;

function Frame({ children }) {
  return (
    <svg className="se-ill" viewBox="0 0 160 100" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const ART = {
  match: () => (
    <Frame>
      <Sun />
      <Tile x={14} y={18} /><Tile x={14} y={44} /><Tile x={14} y={70} />
      <Tile x={106} y={18} /><Tile x={106} y={44} /><Tile x={106} y={70} />
      <Leaf x={24} y={24} s={0.7} /><Leaf x={24} y={50} s={0.7} c="c3" /><Leaf x={24} y={76} s={0.7} c="c2" />
      <path className="s1" d="M54 27C80 27 80 53 106 53" /><path className="s3" d="M54 53C80 53 80 79 106 79" /><path className="s2" d="M54 79C80 79 80 27 106 27" />
    </Frame>
  ),
  choice: () => (
    <Frame>
      <Sun />
      <rect className="c6 se-ill__line" x="28" y="12" width="92" height="76" rx="10" />
      <circle className="c1" cx="44" cy="32" r="6" /><Check x={44} y={31} />
      <circle className="c6 se-ill__line" cx="44" cy="52" r="6" /><circle className="c6 se-ill__line" cx="44" cy="72" r="6" />
      <rect className="c2" x="56" y="28" width="50" height="8" rx="4" /><rect className="c4" x="56" y="48" width="42" height="8" rx="4" /><rect className="c4" x="56" y="68" width="46" height="8" rx="4" />
      <Sprout x={134} y={88} s={1.1} />
    </Frame>
  ),
  'true-false': () => (
    <Frame>
      <Sun x={24} />
      <Soil />
      <Sprout x={80} y={52} s={1.5} />
      <circle className="c1" cx="48" cy="66" r="12" /><Check x={48} y={65} />
      <circle className="c3" cx="112" cy="66" r="12" /><Cross x={112} y={66} />
    </Frame>
  ),
  sort: () => (
    <Frame>
      <Sun />
      <path className="c3" d="M18 60h52l-6 28H24z" /><path className="c1" d="M90 60h52l-6 28H96z" />
      <rect className="c4" x="14" y="56" width="60" height="8" rx="4" /><rect className="c2" x="86" y="56" width="60" height="8" rx="4" />
      <Leaf x={30} y={34} s={0.9} c="c2" /><circle className="c5" cx="58" cy="40" r="7" />
      <Leaf x={100} y={30} s={0.9} /><Leaf x={122} y={38} s={0.8} c="c2" />
      <path className="s1" d="M80 14v20" /><path className="s1" d="M74 28l6 6 6-6" />
    </Frame>
  ),
  order: () => (
    <Frame>
      <Sun />
      <Soil />
      <path className="s4" d="M30 70h100" />
      <circle className="c3" cx="34" cy="70" r="6" />
      <Sprout x={80} y={76} s={0.9} />
      <Sprout x={126} y={76} s={1.5} />
      <circle className="c1" cx="34" cy="34" r="9" /><circle className="c1" cx="80" cy="34" r="9" /><circle className="c1" cx="126" cy="34" r="9" />
      <circle className="c6" cx="34" cy="34" r="3" />
      <circle className="c6" cx="77" cy="34" r="2.5" /><circle className="c6" cx="83" cy="34" r="2.5" />
      <circle className="c6" cx="121" cy="34" r="2.5" /><circle className="c6" cx="126" cy="34" r="2.5" /><circle className="c6" cx="131" cy="34" r="2.5" />
    </Frame>
  ),
  blank: () => (
    <Frame>
      <Sun />
      <rect className="c6 se-ill__line" x="16" y="22" width="116" height="56" rx="10" />
      <rect className="c4" x="28" y="36" width="34" height="8" rx="4" /><rect className="c2 se-ill__dash" x="68" y="32" width="34" height="16" rx="5" /><rect className="c4" x="108" y="36" width="14" height="8" rx="4" />
      <rect className="c4" x="28" y="56" width="60" height="8" rx="4" />
      <path className="c3" d="M112 82l26-26 8 8-26 26h-8z" /><path className="c1" d="M138 56l5-5 8 8-5 5z" />
    </Frame>
  ),
  flip: () => (
    <Frame>
      <Sun x={24} />
      <rect className="c2" x="40" y="24" width="50" height="64" rx="10" transform="rotate(-10 65 56)" />
      <rect className="c6 se-ill__line" x="76" y="16" width="50" height="64" rx="10" transform="rotate(6 101 48)" />
      <Leaf x={92} y={40} s={1.3} />
      <path className="s1" d="M30 64c-6-10-2-22 8-26" /><path className="s1" d="M34 34l4 4-5 3" />
    </Frame>
  ),
  'case-choice': () => (
    <Frame>
      <rect className="c3" x="22" y="12" width="70" height="80" rx="10" />
      <rect className="c6" x="30" y="22" width="54" height="64" rx="6" />
      <rect className="c2" x="36" y="28" width="42" height="24" rx="4" /><circle className="c5" cx="70" cy="34" r="4" /><path className="c1" d="M36 52l14-12 10 8 8-5 10 9z" />
      <rect className="c4" x="36" y="60" width="36" height="6" rx="3" /><rect className="c4" x="36" y="72" width="28" height="6" rx="3" />
      <circle className="c1" cx="118" cy="38" r="8" /><Check x={118} y={37} />
      <circle className="c6 se-ill__line" cx="118" cy="62" r="8" />
    </Frame>
  ),
  'case-true-false': () => (
    <Frame>
      <Sun x={24} />
      <Leaf x={44} y={36} s={2.6} c="c2" />
      <circle className="c6 se-ill__line" cx="96" cy="48" r="20" /><path className="s3" d="M110 62l16 16" />
      <circle className="c3" cx="92" cy="44" r="3" /><circle className="c3" cx="101" cy="52" r="2.5" />
      <circle className="c1" cx="134" cy="24" r="9" /><Check x={134} y={23} />
    </Frame>
  ),
  'case-blank': () => (
    <Frame>
      <Sun />
      <rect className="c3" x="30" y="12" width="78" height="80" rx="10" />
      <rect className="c6" x="38" y="22" width="62" height="64" rx="6" />
      <rect className="c4" x="46" y="32" width="46" height="6" rx="3" /><rect className="c4" x="46" y="44" width="20" height="6" rx="3" />
      <rect className="c2 se-ill__dash" x="70" y="41" width="22" height="12" rx="4" />
      <rect className="c4" x="46" y="60" width="40" height="6" rx="3" /><Leaf x={70} y={70} s={0.8} />
    </Frame>
  ),
  think: () => (
    <Frame>
      <Soil />
      <circle className="c5" cx="80" cy="40" r="24" />
      <rect className="c3" x="70" y="62" width="20" height="12" rx="4" />
      <path className="s1" d="M80 54V40" /><path className="c1" d="M80 44c0-8 6-12 12-12 0 7-5 12-12 12z" /><path className="c2" d="M80 48c-8 0-12-5-12-10 7 0 12 3 12 10z" />
      <circle className="c2" cx="122" cy="26" r="6" /><circle className="c2" cx="134" cy="14" r="4" /><circle className="c2" cx="38" cy="26" r="6" /><circle className="c2" cx="26" cy="14" r="4" />
    </Frame>
  ),
  mission: () => (
    <Frame>
      <Sun x={24} />
      <path className="c2" d="M10 86c30-20 110-20 140 0z" />
      <circle className="c6 se-ill__line" cx="104" cy="58" r="16" /><circle className="c1" cx="104" cy="58" r="9" /><circle className="c5" cx="104" cy="58" r="3" />
      <path className="s3" d="M54 84V24" /><path className="c3" d="M56 24h30l-8 10 8 10H56z" />
    </Frame>
  ),
  'farm-decision': () => (
    <Frame>
      <Sun />
      <path className="c4" d="M66 92l10-40h8l10 40z" />
      <path className="c4" d="M76 56L44 26l8-6 30 30zM84 56l32-30-8-6-30 30z" />
      <rect className="c1" x="22" y="14" width="34" height="16" rx="5" /><rect className="c3" x="104" y="14" width="34" height="16" rx="5" />
      <Sprout x={40} y={88} s={1.1} /><Sprout x={122} y={88} s={0.9} />
    </Frame>
  ),
};

/** The illustration of a practice type (a plain leaf when the type is unknown). */
export default function PracticeArt({ type }) {
  const Art = ART[type];
  if (Art) return <Art />;
  return <Frame><Soil /><Sprout x={80} y={80} s={2} /></Frame>;
}

export const ART_TYPES = Object.keys(ART);
