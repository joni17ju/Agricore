// Main insect orders compared by wings, mouthparts and metamorphosis.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const card = (name, shape, line1, line2, line3, extra = {}) => [title(name), [`${name}i`, shape, 75, 105, { s: 2.2, ...extra }], [`${name}a`, 'text', 220, 70, { t: line1 }], [`${name}b`, 'text', 220, 115, { t: line2 }], [`${name}c`, 'text', 220, 160, { t: line3 }]];
export default {
  steps: [
    ['Orthoptera, such as grasshoppers: chewing mouthparts and gradual metamorphosis.', card('Orthoptera', 'hopper', 'Leathery front|wings', 'Chewing', 'Gradual', { wings: true })],
    ['Hemiptera, such as planthoppers and aphids: a piercing and sucking beak.', card('Hemiptera', 'hopper', 'Some wingless', 'Piercing and|sucking', 'Gradual', { c: 'brown' })],
    ['Coleoptera, beetles: hard front wings that meet in a straight line.', card('Coleoptera', 'beetle', 'Hard front wings|(elytra)', 'Chewing', 'Complete')],
    ['Lepidoptera, moths and butterflies: wings covered with scales; the larvae chew.', card('Lepidoptera', 'moth', 'Scaly wings', 'Larva chews,|adult siphons', 'Complete')],
    ['Diptera, true flies: only one pair of wings.', card('Diptera', 'fly', 'One pair|of wings', 'Sponging or|piercing', 'Complete')],
    ['Hymenoptera, wasps, bees and ants: two pairs of thin wings; many are helpful.', card('Hymenoptera', 'wasp', 'Two pairs of|thin wings', 'Chewing or|chewing-lapping', 'Complete')],
  ],
};
