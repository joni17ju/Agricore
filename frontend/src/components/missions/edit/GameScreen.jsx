import { lazy } from 'react';
import { shownPictures } from '../../../services/apiClient.js';
import { publicPest } from '../../../utils/pestId.js';
import { publicScenario } from '../../../utils/photoLabelling.js';
import { publicClinic } from '../../../utils/plantClinic.js';
import Icon from '../../common/Icon.jsx';
import MissionIntro from '../intro/MissionIntro.jsx';
import { buildIntro } from '../intro/introContent.js';
import { useEditMarks } from './editMode.js';
import '../missions.css';
import '../mission-phone.css';
import '../mission-fit.css';

/** The screens of each game in edit mode. A game without one here is edited with the form only. */
const SCREENS = {
  'decision-making': lazy(() => import('./screens/DecisionScreen.jsx')),
  'population-sim': lazy(() => import('./screens/SprayScreen.jsx')),
  'plant-clinic': lazy(() => import('./screens/ClinicScreen.jsx')),
  'pest-identification': lazy(() => import('./screens/PestScreen.jsx')),
  'photo-labelling': lazy(() => import('./screens/LabelScreen.jsx')),
  'ipm-farm': lazy(() => import('./screens/FarmScreen.jsx')),
};

const ResultScreen = lazy(() => import('./screens/ResultScreen.jsx'));

export const hasScreen = (gameType, view) => view === 'intro' || Boolean(SCREENS[gameType]);

/** What a student's browser gets of a level (no answers), as on the start screen of the real game. */
const PUBLIC = { 'plant-clinic': publicClinic, 'pest-identification': publicPest, 'photo-labelling': publicScenario };

const nothing = () => {};

/** The top bar and the frame of the student's mission page, without anything that runs. */
function MissionFrame({ gameType, level, playing, children }) {
  return (
    <div className={`mission-page mission-page--${gameType} ${playing ? 'mission-page--playing' : ''}`}>
      <header className="mission-topbar">
        <span className="mission-topbar__back"><Icon name="arrow-left" size={20} /></span>
        <span className="mission-topbar__crumbs"><span className="hide-sm">Module {level.module.moduleNumber}: {level.module.title}</span><Icon name="chevron-right" size={14} className="hide-sm" /><strong>Level {level.position}</strong></span>
        <span className="mission-topbar__right"><span id="mission-topbar-slot" className="mission-topbar__slot" /></span>
      </header>
      <main className="mission-main">{playing ? <div className="mission-stage">{children}</div> : children}</main>
    </div>
  );
}

function IntroScreen({ level, data, maxXP }) {
  const ed = useEditMarks();
  const shown = shownPictures((PUBLIC[level.gameType] ?? ((d) => d))(data));
  const intro = buildIntro({
    gameType: level.gameType, lesson: level.lesson, totalLevels: level.levels.length, moduleNumber: level.module.moduleNumber,
    mission: { levelNumber: level.position, maxXP, scenarioData: shown },
  });
  return <MissionIntro intro={intro} onStart={nothing} ed={ed} />;
}

/** One screen of a level as a student sees it, frozen. `view` is the screen, `state` the part of it that the selected field is on. */
export default function GameScreen({ level, data, maxXP, view, state }) {
  if (view === 'intro') return <MissionFrame gameType={level.gameType} level={level}><IntroScreen level={level} data={data} maxXP={maxXP} /></MissionFrame>;
  const Screen = SCREENS[level.gameType];
  const onResult = view === 'result';
  const mission = { _id: level.missionId, levelNumber: level.position, maxXP, gameType: level.gameType, scenarioData: data };
  if (onResult) return <MissionFrame gameType={level.gameType} level={level}><ResultScreen mission={mission} module={level.module} /></MissionFrame>;
  return (
    <MissionFrame gameType={level.gameType} level={level} playing>
      <Screen mission={mission} module={level.module} totalLevels={level.levels.length} view={view} state={state} />
    </MissionFrame>
  );
}

