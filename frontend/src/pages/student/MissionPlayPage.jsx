import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { GAME_TYPES, missionGameType } from '../../constants/gameTypes.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { ATTEMPT_ENDED_CODES, getAttemptMission, getMissionForStudent, pingAttempt, startMissionAttempt, submitAttempt } from '../../services/missionService.js';
import Button from '../../components/common/Button.jsx';
import { Avatar, ErrorState, LoadingState, Logo, XPPill } from '../../components/common/Display.jsx';
import Icon from '../../components/common/Icon.jsx';
import MissionResult from '../../components/missions/MissionResult.jsx';
import MissionIntro from '../../components/missions/intro/MissionIntro.jsx';
import { buildIntro } from '../../components/missions/intro/introContent.js';
import DecisionGame from '../../components/missions/decision/DecisionGame.jsx';
import IdentificationGame from '../../components/missions/identification/IdentificationGame.jsx';
import MatchingGame from '../../components/missions/matching/MatchingGame.jsx';
import StrategyGame from '../../components/missions/strategy/StrategyGame.jsx';
import InspectionGame from '../../components/missions/inspection/InspectionGame.jsx';
import PopulationGame from '../../components/missions/population/PopulationGame.jsx';
// The farm game (canvas engine) is its own chunk, loaded only when a farm mission starts.
const IpmFarmGame = lazy(() => import('../../components/missions/ipmfarm/IpmFarmGame.jsx'));
const PhotoLabellingGame = lazy(() => import('../../components/missions/labelling/PhotoLabellingGame.jsx'));
// Module 1: the animated cartoon scenario game (2D, no three.js), for its decision levels.
const ScenarioGame = lazy(() => import('../../components/missions/scenario/ScenarioGame.jsx'));
// Module 2: the Plant Clinic investigation game (its own chunk).
const PlantClinicGame = lazy(() => import('../../components/missions/clinic/PlantClinicGame.jsx'));
// Module 3: the photo-based Pest Identification game (its own chunk).
const PestIdGame = lazy(() => import('../../components/missions/pest/PestIdGame.jsx'));
import { hasWebGL, prefersReducedMotion } from '../../components/missions3d/capability.js';
import { MissionSoundControl, MissionSoundProvider, useMissionSound } from '../../components/missions/sound/MissionSound.jsx';
import ExitDialog from '../../components/missions/exit/ExitDialog.jsx';
import { MissionPauseContext } from '../../components/missions/exit/missionPause.js';
import { useExitGuard } from '../../components/missions/exit/useExitGuard.js';

/*
 * Every game with a 3D scene is played in 3D. The 3D code is loaded only on a
 * mission page (three.js stays out of every other page), starting while the
 * intro is on screen. The scenes send exactly the same answers as the 2D
 * games, so the server scores them identically. The Module 4 drag-and-drop
 * missions are played on the flat labelling stage (no 3D scene).
 */
const LOADERS_3D = {
  [GAME_TYPES.DECISION_MAKING]: () => import('../../components/missions3d/Decision3D.jsx'),
  [GAME_TYPES.IDENTIFICATION]: () => import('../../components/missions3d/Identification3D.jsx'),
  [GAME_TYPES.MATCHING]: () => import('../../components/missions3d/Matching3D.jsx'),
  [GAME_TYPES.STRATEGY_MANAGEMENT]: () => import('../../components/missions3d/Strategy3D.jsx'),
  [GAME_TYPES.POPULATION_SIM]: () => import('../../components/missions3d/PopulationSim3D.jsx'),
};
const GAMES_3D = Object.fromEntries(Object.entries(LOADERS_3D).map(([type, load]) => [type, lazy(load)]));

/** Shown while the 3D code downloads: a progress bar that fills as it loads. */
function Loading3D() {
  return (
    <div className="m3d-loading" role="progressbar" aria-label="Loading the 3D game" aria-valuetext="Loading">
      <strong>Loading the 3D game…</strong>
      <span className="m3d-loading__bar"><span /></span>
      <small>This takes a moment the first time, especially on mobile data.</small>
    </div>
  );
}

/** Why a mission is in the simple view: only for devices that cannot show 3D. */
function SimpleViewNote({ reason }) {
  return (
    <p className="mission-simple-note" role="note">
      <Icon name="info" size={15} />
      {reason === 'crash'
        ? 'The 3D view stopped working on this device, so the mission continues in the simple view. It plays and scores the same.'
        : 'Your browser cannot show 3D graphics (WebGL is off or not supported), so this mission uses the simple view. It plays and scores the same.'}
    </p>
  );
}

/**
 * The hidden fallback: if a 3D scene cannot run (its graphics context cannot
 * be restored, an old driver), the 2D game takes over with a short note.
 * There is no 2D/3D button.
 */
class Fallback2D extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    console.warn('[AgriCore] 3D mission failed, using the simple view instead.', error?.message);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <SimpleViewNote reason="crash" />
        {this.props.fallback}
      </>
    );
  }
}

/** The 2D games are kept only for devices without WebGL (and the instructor's preview). */
const GAMES = {
  [GAME_TYPES.DECISION_MAKING]: DecisionGame,
  [GAME_TYPES.IDENTIFICATION]: IdentificationGame,
  [GAME_TYPES.MATCHING]: MatchingGame,
  // Module 4: the drag-and-drop levels are played as labelling rounds, checked on the server.
  [GAME_TYPES.DRAG_AND_DROP]: PhotoLabellingGame,
  [GAME_TYPES.STRATEGY_MANAGEMENT]: StrategyGame,
  // Plain Canvas engine; it has no separate 3D version.
  [GAME_TYPES.INSPECTION]: InspectionGame,
  [GAME_TYPES.POPULATION_SIM]: PopulationGame,
  [GAME_TYPES.IPM_FARM]: IpmFarmGame,
  [GAME_TYPES.PHOTO_LABELLING]: PhotoLabellingGame,
  [GAME_TYPES.PLANT_CLINIC]: PlantClinicGame,
  [GAME_TYPES.PEST_ID]: PestIdGame,
};

/*
 * Tabs of this browser tell each other when a mission starts, so a tab left
 * open on the same mission says at once that it was replaced, instead of
 * finding out only when its answers are refused. The server enforces the rule
 * either way (one active attempt per mission level); this only makes it
 * visible sooner. Another browser or device learns it on submit.
 */
const CHANNEL_NAME = 'agricore-missions';
const TAB_ID = Math.random().toString(36).slice(2);
const openChannel = () => (typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL_NAME) : null);

const ENDED_MESSAGES = {
  attempt_replaced: {
    title: 'Opened in another tab',
    message: 'This mission was opened in another tab. Please continue there or restart.',
  },
  attempt_already_submitted: {
    title: 'Already submitted',
    message: 'These answers were already submitted, so they were not counted twice. Restart to play again.',
  },
  attempt_expired: {
    title: 'Your session timed out',
    message: 'Your session timed out. Tap Restart level to continue.',
  },
  attempt_failed: {
    title: 'Not recorded',
    message: 'Your answers could not be recorded. Please restart the mission.',
  },
  attempt_invalid: {
    title: 'Please restart',
    message: 'This try could not be found on the server. Please restart the mission.',
  },
  attempt_required: {
    title: 'AgriCore has been updated',
    message: 'Please reload the page, then start the mission again.',
    reload: true,
  },
};

/*
 * Games that autosave a run in progress (the farm game): the run's log is kept
 * in this browser under one key per student and mission, so a refresh can
 * resume the same server attempt. Nothing unfinished is ever submitted; the
 * save is removed once the attempt is submitted or has ended.
 */
const LABELLING_GAMES = [GAME_TYPES.PHOTO_LABELLING, GAME_TYPES.DRAG_AND_DROP];
const AUTOSAVE_GAMES = [GAME_TYPES.IPM_FARM, ...LABELLING_GAMES, GAME_TYPES.PLANT_CLINIC, GAME_TYPES.PEST_ID];
/*
 * A save is offered for this long (the server's hard cap on a session). The
 * server decides if the session is still open: an idle one (3 hours without
 * activity) is answered with the "session timed out" banner.
 */
const RESUME_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Keep alive: a quiet ping this often while the mission tab is visible. */
const KEEP_ALIVE_MS = 5 * 60 * 1000;
/** The student's own journal from a saved Plant Clinic run, to carry into a restarted level. */
function journalOf(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    const c = saved?.clinic;
    if (!c?.pages || c.completed) return null;
    // Pages come back as drafts (the new attempt has none submitted); tool uses and hints start fresh.
    const pages = Object.fromEntries(Object.entries(c.pages).map(([id, pg]) => {
      const { locked: _l, amendable: _a, ...rest } = pg ?? {};
      return [id, rest];
    }));
    return { pages, order: c.order ?? [], clues: c.clues ?? {}, selected: c.selected ?? null };
  } catch {
    return null;
  }
}
const autosaveKey = (userId, missionId) => `agricore.ipmRun.${userId}.${missionId}`;
function readRun(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    const fresh = saved && saved.attemptId && Number.isInteger(saved.seed) && Array.isArray(saved.log) && Date.now() - saved.savedAt < RESUME_MAX_AGE_MS;
    return fresh ? saved : null;
  } catch {
    return null;
  }
}
function clearRun(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was saved either.
  }
}

/** What a content version can change of a level. */
const contentOf = ({ scenarioData, maxXP, contentVersionId = null }) => ({ scenarioData, maxXP, contentVersionId });

/** Sound exists only on this page: the provider wraps the mission screen and nothing else. */
export default function MissionPlayPage() {
  return (
    <MissionSoundProvider>
      <MissionPlayScreen />
    </MissionSoundProvider>
  );
}

function MissionPlayScreen() {
  const { missionId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const sound = useMissionSound();
  const { data, error, isLoading, reload } = useAsync(() => getMissionForStudent(user._id, missionId), [user._id, missionId]);
  const [phase, setPhase] = useState('intro');
  const [attemptKey, setAttemptKey] = useState(0);
  const [result, setResult] = useState(null);
  const [answers, setAnswers] = useState(null);
  const [ended, setEnded] = useState(null);
  // The session timed out while playing: one calm banner with Restart level (the stage stays).
  const [timedOut, setTimedOut] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  // Checked once: a device without WebGL gets the simple view automatically.
  const [webgl] = useState(hasWebGL);
  const [calm] = useState(prefersReducedMotion);
  const startedAt = useRef(0);
  // The server's id for the current play, and guards against double clicks.
  const attemptIdRef = useRef(null);
  // The server's random seed for this play: simulation games build their season from it.
  const [seed, setSeed] = useState(null);
  // A saved run to continue (farm game), and the key it is saved under.
  const [resume, setResume] = useState(null);
  const [runAttemptId, setRunAttemptId] = useState(null);
  // Photo labelling: the word cards dealt by the server for this attempt (no answer key).
  const [labelling, setLabelling] = useState(null);
  // The farm game opens its spotlight tutorial when the intro's "How to play (tutorial)" started it.
  const [openTutorial, setOpenTutorial] = useState(false);
  const runKey = autosaveKey(user._id, missionId);
  // The level as this play started it, when it is not the one this page loaded (an instructor published new content).
  const [played, setPlayed] = useState(null);
  const isStartingRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const phaseRef = useRef(phase);
  const channelRef = useRef(null);
  const stageRef = useRef(null);
  useDocumentTitle(data?.mission.scenarioData.title ?? 'Mission');

  // Read by the other-tab listener, which is set up once per mission.
  // The page itself never scrolls (mission-fit.css): each screen starts at the top of its frame.
  const mainRef = useRef(null);
  useEffect(() => {
    phaseRef.current = phase;
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [phase, attemptKey]);

  // The 3D code is downloaded only once Start is pressed (the intro never loads three.js).

  // While playing: no pull-to-refresh or overscroll bounce (see mission-phone.css).
  const isPlaying = phase === 'playing' || phase === 'submitting';
  useEffect(() => {
    if (!isPlaying) return undefined;
    const root = document.documentElement;
    root.classList.add('is-mission-playing');
    return () => root.classList.remove('is-mission-playing');
  }, [isPlaying]);

  useEffect(() => {
    setPhase('intro');
    setResult(null);
    setEnded(null);
    setPlayed(null);
    attemptIdRef.current = null;
  }, [missionId]);

  useEffect(() => {
    const channel = openChannel();
    channelRef.current = channel;
    if (!channel) return undefined;
    channel.onmessage = (event) => {
      const note = event.data;
      if (note?.type !== 'mission-started' || note.tabId === TAB_ID || note.missionId !== missionId) return;
      if (phaseRef.current === 'playing') {
        attemptIdRef.current = null;
        setEnded(ENDED_MESSAGES.attempt_replaced);
        setPhase('ended');
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [missionId]);

  /*
   * Keep alive: while a level is open and the tab is visible, a quiet ping
   * every few minutes (and on coming back to the tab) keeps the session
   * active. A session that already timed out shows the banner at once.
   */
  useEffect(() => {
    if (phase !== 'playing' || timedOut) return undefined;
    let stopped = false;
    const ping = () => {
      const id = attemptIdRef.current;
      if (!id || document.visibilityState !== 'visible') return;
      pingAttempt(id).catch((err) => {
        if (stopped || attemptIdRef.current !== id) return;
        if (err.code === 'attempt_expired') setTimedOut(true);
      });
    };
    ping();
    const timer = window.setInterval(ping, KEEP_ALIVE_MS);
    document.addEventListener('visibilitychange', ping);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [phase, timedOut, attemptKey]);

  // "Leave this mission?" for every way out of a run in progress (every game type).
  const exit = useExitGuard({
    phase,
    result,
    saved: data ? AUTOSAVE_GAMES.includes(missionGameType(data.module, data.mission)) : false,
    stageRef,
    backTo: data ? (data.moduleMission?.path ?? `/student/modules/${data.module._id}`) : '/student/modules',
    runKey: `${missionId}:${attemptKey}`,
    resumed: Boolean(resume),
    onOpen: () => sound.click(),
  });

  if (isLoading && !data) return <div className="mission-page"><LoadingState label="Preparing mission…" /></div>;
  if (error) {
    return (
      <div className="mission-page">
        <ErrorState error={error} onRetry={reload} backTo="/student/modules" />
      </div>
    );
  }

  const { module, lesson, totalLevels, totalXP, bestScore, moduleMission } = data;
  const mission = played ? { ...data.mission, ...played } : data.mission;
  const mapPath = moduleMission?.path ?? `/student/modules/${module._id}`;
  const gameType = missionGameType(module, mission);
  const scenarioGame = gameType === GAME_TYPES.DECISION_MAKING && module.moduleNumber === 1;
  const Game = scenarioGame ? ScenarioGame : GAMES[gameType];
  const use3D = Boolean(GAMES_3D[gameType]) && !scenarioGame;
  const intro = buildIntro({ gameType, mission, lesson, totalLevels, moduleMission, moduleNumber: module.moduleNumber });
  const autosaves = AUTOSAVE_GAMES.includes(gameType);
  const savedRun = autosaves && phase === 'intro' ? readRun(runKey) : null;

  /** Continue the saved run: the same server attempt and seed, rebuilt from its log. */
  const resumeRun = async () => {
    if (!savedRun || isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);
    try {
      setPlayed(contentOf(await getAttemptMission(savedRun.attemptId)));
    } catch {
      // Offline, or the play has ended: the game itself says so on its next request.
      setPlayed(null);
    } finally {
      isStartingRef.current = false;
      setIsStarting(false);
    }
    attemptIdRef.current = savedRun.attemptId;
    setRunAttemptId(savedRun.attemptId);
    setSeed(savedRun.seed);
    setResume({ log: savedRun.log, day: savedRun.day, labelling: savedRun.labelling ?? null, clinic: savedRun.clinic ?? null, pest: savedRun.pest ?? null });
    setOpenTutorial(false);
    setLabelling(savedRun.labelling?.cards ? { cards: savedRun.labelling.cards } : null);
    startedAt.current = Date.now();
    sound.start();
    setEnded(null);
    setTimedOut(false);
    setResult(null);
    setAttemptKey((key) => key + 1);
    setPhase('playing');
  };

  /** Restart level (after a time out): a new attempt, keeping the Plant Clinic journal. */
  const restartLevel = () => start({ carry: gameType === GAME_TYPES.PLANT_CLINIC ? journalOf(runKey) : null });

  /*
   * A game's request was refused because the attempt ended. A time out keeps
   * the stage and shows the banner; any other end shows the ended screen.
   */
  const handleAttemptEnded = (code) => {
    if (code === 'attempt_expired') {
      setTimedOut(true);
      return;
    }
    attemptIdRef.current = null;
    clearRun(runKey);
    setEnded(ENDED_MESSAGES[code] ?? ENDED_MESSAGES.attempt_invalid);
    setPhase('ended');
  };

  /*
   * Starting asks the server for a fresh attempt first. Only then does the
   * game appear, so what the student plays is always the attempt the server
   * will accept. `isStarting` keeps the current screen up meanwhile.
   */
  const start = async ({ tutorial = false, carry = null } = {}) => {
    if (isStartingRef.current) return;
    setOpenTutorial(tutorial);
    isStartingRef.current = true;
    setIsStarting(true);
    try {
      const started = await startMissionAttempt(missionId, data.mission.contentVersionId ?? null);
      setPlayed(started.mission ? contentOf(started.mission) : null);
      attemptIdRef.current = started.attemptId;
      setRunAttemptId(started.attemptId);
      setLabelling(started.labelling ?? null);
      setSeed(started.seed ?? null);
      // A new attempt replaces any saved run on the server, so the save goes too.
      clearRun(runKey);
      // Restart level after a time out: the student's journal comes along as drafts.
      setResume(carry ? { log: [], clinic: carry } : null);
      setTimedOut(false);
      channelRef.current?.postMessage({ type: 'mission-started', missionId, tabId: TAB_ID });
      startedAt.current = Date.now();
      sound.start();
      setEnded(null);
      setResult(null);
      setAttemptKey((key) => key + 1);
      setPhase('playing');
    } catch (err) {
      toast.error(err.message);
    } finally {
      isStartingRef.current = false;
      setIsStarting(false);
    }
  };

  /*
   * With { stay: true } (the Module 4 labelling games) the game keeps its
   * stage on screen and shows the result itself: the attempt is submitted the
   * same way, and the result is returned to the game instead of opening the
   * result screen (the game's "See results" opens it).
   */
  const handleComplete = async (gameAnswers, _extra, options = {}) => {
    const stay = Boolean(options.stay);
    // One submission per attempt, however fast the button is pressed.
    if (isSubmittingRef.current || !attemptIdRef.current) return undefined;
    isSubmittingRef.current = true;
    if (!stay) setPhase('submitting');
    setAnswers(gameAnswers);
    try {
      const attemptResult = await submitAttempt({
        studentId: user._id,
        missionId,
        attemptId: attemptIdRef.current,
        answers: gameAnswers,
        // The time the exit dialog was open is not playing time.
        timeSpentSeconds: Math.max(0, Date.now() - startedAt.current - exit.pausedMs.current) / 1000,
      });
      attemptIdRef.current = null;
      clearRun(runKey);
      setResult(attemptResult);
      if (stay) return attemptResult;
      setPhase('result');
      reload();
      return attemptResult;
    } catch (err) {
      if (err.code === 'attempt_expired') {
        // The answers stay on screen; the banner offers Restart level.
        setTimedOut(true);
        if (stay) throw err;
        setPhase('playing');
        return undefined;
      }
      if (ATTEMPT_ENDED_CODES.includes(err.code)) {
        attemptIdRef.current = null;
        clearRun(runKey);
        setEnded(ENDED_MESSAGES[err.code] ?? ENDED_MESSAGES.attempt_invalid);
        setPhase('ended');
        return undefined;
      }
      // The game on the stage shows the error and offers to send again.
      if (stay) throw err;
      // Nothing was recorded (too fast, offline, a server error): the answers are still on screen to send again.
      toast.error(err.message);
      setPhase('playing');
      return undefined;
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <div className={`mission-page mission-page--${gameType} ${phase === 'playing' || phase === 'submitting' ? 'mission-page--playing' : ''}`}>
      <header className="mission-topbar">
        <Link to={mapPath} className="mission-topbar__back" aria-label="Back to the level map">
          <Icon name="arrow-left" size={20} />
        </Link>
        <Link to="/student" className="mission-topbar__logo" aria-label="AgriCore dashboard"><Logo compact /></Link>
        <nav className="mission-topbar__crumbs" aria-label="Breadcrumb">
          <span className="hide-sm">Principles of Crop Protection I</span>
          <Icon name="chevron-right" size={14} className="hide-sm" />
          <span className="hide-sm">{moduleMission?.title ?? `Module ${module.moduleNumber}: ${module.title}`}</span>
          <Icon name="chevron-right" size={14} className="hide-sm" />
          <strong>{moduleMission ? `Level ${mission.levelNumber}` : lesson.title}</strong>
        </nav>
        <div className="mission-topbar__right">
          {/* A game may put its own "?" tutorial button here (the Plant Clinic does). */}
          <span id="mission-topbar-slot" className="mission-topbar__slot" />
          <MissionSoundControl />
          <XPPill xp={result?.totalXP ?? totalXP} prefix="" />
          <Avatar firstName={user.firstName} lastName={user.lastName} size={34} src={user.avatarUrl} />
        </div>
      </header>

      <main className="mission-main" ref={mainRef}>
        {phase === 'intro' && (
          <MissionIntro
            intro={intro}
            settings={mission.settings ?? null}
            lessonTo={`/student/lessons/${lesson._id}`}
            backTo={mapPath}
            bestScore={bestScore}
            onStart={() => start()}
            passed={Boolean(data.isPassed)}
            startLabel={savedRun?.clinic?.completed && !data.isPassed ? 'Retry level' : savedRun ? (LABELLING_GAMES.includes(gameType) || gameType === GAME_TYPES.PLANT_CLINIC || gameType === GAME_TYPES.PEST_ID ? 'Start again' : 'Start a new season') : null}
            isStarting={isStarting}
            resume={savedRun ? {
              label: savedRun.clinic?.completed ? 'See my results' : gameType === GAME_TYPES.DRAG_AND_DROP || gameType === GAME_TYPES.PLANT_CLINIC || gameType === GAME_TYPES.PEST_ID ? 'Resume level' : gameType === GAME_TYPES.PHOTO_LABELLING ? `Resume (photo ${savedRun.week ?? 1})` : `Resume season (week ${savedRun.week ?? 1})`,
              onResume: resumeRun,
            } : null}
            onTutorial={intro.tutorial ? () => start({ tutorial: true }) : null}
          />
        )}

        {phase === 'ended' && ended && (
          <section className="mission-intro mission-ended anim-scale-in" role="alert">
            <div className="mission-intro__badge">
              <Icon name="info" size={32} />
            </div>
            <h1>{ended.title}</h1>
            <p className="text-muted">{ended.message}</p>
            <div className="mission-intro__actions">
              <Button variant="secondary" icon="arrow-left" to={mapPath}>Back to the level map</Button>
              {ended.reload ? (
                <Button size="lg" icon="refresh" onClick={() => window.location.reload()}>Reload page</Button>
              ) : (
                <Button size="lg" icon="refresh" onClick={start} isLoading={isStarting} disabled={isStarting}>Restart mission</Button>
              )}
            </div>
          </section>
        )}

        {phase === 'playing' && timedOut && (
          <div className="mission-timeout" role="status">
            <Icon name="info" size={20} />
            <p>Your session timed out. Tap Restart level to continue.</p>
            <Button icon="refresh" onClick={restartLevel} isLoading={isStarting} disabled={isStarting}>Restart level</Button>
          </div>
        )}

        {(phase === 'playing' || phase === 'submitting') && (
          <div ref={stageRef} className={`mission-stage ${phase === 'submitting' ? 'is-submitting' : ''}`}>
            <MissionPauseContext.Provider value={Boolean(exit.ask)}>
            {use3D && webgl ? (
              <Fallback2D key={attemptKey} fallback={<Game key={attemptKey} mission={mission} module={module} totalLevels={totalLevels} onComplete={handleComplete} seed={seed} />}>
                <Suspense fallback={<Loading3D />}>
                  {(() => {
                    const Game3D = GAMES_3D[gameType];
                    return <Game3D key={attemptKey} mission={mission} module={module} totalLevels={totalLevels} onComplete={handleComplete} calm={calm} seed={seed} />;
                  })()}
                </Suspense>
              </Fallback2D>
            ) : (
              <>
                {use3D && <SimpleViewNote reason="no-webgl" />}
                {/* The inspection and farm games are their own canvas games, with no 3D version. */}
                <Suspense fallback={<LoadingState label="Loading the farm…" />}>
                  <Game
                    key={attemptKey}
                    mission={mission}
                    module={module}
                    totalLevels={totalLevels}
                    onComplete={handleComplete}
                    seed={seed}
                    {...(autosaves ? { resume, autosave: { key: runKey, attemptId: runAttemptId } } : {})}
                    {...(gameType === GAME_TYPES.IPM_FARM ? { openTutorial } : {})}
                    {...(gameType === GAME_TYPES.PLANT_CLINIC || gameType === GAME_TYPES.PEST_ID ? { attempt: { id: runAttemptId }, openTutorial, onAttemptEnded: handleAttemptEnded } : {})}
                    {...(gameType === GAME_TYPES.PLANT_CLINIC ? {
                      // The level completes by itself and shows its own result panel (no second result screen):
                      // its end buttons include Retry level, which starts a fresh attempt.
                      onRetry: start,
                      isRetrying: isStarting,
                      bestScore,
                    } : {})}
                    {...(LABELLING_GAMES.includes(gameType) ? {
                      attempt: { id: runAttemptId, labelling },
                      // The level's end is shown on the stage: Retry level starts a fresh attempt, See results opens the result screen.
                      onRetry: start,
                      isRetrying: isStarting,
                      onShowResult: () => setPhase('result'),
                    } : {})}
                  />
                </Suspense>
              </>
            )}
            </MissionPauseContext.Provider>
            {phase === 'submitting' && <LoadingState label="Scoring your mission…" />}
          </div>
        )}

        {phase === 'result' && result && (
          <MissionResult result={result} answers={answers} mission={mission} module={module} onRetry={start} isRetrying={isStarting} />
        )}
      </main>

      {exit.ask && (
        <ExitDialog
          saved={autosaves}
          onStay={exit.stay}
          onLeave={exit.leave}
          returnFocus={() => document.querySelector('.mission-topbar__back')}
        />
      )}

    </div>
  );
}
