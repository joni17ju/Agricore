import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../../context/AuthContext.jsx';
import { useMissionSound } from '../../sound/MissionSound.jsx';
import { DEFAULT_MIX, createAudioManager } from './audioManager.js';

/* Development only: every sound the game plays is listed in window.__m1audio (for checks in the browser). */
const DEV_OPTIONS = import.meta.env?.DEV && typeof window !== 'undefined'
  ? { onEvent: (e) => { (window.__m1audio ??= []).push(e); } }
  : {};

const KEY = (userId) => `agricore.m1audio.${userId}`;
export const DEFAULT_AUDIO_SETTINGS = Object.freeze({ ...DEFAULT_MIX, readAloud: false, blips: true });

function readSettings(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY(userId)) ?? 'null');
    return { ...DEFAULT_AUDIO_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

/**
 * The Module 1 game's audio: one manager for the life of the game, following
 * the mission's single global mute and volume (the header speaker), with the
 * student's own layer volumes and voice options (saved on this device).
 * Nothing plays before the first tap or key; everything pauses while the tab
 * is hidden and stops when the student leaves. `off`: no sound at all (the
 * mission content editor).
 */
export function useScenarioAudio({ off = false } = {}) {
  const { user } = useAuth();
  const userId = user?._id ?? 'guest';
  const global = useMissionSound();
  const [audio, setAudio] = useState(() => createAudioManager(DEV_OPTIONS));
  const [settings, setSettings] = useState(() => readSettings(userId));
  const [unlocked, setUnlocked] = useState(false);

  // One global mute: the header speaker and the panel's master switch are the same setting.
  const globalMuted = global.enabled ? global.muted : false;
  useEffect(() => {
    audio.setMuted(globalMuted);
    // The header slider goes to 0.6; the game's master is that share of full volume.
    audio.setMasterVolume(global.enabled ? Math.min(1, (global.volume ?? 0.4) / 0.6) : 1);
  }, [audio, globalMuted, global.enabled, global.volume]);
  useEffect(() => {
    audio.setMix({ music: settings.music, voice: settings.voice, ambience: settings.ambience, sfx: settings.sfx });
  }, [audio, settings]);

  useEffect(() => {
    // A closed manager cannot be reopened (React may unmount and remount in development): make a new one.
    if (audio.state.closed) {
      setAudio(createAudioManager(DEV_OPTIONS));
      return undefined;
    }
    if (off) return undefined;
    const unlock = () => {
      if (audio.unlock()) setUnlocked(true);
    };
    // The Start button was the first tap: browsers that track it let the audio start right away
    // (Safari, which does not, unlocks on the next tap).
    if (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive) unlock();
    const onVisibility = () => (document.hidden ? audio.suspend() : audio.resume());
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', audio.suspend);
    return () => {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', audio.suspend);
      audio.close();
    };
  }, [audio, off]);

  const update = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      try {
        window.localStorage.setItem(KEY(userId), JSON.stringify(next));
      } catch {
        // Storage blocked: the settings last for this visit only.
      }
      return next;
    });
  }, [userId]);

  /** A short vibration on phones that support it (never when muted). */
  const buzz = useCallback((pattern) => {
    if (globalMuted) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Not supported.
    }
  }, [globalMuted]);

  return { audio, settings, update, unlocked, muted: globalMuted, setMuted: global.setMuted ?? (() => {}), buzz };
}
