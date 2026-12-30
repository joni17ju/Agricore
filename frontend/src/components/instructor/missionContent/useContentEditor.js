import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { discardLevelDraft, getLevelContent, publishLevel, resetLevel, restoreLevelVersion, saveLevelDraft } from '../../../services/missionContentService.js';
import { applyChanges, cleanChanges, contentProblems, describeContent, xpProblem, xpTotals } from '../../../utils/missionContent.js';

/** A draft is saved this long after the last change. */
export const AUTOSAVE_MS = 1500;
const MAX_UNDO = 100;
const NOTHING = Object.freeze({ changes: [], maxXP: null });
const workOf = (v) => (v ? { changes: v.changes.map(({ key, value }) => ({ key, value })), maxXP: v.maxXP ?? null } : NOTHING);
const textOf = (work) => JSON.stringify([[...work.changes].sort((a, b) => (a.key < b.key ? -1 : 1)), work.maxXP]);

/**
 * One level in the mission content editor: what the server has (`level`),
 * what is on screen now (`data`, `maxXP`), undo and redo, and the draft that
 * saves itself. Only the changes on top of the built-in level are kept.
 */
export function useContentEditor(missionId) {
  const [level, setLevel] = useState(null);
  const [error, setError] = useState(null);
  const [work, setWork] = useState(NOTHING);
  const [stacks, setStacks] = useState({ past: [], future: [] });
  const [save, setSave] = useState({ status: 'idle', at: null, message: '' });
  // What the server has of the draft, the newest work, and the save that is running now.
  const [savedNow, setSavedNow] = useState(() => textOf(NOTHING));
  const savedText = useRef(savedNow);
  const markSaved = useCallback((text) => { savedText.current = text; setSavedNow(text); }, []);
  const latest = useRef({ level: null, work: NOTHING });
  const running = useRef(null);

  const open = useCallback((view) => {
    const next = workOf(view.draft ?? view.current);
    markSaved(textOf(next));
    latest.current = { level: view, work: next };
    setLevel(view);
    setWork(next);
    setStacks({ past: [], future: [] });
    setSave({ status: view.draft ? 'saved' : 'idle', at: view.draft?.updatedAt ?? null, message: '' });
  }, [markSaved]);

  const load = useCallback(async () => {
    setError(null);
    try {
      open(await getLevelContent(missionId));
    } catch (err) {
      setError(err);
    }
  }, [missionId, open]);
  useEffect(() => { setLevel(null); load(); }, [load]);

  // Only new work, another level or new terms make new data: a save must not draw the game screen again under an open text box.
  const { base = null, gameType = null, terms } = level ?? {};
  const ctx = useMemo(() => ({ terms: terms ?? undefined }), [terms]);
  const data = useMemo(() => (base ? applyChanges(gameType, base, work.changes, ctx) : null), [base, gameType, work, ctx]);
  const maxXP = level ? work.maxXP ?? level.defaultXP : 0;
  const content = useMemo(() => (level ? describeContent(level.gameType, data, ctx) : { views: [], fields: [], locked: [] }), [level, data, ctx]);
  const problems = useMemo(() => (level ? contentProblems({ gameType: level.gameType, base: level.base, data, maxXP, ctx }) : []), [level, data, maxXP, ctx]);
  const xp = useMemo(() => (level ? xpTotals(level.levels.map((l) => (String(l.missionId) === String(level.missionId) ? { ...l, maxXP } : l))) : null), [level, maxXP]);
  const isDirty = Boolean(level) && textOf(work) !== savedNow;

  /** Puts new work on screen; the one before goes on the undo list. */
  const commit = useCallback((next) => {
    const now = latest.current.work;
    if (textOf(next) === textOf(now)) return;
    latest.current.work = next;
    setStacks((s) => ({ past: [...s.past, now].slice(-MAX_UNDO), future: [] }));
    setWork(next);
  }, []);

  /** Changes one field. Answers '' when it is kept, else what is wrong with the value. */
  const setField = useCallback((key, value) => {
    const { level: l, work: now } = latest.current;
    const terms = { terms: l.terms ?? undefined };
    const r = cleanChanges(l.gameType, l.base, [...now.changes.filter((c) => c.key !== key), { key, value }], terms);
    const own = r.errors.find((e) => e.key === key);
    if (own) return own.message;
    if (r.errors.length) {
      const label = describeContent(l.gameType, applyChanges(l.gameType, l.base, now.changes, terms), terms).fields.find((f) => f.key === r.errors[0].key)?.label ?? 'another part';
      return `"${label}" uses this choice. Change that first.`;
    }
    commit({ ...now, changes: r.changes });
    return '';
  }, [commit]);

  const setXp = useCallback((value) => {
    const bad = xpProblem(value);
    if (bad) return bad;
    const { level: l, work: now } = latest.current;
    commit({ ...now, maxXP: value === l.defaultXP ? null : value });
    return '';
  }, [commit]);

  const stacksRef = useRef(stacks);
  useEffect(() => { stacksRef.current = stacks; }, [stacks]);
  const undo = useCallback(() => {
    const { past, future } = stacksRef.current;
    if (!past.length) return;
    const now = latest.current.work;
    latest.current.work = past[past.length - 1];
    setWork(latest.current.work);
    setStacks({ past: past.slice(0, -1), future: [now, ...future] });
  }, []);
  const redo = useCallback(() => {
    const { past, future } = stacksRef.current;
    if (!future.length) return;
    const now = latest.current.work;
    [latest.current.work] = future;
    setWork(latest.current.work);
    setStacks({ past: [...past, now], future: future.slice(1) });
  }, []);

  /** Saves the draft now (also what autosave calls). One save at a time; a change made meanwhile is saved after it. */
  const saveNow = useCallback(async () => {
    if (running.current) {
      await running.current;
      if (textOf(latest.current.work) === savedText.current) return true;
    }
    const { level: l, work: now } = latest.current;
    if (!l || textOf(now) === savedText.current) return true;
    setSave((s) => ({ ...s, status: 'saving', message: '' }));
    const run = (async () => {
      try {
        const same = textOf(now) === textOf(workOf(l.current));
        // Back to what students see now: the draft is not needed any more.
        const view = same ? await discardLevelDraft(l.missionId, l.revision) : await saveLevelDraft(l.missionId, { ...now, revision: l.revision });
        const next = { ...latest.current.level, draft: view.draft, revision: view.revision, status: view.status, hasDraft: view.hasDraft };
        latest.current.level = next;
        markSaved(textOf(now));
        setLevel(next);
        setSave({ status: 'saved', at: new Date().toISOString(), message: '' });
        return true;
      } catch (err) {
        setSave({ status: err.code === 'content_conflict' ? 'conflict' : 'error', at: null, message: err.message });
        return false;
      } finally {
        running.current = null;
      }
    })();
    running.current = run;
    return run;
  }, [markSaved]);

  // Autosave. A conflict waits for the person to choose; an error is tried again with the next change or "Save draft".
  useEffect(() => {
    if (!level || !isDirty || save.status === 'conflict') return undefined;
    const timer = setTimeout(saveNow, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [level, work, isDirty, save.status, saveNow]);

  /** Conflict: keep what is on this screen, on top of what the other person saved. */
  const keepMine = useCallback(async () => {
    try {
      const view = await getLevelContent(missionId);
      latest.current.level = view;
      markSaved(textOf(workOf(view.draft ?? view.current)));
      setLevel(view);
      setSave({ status: 'idle', at: null, message: '' });
    } catch (err) {
      setSave({ status: 'error', at: null, message: err.message });
    }
  }, [missionId, markSaved]);

  /** Actions that make a new version. The draft on screen is saved first, so nothing is lost if the server says no. */
  const act = useCallback(async (request) => {
    if (running.current) await running.current;
    const view = await request(latest.current.level, latest.current.work);
    open(view);
    return view;
  }, [open]);
  const publish = useCallback(() => act((l, now) => publishLevel(l.missionId, { ...now, revision: l.revision })), [act]);
  const restore = useCallback((number) => act((l) => restoreLevelVersion(l.missionId, number, l.revision)), [act]);
  const reset = useCallback(() => act((l) => resetLevel(l.missionId, l.revision)), [act]);
  const discard = useCallback(() => act((l) => discardLevelDraft(l.missionId, l.revision)), [act]);
  const setTerms = useCallback((terms) => {
    latest.current.level = { ...latest.current.level, terms };
    setLevel(latest.current.level);
  }, []);

  return {
    level, error, reload: load, data, maxXP, content, problems, xp, save, isDirty,
    // Different from what students get now (saved as a draft or not).
    canPublish: Boolean(level) && textOf(work) !== textOf(workOf(level?.current)),
    canUndo: stacks.past.length > 0, canRedo: stacks.future.length > 0,
    setField, setXp, undo, redo, saveNow, keepMine, publish, restore, reset, discard, setTerms,
  };
}
