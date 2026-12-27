/**
 * Which photo licenses ask for a credit. CC0 and public domain need none;
 * CC BY, CC BY-SA and the like do. Used by the (i) button (PhotoInfo.jsx),
 * the Photo credits page and the tests.
 */
const FREE = /^\s*(CC0|CC-?Zero|Public domain|PD\b|PDM|No known copyright)/i;
const LICENCE_IN_TEXT = /(CC BY(?:-NC)?(?:-SA|-ND)?\s*\d\.\d|CC0(?: 1\.0)?|Public domain)/i;

/** True when a license asks for a credit (anything but CC0 or public domain). */
export const needsCredit = (licence) => Boolean(licence) && !FREE.test(licence);

/** The license named inside a free credit text, such as "A. Name, CC BY-SA 4.0". */
export const licenceIn = (text) => LICENCE_IN_TEXT.exec(text ?? '')?.[1] ?? null;

/** The Creative Commons page of a "CC BY ..." license, else null. */
export function licenceUrlOf(licence) {
  const m = /CC BY((?:-NC)?(?:-SA|-ND)?)\s*(\d\.\d)/i.exec(licence ?? '');
  return m ? `https://creativecommons.org/licenses/by${m[1].toLowerCase()}/${m[2]}/` : null;
}
