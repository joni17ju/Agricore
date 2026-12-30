import { createContext, useContext } from 'react';

/**
 * Edit mode of the mission games (the mission content editor).
 *
 * The games are the same components students play. In edit mode the editor
 * puts this context around them, and a game marks the parts that can be
 * changed:
 *
 *   const ed = useEditMarks();
 *   <h2 {...ed('title')}>{data.title}</h2>
 *
 * Outside the editor `ed()` gives nothing, so a student's page has no trace of
 * it. In the editor it gives the key of the field; the frame around the game
 * (EditStage.jsx) catches every click and key press, so no tool, timer or
 * button of the game ever runs.
 */
const EditMode = createContext(null);
export const EditModeProvider = EditMode.Provider;
export const useEditMode = () => useContext(EditMode);

const none = () => undefined;
export function useEditMarks() {
  const edit = useContext(EditMode);
  return edit ? edit.mark : none;
}
