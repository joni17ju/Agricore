// Arthropods: how to tell an insect from a mite.
const title = (t) => ['t', 'text', 160, 22, { t, bold: true }];
const word = (key, x, y, t) => [key, 'text', x, y, { t, size: 11 }];
const insect = ['in', 'insect', 90, 105, { s: 1.5 }];
const mite = ['mi', 'mite', 235, 105, { s: 1.5 }];
export default {
  steps: [
    ['Insects and mites are arthropods: segmented body, jointed legs and a hard outer skin.', [title('Arthropods'), insect, mite, word('a', 90, 184, 'Insect'), word('b', 235, 184, 'Mite')]],
    ['Count the legs: six means insect, eight means mite or spider.', [title('1. Count the legs'), insect, mite, word('a', 90, 184, '6 legs'), word('b', 235, 184, '8 legs')]],
    ['Count the body regions: head, thorax and abdomen mean insect.', [title('2. Count the body regions'), ['in', 'insect', 90, 105, { s: 2 }], word('h', 185, 68, 'Head'), word('th', 185, 100, 'Thorax'), word('ab', 185, 145, 'Abdomen'), ['l1', 'box', 135, 65, { w: 56, h: 2, c: 'gray' }], ['l2', 'box', 135, 97, { w: 56, h: 2, c: 'gray' }], ['l3', 'box', 135, 142, { w: 56, h: 2, c: 'gray' }]]],
    ['Antennae are present in insects and absent in mites and spiders.', [title('3. Look for antennae'), insect, mite, ['c', 'check', 140, 62], ['x', 'cross', 285, 62], word('a', 90, 184, 'Antennae'), word('b', 235, 184, 'No antennae')]],
    ['Then note the wings, the mouthparts and the shape of the young.', [title('4 and 5. Wings and mouthparts'), ['in', 'insect', 60, 100, { s: 1.2 }], ['w', 'moth', 165, 85, { s: 1.6 }], word('wl', 165, 125, 'Wings'), ['lf', 'leaf', 260, 95, { s: 1.8, holes: true }], word('ll', 260, 125, 'Mouthparts decide|the damage'), ['e', 'egg', 165, 160], ['cp', 'caterpillar', 215, 165], word('yl', 110, 168, 'Young:')]],
    ['The hard skin cannot grow, so insects molt to get bigger.', [title('Molting'), ['in', 'insect', 90, 115, { s: 0.9 }], ['a', 'arrow', 165, 110, { len: 46 }], ['big', 'insect', 240, 108, { s: 1.6 }], word('a1', 90, 184, 'Before molt'), word('b1', 240, 188, 'Bigger after molt')]],
  ],
};
