/**
 * Lesson figures made of photos, with live labels over them. The crops are in
 * ./photos; who made each photo is in frontend/public/images/lessons/credits.json.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TONES } from './kit.js';

const photo = (name) => `data:image/webp;base64,${readFileSync(fileURLToPath(new URL(`./photos/${name}.webp`, import.meta.url))).toString('base64')}`;
const place = (d, name, x, y, width, height) => d.el('image', { href: photo(name), x, y, width, height, preserveAspectRatio: 'xMidYMid slice' });

/** A photo with labels in the white space above and below; every line ends on a dot on its part. */
function labelled(d, { name, size: [pw, ph], above, below }) {
  const k = 304 / pw;
  const top = d.y + 30;
  const height = ph * k;
  place(d, name, 8, top, 304, height);
  const draw = (labels, isAbove) => {
    for (const [label, x, ...points] of labels) {
      const y = isAbove ? top - 8 : top + height + 8;
      for (const [px, py] of points) {
        const end = [8 + px * k, top + py * k];
        d.line([[x, y], end], { stroke: '#ffffff', sw: 4 }).line([[x, y], end], { stroke: '#1b2a22', sw: 1.6 });
        d.circle(end[0], end[1], 3.6, '#f0a500', '#1b2a22', 1.2);
      }
      d.text(x, isAbove ? top - 13 : top + height + 21, label, { bold: true, size: 14 });
    }
  };
  draw(above, true);
  draw(below, false);
  d.y = top + height + 34;
}

function insectAndMite(d) {
  d.title('Insect (grasshopper)', { size: 15 });
  labelled(d, {
    name: 'insect', size: [1240, 701],
    above: [['Thorax', 150, [760, 380]], ['Eyes', 212, [905, 285]], ['Antennae', 276, [1090, 108]]],
    below: [['Abdomen', 44, [230, 465]], ['Legs', 128, [420, 475], [600, 555]], ['Mouth', 202, [895, 430]], ['Head', 268, [925, 350]]],
  });
  d.y += 4;
  d.title('Mite (spider mite)', { size: 15 });
  labelled(d, {
    name: 'mite', size: [1240, 852],
    above: [['Legs', 84, [220, 310], [410, 280], [840, 260]], ['Abdomen', 236, [750, 470]]],
    below: [['Mouth', 44, [366, 455]], ['Head', 130, [425, 470]]],
  });
}

function bioticCauses(d) {
  const items = [['Viruses', 'tungro'], ['Bacteria', 'wilt'], ['Fungi', 'anthracnose'], ['Insects', 'bug'], ['Parasitic plants', 'mistletoe'], ['Herbivores', 'rat'], ['Nematodes', 'nematode']];
  const [w, h] = [148, 98.7];
  items.forEach(([label, name], index) => {
    const alone = index === items.length - 1;
    const x = alone ? (320 - w) / 2 : 8 + (index % 2) * (w + 8);
    place(d, name, x, d.y, w, h);
    d.text(x + w / 2, d.y + h + 18, label, { bold: true, size: 14, fill: TONES.green.ink });
    if (index % 2 || alone) d.y += h + 30;
  });
}

export default {
  'module-2/w04-fig2-biotic-causes-examples.jpg': bioticCauses,
  'module-3/w07-fig1-insect-and-mite.jpg': insectAndMite,
};
