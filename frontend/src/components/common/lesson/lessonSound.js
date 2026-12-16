import { createMissionSoundEngine } from '../../missions/sound/missionSounds.js';

/**
 * Small sounds for lesson steps, from the same engine and the same saved
 * sound setting as the missions (agricore.mission-sound). Muted there means
 * silent here. Call only from a tap or click: browsers block audio before one.
 */
const STORAGE_KEY = 'agricore.mission-sound';
let engine = null;

function settings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    return {
      muted: typeof saved?.muted === 'boolean' ? saved.muted : false,
      volume: typeof saved?.volume === 'number' ? Math.min(0.6, Math.max(0, saved.volume)) : 0.4,
    };
  } catch {
    return { muted: false, volume: 0.4 };
  }
}

/** Plays 'correct', 'chime' or 'badge'. Never throws. */
export function playLessonSound(name) {
  try {
    const { muted, volume } = settings();
    if (muted || typeof window === 'undefined') return;
    engine ??= createMissionSoundEngine();
    engine.unlock();
    engine.setVolume(volume);
    // The context may need a moment to start after the first unlock.
    window.setTimeout(() => engine.play(name), 30);
  } catch {
    // A sound must never break the lesson.
  }
}
