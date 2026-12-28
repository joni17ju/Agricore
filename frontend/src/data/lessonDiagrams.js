/**
 * Lesson pictures that are our own diagrams, and the height of each drawing
 * (all are 1600 wide). Written by backend/scripts/build-lesson-diagrams.js:
 * do not edit by hand.
 */
const HEIGHTS = {
  'module-1/w02-fig1-world-population-top-20-countries.jpg': 2745,
  'module-1/w02-fig2-world-population-past-present-future.png': 1810,
  'module-2/w03-fig1-disease-triangle.png': 1600,
  'module-2/w04-fig1-causes-of-disease.jpg': 2100,
  'module-2/w05-fig1-disease-cycle.png': 2430,
  'module-3/w08-fig1-metamorphosis.png': 2150,
  'module-3/w09-fig1-insect-orders.png': 3140,
  'module-3/w11-fig1-natural-enemies.png': 3420,
  'module-4/w13-fig1-weed-depends-on-place.png': 1855,
  'module-4/w13-fig2-vegetative-propagules.png': 2065,
  'module-4/w13-fig3-pest-groups-weed-injury.png': 2620,
  'module-4/w13-fig7-w-pattern-quadrats.png': 1700,
  'module-4/w14-fig1-ways-of-classifying-weeds.png': 2310,
  'module-4/w14-fig2-weed-life-cycles.png': 2400,
  'module-4/w14-fig3-grasses-sedges-broadleaves.png': 2740,
  'module-4/w14-fig4-vegetative-structures.png': 2900,
  'module-4/w14-fig5-reproduction-from-seed.png': 1645,
  'module-4/w14-fig6-pressing-and-mounting.png': 3005,
  'module-4/w14-fig7-critical-period.png': 2540,
  'module-4/w14-fig8-weed-shift.png': 2690,
  'module-4/w15-fig1-invasion-stages.png': 2930,
  'module-4/w15-fig2-invasion-curve.png': 2460,
  'module-4/w15-fig3-introduction-pathways.png': 2070,
  'module-4/w15-fig4-golden-apple-snail.png': 2950,
  'module-4/w15-fig5-cocolisap-timeline.png': 3040,
  'module-5/w16-fig1-seven-step-diagnosis.png': 2770,
  'module-5/w16-fig2-disease-triangle.png': 1890,
  'module-5/w16-fig3-component-factors.png': 2665,
  'module-5/w16-fig4-ipm-decision-cycle.png': 1575,
  'module-5/w16-fig5-eil-and-threshold.png': 2140,
  'module-5/w16-fig6-ipm-tactics-pyramid.png': 1900,
  'module-5/w17-fig1-pesticide-treadmill.png': 1745,
  'module-5/w17-fig2-pest-management-milestones.png': 2225,
  'module-5/w17-fig4-four-considerations.png': 2005,
  'module-5/w17-fig5-safe-pesticide-use.png': 2655,
  'module-5/w17-fig6-partial-budget.png': 1635,
  'module-2/w04-fig2-biotic-causes-examples.jpg': 2635,
  'module-3/w07-fig1-insect-and-mite.jpg': 2895,
};
const BASE = '/images/lessons/';

/** Who took the photos in a figure (the full list is on the Photo credits page). */
const CREDITS = {
  'module-2/w04-fig2-biotic-causes-examples.jpg': "Photos: Nozaki Michio (JIRCAS Photo Archive) (CC BY 2.0); Swarochi Tathagath (CC BY 4.0); Jeevan Jose, Kerala, India (CC BY-SA 4.0); Loadmaster (David R. Tribble) (CC BY-SA 3.0); Dominik Maximilián Ramík (CC BY 4.0); William Wergin and Richard Sayre, USDA-ARS (colorized by Stephen Ausmus) (CC BY 2.0)",
  'module-3/w07-fig1-insect-and-mite.jpg': "Photos: Charles J. Sharp (CC BY-SA 4.0); Gilles San Martin from Namur, Belgium (CC BY-SA 2.0)",
};

/** The drawing that stands in for a stored picture URL, or null. */
export function diagramFor(src) {
  if (!src?.startsWith(BASE)) return null;
  const height = HEIGHTS[src.slice(BASE.length)];
  return height ? { src: src.replace(/\.(png|jpe?g)$/, '.svg'), width: 1600, height } : null;
}

/** The credit line of a figure made of photos, or null. */
export const diagramCredit = (src) => CREDITS[src?.slice(BASE.length)] ?? null;
