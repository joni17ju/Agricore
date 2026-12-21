/**
 * Lesson blocks for the editor: tables, and the commands that move,
 * duplicate and remove any top level block, add a line above or below one
 * (so the caret is never trapped), and edit the items of a list such as the
 * Learning objectives box. Every block saves the same markup the published
 * lessons use: plain <table>/<thead>/<tbody>/<tr>/<th>/<td>, lists, headings.
 */
import { Extension, Node } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { LESSON_LIST_STYLES } from '../../utils/richText.js';

/* ───────── Tables ───────── */

const CELL_TYPES = new Set(['tableHeader', 'tableCell']);

export const TableNode = Node.create({
  name: 'table',
  group: 'block',
  content: 'tableHead? tableBody',
  isolating: true,
  parseHTML: () => [{ tag: 'table' }],
  renderHTML: () => ['table', 0],
  addKeyboardShortcuts() {
    return {
      Tab: () => moveToCell(this.editor, 1),
      'Shift-Tab': () => moveToCell(this.editor, -1),
      // A cell holds one line of text: Enter adds a line break, never a new cell.
      Enter: () => (inCell(this.editor.state) ? this.editor.commands.setHardBreak() : false),
      Backspace: () => atCellEdge(this.editor.state, 'start'),
      Delete: () => atCellEdge(this.editor.state, 'end'),
    };
  },
});

export const TableHead = Node.create({ name: 'tableHead', content: 'tableRow+', parseHTML: () => [{ tag: 'thead' }], renderHTML: () => ['thead', 0] });
export const TableBody = Node.create({ name: 'tableBody', content: 'tableRow+', parseHTML: () => [{ tag: 'tbody' }], renderHTML: () => ['tbody', 0] });
export const TableRow = Node.create({ name: 'tableRow', content: '(tableHeader | tableCell)+', parseHTML: () => [{ tag: 'tr' }], renderHTML: () => ['tr', 0] });
export const TableHeader = Node.create({ name: 'tableHeader', content: 'inline*', isolating: true, parseHTML: () => [{ tag: 'th' }], renderHTML: () => ['th', 0] });
export const TableCell = Node.create({ name: 'tableCell', content: 'inline*', isolating: true, parseHTML: () => [{ tag: 'td' }], renderHTML: () => ['td', 0] });

export const TABLE_EXTENSIONS = [TableNode, TableHead, TableBody, TableRow, TableHeader, TableCell];

/** Where the caret is inside a table, or null. */
export function tableAt(state) {
  const $from = state.selection.$from;
  let cellDepth = null;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (cellDepth === null && CELL_TYPES.has(node.type.name)) cellDepth = depth;
    if (node.type.name === 'table') {
      if (cellDepth === null) return { node, pos: $from.before(depth), depth, cell: null };
      return {
        node,
        pos: $from.before(depth),
        depth,
        cell: { section: $from.index(depth), row: $from.index(cellDepth - 2), col: $from.index(cellDepth - 1) },
      };
    }
  }
  return null;
}

const inCell = (state) => Boolean(tableAt(state)?.cell);

function atCellEdge(state, edge) {
  if (!inCell(state) || !state.selection.empty) return false;
  const { $from } = state.selection;
  return edge === 'start' ? $from.parentOffset === 0 : $from.parentOffset === $from.parent.content.size;
}

/** Document position inside a cell (start of its text). */
function cellStart(tableNode, tablePos, section, row, col) {
  let pos = tablePos + 1;
  for (let s = 0; s < section; s += 1) pos += tableNode.child(s).nodeSize;
  const sectionNode = tableNode.child(section);
  pos += 1;
  for (let r = 0; r < row; r += 1) pos += sectionNode.child(r).nodeSize;
  const rowNode = sectionNode.child(row);
  pos += 1;
  for (let c = 0; c < col; c += 1) pos += rowNode.child(c).nodeSize;
  return pos + 1;
}

/** All cells in reading order as { section, row, col }. */
function cellList(tableNode) {
  const cells = [];
  tableNode.forEach((sectionNode, _o, section) => sectionNode.forEach((rowNode, _r, row) => rowNode.forEach((_c, _x, col) => cells.push({ section, row, col }))));
  return cells;
}

function moveToCell(editor, step) {
  const at = tableAt(editor.state);
  if (!at?.cell) return false;
  const cells = cellList(at.node);
  const index = cells.findIndex((c) => c.section === at.cell.section && c.row === at.cell.row && c.col === at.cell.col);
  const next = cells[index + step];
  if (!next) {
    // Tab in the last cell adds a row, like a word processor.
    if (step > 0) return editor.commands.addTableRow();
    return true;
  }
  // The whole text of the next cell is selected, so typing replaces it (as in a word processor).
  const pos = cellStart(at.node, at.pos, next.section, next.row, next.col);
  const size = editor.state.doc.resolve(pos).parent.content.size;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos, pos + size)).scrollIntoView());
  return true;
}

const text = (value) => (value ? [{ type: 'text', text: value }] : []);
const cellJson = (type, value = '') => ({ type, content: text(value) });

/** A new table: a header row and empty body rows. */
export function tableJson(rows = 3, cols = 3) {
  return {
    type: 'table',
    content: [
      { type: 'tableHead', content: [{ type: 'tableRow', content: Array.from({ length: cols }, (_, i) => cellJson('tableHeader', `Column ${i + 1}`)) }] },
      { type: 'tableBody', content: Array.from({ length: Math.max(1, rows - 1) }, () => ({ type: 'tableRow', content: Array.from({ length: cols }, () => cellJson('tableCell')) })) },
    ],
  };
}

/**
 * Rebuild the table at the caret from changed JSON, then put the caret in the
 * given cell. Works on the command's own transaction, so editor.can() (a dry
 * run, used by the block toolbar to grey out buttons) never changes anything.
 */
function replaceTable({ tr, state, dispatch }, at, json, target) {
  if (!dispatch) return true;
  const node = state.schema.nodeFromJSON(json);
  tr.replaceWith(at.pos, at.pos + at.node.nodeSize, node);
  if (target) {
    const pos = cellStart(node, at.pos, target.section, target.row, target.col);
    tr.setSelection(TextSelection.create(tr.doc, pos));
  }
  tr.scrollIntoView();
  return true;
}

const TABLE_COMMANDS = {
  addTableRow: () => (props) => {
    const at = tableAt(props.state);
    if (!at?.cell) return false;
    const json = at.node.toJSON();
    const cols = at.node.child(at.cell.section).child(at.cell.row).childCount;
    const fresh = { type: 'tableRow', content: Array.from({ length: cols }, () => cellJson('tableCell')) };
    const inHead = json.content[at.cell.section].type === 'tableHead';
    const bodyIndex = json.content.length - 1;
    if (inHead) json.content[bodyIndex].content.unshift(fresh);
    else json.content[at.cell.section].content.splice(at.cell.row + 1, 0, fresh);
    return replaceTable(props, at, json, inHead ? { section: bodyIndex, row: 0, col: 0 } : { section: at.cell.section, row: at.cell.row + 1, col: 0 });
  },
  removeTableRow: () => (props) => {
    const at = tableAt(props.state);
    if (!at?.cell) return false;
    const json = at.node.toJSON();
    const section = json.content[at.cell.section];
    if (section.type === 'tableBody' && section.content.length === 1) return false;
    section.content.splice(at.cell.row, 1);
    if (section.content.length === 0) json.content.splice(at.cell.section, 1);
    const last = json.content.length - 1;
    const sectionIndex = Math.min(at.cell.section, last);
    const row = Math.min(at.cell.row, json.content[sectionIndex].content.length - 1);
    return replaceTable(props, at, json, { section: sectionIndex, row, col: 0 });
  },
  addTableColumn: () => (props) => {
    const at = tableAt(props.state);
    if (!at?.cell) return false;
    const json = at.node.toJSON();
    for (const section of json.content) {
      for (const row of section.content) row.content.splice(at.cell.col + 1, 0, cellJson(section.type === 'tableHead' ? 'tableHeader' : 'tableCell'));
    }
    return replaceTable(props, at, json, { ...at.cell, col: at.cell.col + 1 });
  },
  removeTableColumn: () => (props) => {
    const at = tableAt(props.state);
    if (!at?.cell) return false;
    const json = at.node.toJSON();
    if (json.content.some((section) => section.content.some((row) => row.content.length <= 1))) return false;
    for (const section of json.content) for (const row of section.content) row.content.splice(at.cell.col, 1);
    return replaceTable(props, at, json, { ...at.cell, col: Math.max(0, at.cell.col - 1) });
  },
};

/* ───────── Top level blocks ───────── */

/** The top level block holding the selection: { node, pos, index }. */
export function topBlock(state) {
  const { doc, selection } = state;
  if (doc.childCount === 0) return null;
  const index = Math.min(selection.$from.index(0), doc.childCount - 1);
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += doc.child(i).nodeSize;
  return { node: doc.child(index), pos, index };
}

/** What kind of block it is, for the block toolbar (null: plain text, no toolbar). */
export function blockKind(node) {
  if (!node) return null;
  const name = node.type.name;
  if (name === 'bulletList') {
    if (node.attrs.listStyle === LESSON_LIST_STYLES.OBJECTIVES) return 'objectives';
    if (node.attrs.listStyle === LESSON_LIST_STYLES.KEY_TERMS) return 'terms';
    let nested = false;
    node.descendants((child) => { if (child.type.name === 'bulletList' || child.type.name === 'orderedList') nested = true; });
    return nested ? 'notes' : 'list';
  }
  if (name === 'orderedList') return 'list';
  if (name === 'heading') return node.attrs.level === 2 ? 'section' : 'subsection';
  return { callout: 'callout', table: 'table', figure: 'figure', image: 'figure', videoEmbed: 'video', horizontalRule: 'divider', blockquote: 'quote' }[name] ?? null;
}

export const BLOCK_NAMES = {
  objectives: 'Learning objectives',
  terms: 'Key terms',
  notes: 'Notes list',
  list: 'List',
  section: 'Numbered section',
  subsection: 'Subsection',
  callout: 'Box',
  table: 'Table',
  figure: 'Picture',
  video: 'Video',
  divider: 'Divider line',
  quote: 'Quotation',
};

/** Keep the caret at the same place inside a block that moved. */
function reselect(tr, oldSelection, oldPos, newPos) {
  if (oldSelection instanceof NodeSelection && oldSelection.from === oldPos) {
    tr.setSelection(NodeSelection.create(tr.doc, newPos));
    return;
  }
  const offset = oldSelection.from - oldPos;
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(newPos + offset, tr.doc.content.size))));
}

/*
 * In a Tiptap command, state.tr is the chain's shared transaction and
 * state.doc follows it, so each command reads the document and selection
 * first, before it changes anything. Without dispatch it is a dry run.
 */
const BLOCK_COMMANDS = {
  moveBlock: (direction) => ({ state, tr, dispatch }) => {
    const { doc, selection } = state;
    const block = topBlock(state);
    if (!block) return false;
    const target = block.index + direction;
    if (target < 0 || target >= doc.childCount) return false;
    if (!dispatch) return true;
    const neighbour = doc.child(target).nodeSize;
    tr.delete(block.pos, block.pos + block.node.nodeSize);
    const insertAt = direction < 0 ? block.pos - neighbour : block.pos + neighbour;
    tr.insert(insertAt, block.node);
    reselect(tr, selection, block.pos, insertAt);
    tr.scrollIntoView();
    return true;
  },
  duplicateBlock: () => ({ state, tr, dispatch }) => {
    const { selection } = state;
    const block = topBlock(state);
    if (!block) return false;
    if (!dispatch) return true;
    const at = block.pos + block.node.nodeSize;
    tr.insert(at, block.node.copy(block.node.content));
    reselect(tr, selection, block.pos, at);
    tr.scrollIntoView();
    return true;
  },
  removeBlock: () => ({ state, tr, dispatch }) => {
    const block = topBlock(state);
    if (!block) return false;
    if (!dispatch) return true;
    tr.delete(block.pos, block.pos + block.node.nodeSize);
    if (tr.doc.childCount === 0) tr.insert(0, state.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(block.pos, tr.doc.content.size))));
    tr.scrollIntoView();
    return true;
  },
  /** An empty line above or below the block: the way out of any block. */
  addLineAround: (where) => ({ state, tr, dispatch }) => {
    const block = topBlock(state);
    if (!block) return false;
    if (!dispatch) return true;
    const at = where === 'above' ? block.pos : block.pos + block.node.nodeSize;
    tr.insert(at, state.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
    tr.scrollIntoView();
    return true;
  },
};

/* ───────── List items (Learning objectives, Key terms, Notes) ───────── */

function listItemAt(state) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name === 'listItem') {
      return { depth, pos: $from.before(depth), node: $from.node(depth), list: $from.node(depth - 1), index: $from.index(depth - 1), listPos: $from.before(depth - 1) };
    }
  }
  return null;
}

const LIST_COMMANDS = {
  addListItemAfter: () => ({ state, tr, dispatch }) => {
    const item = listItemAt(state);
    if (!item) return false;
    if (!dispatch) return true;
    const at = item.pos + item.node.nodeSize;
    tr.insert(at, state.schema.nodes.listItem.create(null, state.schema.nodes.paragraph.create()));
    tr.setSelection(TextSelection.create(tr.doc, at + 2));
    tr.scrollIntoView();
    return true;
  },
  removeListItem: () => ({ state, tr, dispatch }) => {
    const item = listItemAt(state);
    if (!item || item.list.childCount <= 1) return false;
    if (!dispatch) return true;
    tr.delete(item.pos, item.pos + item.node.nodeSize);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(item.pos, tr.doc.content.size)), -1));
    tr.scrollIntoView();
    return true;
  },
  moveListItem: (direction) => ({ state, tr, dispatch }) => {
    const { selection } = state;
    const item = listItemAt(state);
    if (!item) return false;
    const target = item.index + direction;
    if (target < 0 || target >= item.list.childCount) return false;
    if (!dispatch) return true;
    const neighbour = item.list.child(target).nodeSize;
    tr.delete(item.pos, item.pos + item.node.nodeSize);
    const insertAt = direction < 0 ? item.pos - neighbour : item.pos + neighbour;
    tr.insert(insertAt, item.node);
    tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + (selection.from - item.pos))));
    tr.scrollIntoView();
    return true;
  },
};

/** Where the caret (or the selected placeholder words) goes in a new block that starts at pos. */
const NEW_BLOCK_SELECTION = {
  objectives: (pos) => [pos + 3, pos + 3],
  section: (pos) => [pos + 1, pos + 1 + 'New section'.length],
  notes: (pos) => [pos + 3, pos + 3 + 'Label'.length],
  table: (pos) => [pos + 4, pos + 4 + 'Column 1'.length],
};

const INSERT_COMMANDS = {
  /**
   * Insert a new block (NEW_BLOCKS) after the block with the caret, or in
   * place of an empty line, then put the caret in it, ready to type.
   */
  insertNewBlock: (key) => ({ state, tr, dispatch }) => {
    const make = NEW_BLOCKS[key];
    if (!make) return false;
    if (!dispatch) return true;
    const json = make();
    const nodes = (Array.isArray(json) ? json : [json]).map((item) => state.schema.nodeFromJSON(item));
    const block = topBlock(state);
    const empty = block && block.node.type.name === 'paragraph' && block.node.content.size === 0;
    const from = !block ? 0 : empty ? block.pos : block.pos + block.node.nodeSize;
    const to = empty ? block.pos + block.node.nodeSize : from;
    tr.replaceWith(from, to, nodes);
    const [anchor, head] = NEW_BLOCK_SELECTION[key](from);
    tr.setSelection(TextSelection.create(tr.doc, anchor, head));
    tr.scrollIntoView();
    return true;
  },
};

/** Block, table and list item commands, with Alt+Up and Alt+Down to move a block. */
export const LessonBlocks = Extension.create({
  name: 'lessonBlocks',
  addCommands() {
    return { ...TABLE_COMMANDS, ...BLOCK_COMMANDS, ...LIST_COMMANDS, ...INSERT_COMMANDS };
  },
  addKeyboardShortcuts() {
    return {
      'Alt-ArrowUp': () => this.editor.commands.moveBlock(-1),
      'Alt-ArrowDown': () => this.editor.commands.moveBlock(1),
      // Alt+F10 reaches the bar of the block or picture with the caret.
      'Alt-F10': () => {
        const button = this.editor.view.dom.closest('.rte__surface')?.querySelector('.block-bar button:not([disabled])');
        if (!button) return false;
        button.focus();
        return true;
      },
    };
  },
});

/* ───────── New blocks for the Insert menu ───────── */

const para = (value, marks) => ({ type: 'paragraph', content: value ? [{ type: 'text', text: value, ...(marks ? { marks } : {}) }] : [] });

export const NEW_BLOCKS = {
  /** The Learning objectives box, built like the AI made one: <ul class="lesson-objectives"><li><p>…</p></li></ul>. */
  objectives: () => ({ type: 'bulletList', attrs: { listStyle: LESSON_LIST_STYLES.OBJECTIVES }, content: [{ type: 'listItem', content: [para('')] }] }),
  /** A numbered section heading (numbers follow the order of sections). */
  section: () => [{ type: 'heading', attrs: { level: 2 }, content: text('New section') }, para('')],
  /** A label with its notes indented under it: the left rule and dash bullets. */
  notes: () => ({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [para('Label', [{ type: 'bold' }]), { type: 'bulletList', content: [{ type: 'listItem', content: [para('First note')] }] }] }],
  }),
  table: () => tableJson(3, 3),
};

/**
 * The HTML the editor saves. The editor keeps an empty line after the last
 * block so the caret can always get below a box, list or table; that line is
 * not lesson content, so it is left out (a lesson that is only one empty
 * line stays "<p></p>").
 */
export function editorHtml(editor) {
  return editor.getHTML().replace(/(?<=.)(?:<p><\/p>)+$/s, '');
}
