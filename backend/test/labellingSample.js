/** A small photo-labelling mission for the tests (images are never loaded). */
import { revealRound } from '../utils/photoLabelling.js';

export const SAMPLE = {
  title: 'Test labelling',
  instructions: 'Label it.',
  rounds: ['one', 'two', 'three'].map((id) => ({
    id,
    title: `Round ${id}`,
    image: `/images/labelling/test/${id}.png`,
    credit: 'Test',
    license: 'Test',
    labels: [
      { id: 'a', text: `A ${id}`, x: 20, y: 30, side: 'left', fact: 'Fact A' },
      { id: 'b', text: `B ${id}`, x: 70, y: 40, side: 'right', fact: 'Fact B' },
      { id: 'c', text: `C ${id}`, x: 50, y: 80, side: 'auto', fact: 'Fact C' },
    ],
    decoys: [{ id: 'd', text: `Decoy ${id}` }],
  })),
};
/** The right placements for a round, from the key. */
export function rightPlacements(data, roundId, key) {
  const ans = revealRound(data, roundId, key);
  return Object.fromEntries(Object.entries(ans).map(([b, a]) => [b, a.cardId]));
}

