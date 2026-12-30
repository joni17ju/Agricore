import { shownPictures } from '../../../../services/apiClient.js';
import { valueAt } from '../../../../utils/missionContent.js';
import { LAB_VERSION, publicPest } from '../../../../utils/pestId.js';
import PestIdGame from '../../pest/PestIdGame.jsx';

const NO_API = Object.freeze({ reveal: async () => null, key: async () => null, species: async () => null, defend: async () => null });

/** Every part of a specimen found: its Field Card is full. */
const allFound = (s) => Object.fromEntries((s.features ?? []).map((f) => [f.id, { cat: f.cat, title: f.title, text: f.text }]));

/** The Bug Lab, frozen at the part of the level that is being edited. */
export default function PestScreen({ mission, view, state }) {
  const data = mission.scenarioData;
  const shown = shownPictures(publicPest(data));
  // The editor knows the parts by their own names, a student's page has only numbers for them.
  shown.specimens = shown.specimens.map((s, i) => ({ ...s, chips: (data.specimens[i].features ?? []).filter((f) => !f.hotspot).map((f) => ({ id: f.id, cat: f.cat })), hotspots: [] }));
  const named = shown.species;
  const nameOf = (id) => data.speciesOptions?.find((o) => o.id === id)?.label ?? id;
  const resultOf = (id) => data.key.results?.[id]?.label ?? id;

  const examined = (s, { key = false, species = false } = {}) => ({
    found: allFound(s), wrong: null, species: species && named ? { done: true, label: nameOf(s.answer.species) } : {}, why: s.why, tip: s.tip,
    key: key ? { done: true, path: [], result: s.answer.kind, resultLabel: resultOf(s.answer.kind) } : { path: [] },
  });
  const [first] = data.specimens;
  const at = { run: { lab: LAB_VERSION, selected: first.id, lab_: {}, view: 'lab' }, sheet: null, open: { card: true, key: true, defend: true } };
  const specimen = data.specimens.find((s) => s.id === view);
  if (specimen) {
    const answered = state.key || state.names || state.done || state.dex;
    at.run.selected = specimen.id;
    at.run.lab_ = { [specimen.id]: examined(specimen, { key: answered, species: Boolean(state.done || state.dex || (state.key && !state.names)) }) };
    at.sheet = answered ? 'key' : state.feature ? 'card' : null;
    at.open = { card: !answered, key: Boolean(answered), defend: false };
    if (state.dex) {
      at.overlay = 'dex';
      at.sheet = null;
      at.run.found = [{ id: specimen.id, ...specimen.dex, photo: specimen.photo && shownPictures(specimen.photo), level: mission.levelNumber }];
    }
  } else if (view === 'key') {
    const node = data.key.nodes[state.node ?? data.key.start] ? state.node ?? data.key.start : data.key.start;
    const needs = data.key.nodes[node]?.needs;
    const s = data.specimens.find((x) => (x.features ?? []).some((f) => f.cat === needs)) ?? first;
    at.run.selected = s.id;
    at.run.lab_ = { [s.id]: state.result
      ? { ...examined(s), why: null, tip: null, key: { done: true, path: [], result: state.result, resultLabel: resultOf(state.result) } }
      : { ...examined(s), found: { ...allFound(s), ...(needs ? { '@need': { cat: needs, title: '', text: '' } } : {}) }, key: { at: node, path: [] },
        wrong: state.wrong ? { option: state.wrong, whyNot: data.key.nodes[node].options.find((o) => o.id === state.wrong)?.whyNot, triesLeft: shown.triesPerSpecimen - 1 } : null } };
    at.sheet = 'key';
    at.open = { card: false, key: true, defend: false };
  } else if (view === 'names') {
    const s = data.specimens.find((x) => (x.speciesChoices ?? []).includes(state.name)) ?? first;
    at.run.selected = s.id;
    at.run.lab_ = { [s.id]: examined(s, { key: true }) };
    at.sheet = 'key';
    at.open = { card: false, key: true, defend: false };
  } else if (view === 'field') {
    at.run.view = 'defend';
    at.run.lab_ = Object.fromEntries(data.specimens.map((s) => [s.id, examined(s, { key: true, species: true })]));
    // The line above the field: how a card helps, or why it is wrong.
    if (state.say) at.said = { key: state.say, tone: state.say.endsWith('whyNot') ? 'bad' : 'good', text: valueAt(data, state.say) };
  }
  return <PestIdGame mode="edit" at={at} mission={{ ...mission, scenarioData: shown }} api={NO_API} onComplete={() => {}} />;
}
