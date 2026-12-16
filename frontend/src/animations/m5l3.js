// The IPM tactics pyramid.
const title = (t) => ['t', 'text', 160, 20, { t, bold: true }];
const LEVELS = [['Prevention and monitoring', 290, 176, 'light'], ['Cultural', 250, 150, 'green'], ['Physical and mechanical', 214, 124, 'light'], ['Biological', 176, 98, 'green'], ['Resistant varieties', 148, 72, 'light'], ['Chemical', 96, 46, 'orange']];
const upTo = (n) => LEVELS.slice(0, n).flatMap(([name, w, y, c], i) => [[`b${i}`, 'box', 160, y, { w, h: 25, c }], [`l${i}`, 'text', 160, y + 4, { t: name, size: 11, bold: i === n - 1 }]]);
export default {
  steps: [
    ['Start with prevention and monitoring.', [title('The tactics pyramid'), ...upTo(1)]],
    ['Cultural: change how the crop is grown, such as crop rotation and sanitation.', [title('Cultural'), ...upTo(2)]],
    ['Physical and mechanical: hand-weeding, traps and barriers.', [title('Physical and mechanical'), ...upTo(3)]],
    ['Biological: use predators, parasitoids and other living organisms.', [title('Biological'), ...upTo(4)]],
    ['Host plant resistance: plant resistant or tolerant varieties.', [title('Resistant varieties'), ...upTo(5)]],
    ['Chemical control is the last resort, used only when needed.', [title('Chemical: the last resort'), ...upTo(6)]],
  ],
};
