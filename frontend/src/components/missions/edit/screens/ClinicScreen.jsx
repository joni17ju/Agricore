import { shownPictures } from '../../../../services/apiClient.js';
import { publicClinic, reviewClinic, toolClue } from '../../../../utils/plantClinic.js';
import PlantClinicGame from '../../clinic/PlantClinicGame.jsx';

const TOOLS = ['scope', 'stem', 'microscope', 'notes'];
/** Nothing is sent from the editor. */
const NO_API = Object.freeze({ tool: async () => ({}), hint: async () => ({}), page: async () => ({}) });

/** The journal page of a plant with the right answers in it. */
function rightPage(data, plant) {
  const d = plant.diagnosis ?? {};
  const client = data.requests.find((q) => q.answer?.plantId === plant.id);
  return {
    status: d.status, symptoms: d.symptoms ?? [], disease: d.status === 'sick' ? d.disease : 'none', request: client?.id ?? 'none', marks: [],
    clues: TOOLS.map((tool) => ({ tool, text: toolClue(data, plant.id, tool)?.text })).filter((c) => c.text),
  };
}

/** The Plant Clinic, frozen at the part of the level that is being edited. */
export default function ClinicScreen({ mission, module, totalLevels, view, state }) {
  const data = mission.scenarioData;
  const plant = data.plants.find((p) => p.id === view) ?? (view === 'lists' ? data.plants.find((p) => p.diagnosis?.status === 'sick') : null);
  const at = {};
  if (view === 'clients') {
    const focus = state.request ?? data.requests[0]?.id;
    Object.assign(at, { popover: { focus }, sheet: 'requests' });
  }
  if (plant) {
    const clues = Object.fromEntries(TOOLS.map((tool) => [tool, toolClue(data, plant.id, tool)]).filter(([, c]) => c).map(([tool, c]) => [`${plant.id}:${tool}`, shownPictures(c)]));
    const page = view === 'lists' ? { status: 'sick', symptoms: [], marks: [], clues: [] } : rightPage(data, plant);
    Object.assign(at, {
      page: plant.id,
      run: { selected: plant.id, clues, pages: { [plant.id]: page }, order: [plant.id] },
      lists: view === 'lists',
      ...(state.tool ? { tool: state.tool, clue: { ...clues[`${plant.id}:${state.tool}`], tool: state.tool, plantId: plant.id } } : {}),
      ...(state.page || state.result || view === 'lists' ? { sheet: 'journal' } : {}),
    });
    if (state.result) {
      // The words of the results only show after the level, on a page with a wrong answer.
      const wrong = { ...page, status: page.status, disease: data.diseaseOptions.find((o) => o.id !== page.disease)?.id, symptoms: [] };
      at.run.pages = { [plant.id]: { ...wrong, locked: true } };
      at.results = { score: 0, isPassed: false, xpEarned: 0, breakdown: { review: shownPictures(reviewClinic(data, { pages: { [plant.id]: wrong } })) } };
    }
  }
  return <PlantClinicGame mode="edit" at={at} mission={{ ...mission, scenarioData: shownPictures(publicClinic(data)) }} module={module} totalLevels={totalLevels} api={NO_API} onComplete={() => {}} />;
}
