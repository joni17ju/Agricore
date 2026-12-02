/**
 * Choosing a card in the Module 1 game, as a small reducer (tested):
 *   select   a card: it is lifted (tapping the lifted card again confirms it);
 *   switch   with the arrow keys: the next or previous card is lifted instead;
 *   unselect (Escape, "Pick a different card"): back to the hand;
 *   confirm  the lifted card (the Confirm button, Enter, or a second tap).
 * Once a card is confirmed nothing else changes until the next scenario (reset).
 */
export const initialPick = Object.freeze({ selected: null, confirmed: null });

export function pickReducer(state, action) {
  if (action.type === 'reset') return initialPick;
  if (state.confirmed) return state;
  switch (action.type) {
    case 'select':
      if (!action.id) return state;
      return state.selected === action.id ? { ...state, confirmed: action.id } : { ...state, selected: action.id };
    case 'switch': {
      const ids = action.ids ?? [];
      if (!ids.length) return state;
      const at = ids.indexOf(state.selected);
      const next = at < 0 ? (action.dir > 0 ? 0 : ids.length - 1) : (at + (action.dir > 0 ? 1 : -1) + ids.length) % ids.length;
      return { ...state, selected: ids[next] };
    }
    case 'unselect':
      return { ...state, selected: null };
    case 'confirm':
      return state.selected ? { ...state, confirmed: state.selected } : state;
    default:
      return state;
  }
}
