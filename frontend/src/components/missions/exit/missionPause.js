import { createContext, useContext } from 'react';

/**
 * True while the mission is paused by the shell (the "Leave this mission?"
 * dialog is open). Timers and the farm clock read it and stop, so the time
 * the dialog is open never counts against the student.
 */
export const MissionPauseContext = createContext(false);
export const useMissionPaused = () => useContext(MissionPauseContext);
