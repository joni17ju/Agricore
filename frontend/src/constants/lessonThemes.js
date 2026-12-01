/**
 * Lesson themes: how a lesson page looks to students.
 *
 * A lesson stores one key (`lesson.theme`). A theme is a set of colours and a
 * few style flags, applied as CSS variables on the lesson reader's container
 * only (see lessonThemeStyle and LessonDocument). The reader stylesheet
 * (components/common/lesson/lesson.css) reads the same variables, so a theme
 * never needs its own stylesheet, and the rest of the app is untouched.
 *
 * The keys are mirrored in backend/constants/lessonThemes.js; a backend test
 * checks the two lists match and that every theme's text meets WCAG AA.
 *
 * Plain data and functions only (no JSX, no imports): the backend test
 * imports this file directly.
 */

export const DEFAULT_LESSON_THEME = 'classic';

/** Heading fonts: the two families the app already loads, plus a web-safe slab stack. */
export const LESSON_THEME_FONTS = Object.freeze({
  serif: "'Source Serif 4', 'Source Serif Pro', Georgia, Cambria, 'Times New Roman', serif",
  sans: "'Source Sans 3', 'Source Sans Pro', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif",
  slab: "Rockwell, 'Rockwell Nova', 'Roboto Slab', 'Zilla Slab', 'DejaVu Serif', Georgia, serif",
});

/** How section headings are set; every style keeps the section number. */
export const LESSON_HEADING_STYLES = Object.freeze(['numbered', 'underlined', 'boxed', 'centered', 'smallcaps']);

/*
 * Colour roles (each theme sets all of them):
 *   paper        page background around the sheet, and the objectives box in most themes
 *   surface      the lesson sheet
 *   ink / inkSoft / inkMuted   body text, secondary text, small labels
 *   heading      headings and the lesson title
 *   accent       links, labels, rules that mark things (callout bar, objectives line)
 *   accentMuted  list markers
 *   rule         thin dividers
 *   listRule     the rule down the left of a bullet list
 *   highlight    the soft underline behind bold key terms
 *   number       objective numbers
 *   objectivesBg / objectivesLine   the learning objectives box and its top line
 *   tableHead / tableBorder         table header row and cell borders
 *   calloutBg    notes and key-idea boxes
 *   headingBox   the band behind headings in the "boxed" style
 *   warning / warningBg             warning callouts
 *   figureBg     the plate behind images
 */
const THEMES = [
  {
    key: 'classic',
    name: 'Classic',
    description: 'Warm cream paper and deep green, the original AgriCore look.',
    headingFont: 'serif',
    headingStyle: 'numbered',
    colors: {
      paper: '#f6f2e8', surface: '#fffcf6', ink: '#16261c', inkSoft: '#33453a', inkMuted: '#56655a',
      heading: '#143823', accent: '#1f5136', accentMuted: '#477258', rule: '#d9d0bb', listRule: 'rgba(31, 81, 54, 0.32)',
      highlight: 'rgba(176, 125, 34, 0.24)', number: '#7a5311', objectivesBg: '#f6f2e8', objectivesLine: '#1f5136',
      tableHead: '#ebe6da', tableBorder: '#d9d0bb', calloutBg: '#f6f2e8', headingBox: '#f1ecdf',
      warning: '#9a3d25', warningBg: '#f8ece6', figureBg: '#ffffff',
    },
  },
  {
    key: 'meadow',
    name: 'Meadow',
    description: 'Fresh light green with clean sans headings, underlined.',
    headingFont: 'sans',
    headingStyle: 'underlined',
    colors: {
      paper: '#eef6ea', surface: '#fbfdf8', ink: '#1b2a1e', inkSoft: '#34483a', inkMuted: '#4f6455',
      heading: '#1d5a2c', accent: '#2b6b3a', accentMuted: '#4d7d58', rule: '#cfe0c8', listRule: '#8cc296',
      highlight: 'rgba(120, 200, 110, 0.35)', number: '#2f6a1f', objectivesBg: '#e6f2df', objectivesLine: '#3f8f4c',
      tableHead: '#e3ece0', tableBorder: '#c9dcc2', calloutBg: '#edf6e8', headingBox: '#e6f2df',
      warning: '#9a3d25', warningBg: '#f8ece6', figureBg: '#ffffff',
    },
  },
  {
    key: 'field-notes',
    name: 'Field Notes',
    description: 'Kraft-paper notebook with slab headings in small capitals.',
    headingFont: 'slab',
    headingStyle: 'smallcaps',
    colors: {
      paper: '#efe6d2', surface: '#faf5e8', ink: '#2a2418', inkSoft: '#463d2c', inkMuted: '#5f5540',
      heading: '#3b3221', accent: '#6b4f1d', accentMuted: '#7d6a45', rule: '#d6c8a6', listRule: '#b59b63',
      highlight: 'rgba(214, 170, 60, 0.32)', number: '#6b4f1d', objectivesBg: '#f1e7cf', objectivesLine: '#6b4f1d',
      tableHead: '#e9dfc8', tableBorder: '#d0c19d', calloutBg: '#f3ebd8', headingBox: '#efe4c9',
      warning: '#913a22', warningBg: '#f5e6dc', figureBg: '#fffdf7',
    },
  },
  {
    key: 'harvest',
    name: 'Harvest',
    description: 'Golden grain tones; headings on a soft boxed band.',
    headingFont: 'serif',
    headingStyle: 'boxed',
    colors: {
      paper: '#f8eed8', surface: '#fffaf0', ink: '#2b2112', inkSoft: '#47391f', inkMuted: '#64533a',
      heading: '#6a3d0c', accent: '#8a4b0f', accentMuted: '#94683a', rule: '#e6d2a8', listRule: '#d39a45',
      highlight: 'rgba(235, 170, 50, 0.35)', number: '#8a4b0f', objectivesBg: '#f7e6c2', objectivesLine: '#b8741a',
      tableHead: '#f0e2c4', tableBorder: '#dcc697', calloutBg: '#fbefd6', headingBox: '#f7e6c2',
      warning: '#93361d', warningBg: '#f9e7dc', figureBg: '#ffffff',
    },
  },
  {
    key: 'soil',
    name: 'Soil',
    description: 'Earthy browns with numbered serif headings.',
    headingFont: 'serif',
    headingStyle: 'numbered',
    colors: {
      paper: '#ece3da', surface: '#f8f3ee', ink: '#2a1f18', inkSoft: '#45362c', inkMuted: '#5f4d40',
      heading: '#4a2c1a', accent: '#6e3b1f', accentMuted: '#7f5a44', rule: '#d4c4b4', listRule: '#a9825f',
      highlight: 'rgba(190, 120, 70, 0.28)', number: '#7a3d16', objectivesBg: '#efe4d8', objectivesLine: '#6e3b1f',
      tableHead: '#e6dacd', tableBorder: '#cdbba8', calloutBg: '#f1e8df', headingBox: '#eee3d6',
      warning: '#8f2f1c', warningBg: '#f4e3db', figureBg: '#fffdfa',
    },
  },
  {
    key: 'rice-paddy',
    name: 'Rice Paddy',
    description: 'Pale water green and teal with small-capital headings.',
    headingFont: 'sans',
    headingStyle: 'smallcaps',
    colors: {
      paper: '#e8f2ee', surface: '#f8fcfa', ink: '#17282a', inkSoft: '#2f4547', inkMuted: '#4a6163',
      heading: '#0f4d46', accent: '#106157', accentMuted: '#3f7770', rule: '#c6ddd6', listRule: '#7fbfb2',
      highlight: 'rgba(110, 200, 180, 0.32)', number: '#0f5c52', objectivesBg: '#e2f0eb', objectivesLine: '#138a7a',
      tableHead: '#dfebe7', tableBorder: '#c0d8d1', calloutBg: '#e9f4f0', headingBox: '#e0efe9',
      warning: '#93361d', warningBg: '#f8e8e0', figureBg: '#ffffff',
    },
  },
  {
    key: 'morning-dew',
    name: 'Morning Dew',
    description: 'Airy pale blue-green with centred headings.',
    headingFont: 'sans',
    headingStyle: 'centered',
    colors: {
      paper: '#eef4f7', surface: '#fbfdfe', ink: '#1a2730', inkSoft: '#34444f', inkMuted: '#4d5f6b',
      heading: '#1f4a5e', accent: '#1f5f78', accentMuted: '#4f7487', rule: '#d3e0e7', listRule: '#8fb7c9',
      highlight: 'rgba(120, 190, 220, 0.32)', number: '#1f5f78', objectivesBg: '#e6f0f5', objectivesLine: '#3c86a3',
      tableHead: '#e3ebf0', tableBorder: '#cddae2', calloutBg: '#edf4f8', headingBox: '#e4eef3',
      warning: '#93361d', warningBg: '#f8e8e0', figureBg: '#ffffff',
    },
  },
  {
    key: 'sunrise',
    name: 'Sunrise',
    description: 'Warm coral and peach with centred serif headings.',
    headingFont: 'serif',
    headingStyle: 'centered',
    colors: {
      paper: '#fbefe8', surface: '#fffaf7', ink: '#2c1d19', inkSoft: '#4a3530', inkMuted: '#66514a',
      heading: '#8a2e1c', accent: '#a23a22', accentMuted: '#9a6253', rule: '#efd5c9', listRule: '#e39a7f',
      highlight: 'rgba(245, 150, 110, 0.32)', number: '#a23a22', objectivesBg: '#fbe6dc', objectivesLine: '#d0613f',
      tableHead: '#f4e4dc', tableBorder: '#e6cbbf', calloutBg: '#fcefe8', headingBox: '#fbe6dc',
      warning: '#8f2f1c', warningBg: '#f6e0d6', figureBg: '#ffffff',
    },
  },
  {
    key: 'greenhouse',
    name: 'Greenhouse',
    description: 'Bright green on white glass; boxed sans headings.',
    headingFont: 'sans',
    headingStyle: 'boxed',
    colors: {
      paper: '#eaf5ef', surface: '#ffffff', ink: '#142219', inkSoft: '#2d4034', inkMuted: '#4a5f51',
      heading: '#0f5b33', accent: '#13703f', accentMuted: '#3f7a57', rule: '#cfe5d8', listRule: '#5fb383',
      highlight: 'rgba(80, 200, 120, 0.3)', number: '#13703f', objectivesBg: '#e5f4eb', objectivesLine: '#1d9150',
      tableHead: '#e2efe7', tableBorder: '#c7dfd0', calloutBg: '#edf7f1', headingBox: '#e3f3e9',
      warning: '#93361d', warningBg: '#f8e8e0', figureBg: '#ffffff',
    },
  },
  {
    key: 'blueprint',
    name: 'Blueprint',
    description: 'Technical blue with underlined slab headings.',
    headingFont: 'slab',
    headingStyle: 'underlined',
    colors: {
      paper: '#e9eef6', surface: '#f9fbfe', ink: '#172233', inkSoft: '#2f3d52', inkMuted: '#4a5870',
      heading: '#1b3d73', accent: '#1f4f99', accentMuted: '#4e6a96', rule: '#cdd7e6', listRule: '#7f9ccc',
      highlight: 'rgba(100, 150, 230, 0.28)', number: '#1f4f99', objectivesBg: '#e3eaf5', objectivesLine: '#2c5fae',
      tableHead: '#e1e7f0', tableBorder: '#c6d1e2', calloutBg: '#eaf0f8', headingBox: '#e3eaf5',
      warning: '#93361d', warningBg: '#f8e8e0', figureBg: '#ffffff',
    },
  },
  {
    key: 'night-lab',
    name: 'Night Lab',
    description: 'Dark green-black page with light text, for low light.',
    headingFont: 'slab',
    headingStyle: 'numbered',
    dark: true,
    colors: {
      paper: '#0f1a14', surface: '#16241c', ink: '#e6efe8', inkSoft: '#c9d6cc', inkMuted: '#a3b4a8',
      heading: '#bfe8c9', accent: '#8fd4a3', accentMuted: '#86b494', rule: '#2f4437', listRule: '#4f8a62',
      highlight: 'rgba(120, 220, 150, 0.25)', number: '#f0c36a', objectivesBg: '#1c2e24', objectivesLine: '#8fd4a3',
      tableHead: '#223729', tableBorder: '#35503f', calloutBg: '#1c2e24', headingBox: '#1f3328',
      warning: '#f2a48c', warningBg: '#3a2520', figureBg: '#1f3127',
    },
  },
  {
    key: 'high-contrast',
    name: 'High Contrast',
    description: 'Black on white with a yellow highlighter, for the clearest reading.',
    headingFont: 'sans',
    headingStyle: 'numbered',
    colors: {
      paper: '#ffffff', surface: '#ffffff', ink: '#000000', inkSoft: '#111111', inkMuted: '#333333',
      heading: '#000000', accent: '#004d26', accentMuted: '#1f3d2b', rule: '#6b6b6b', listRule: '#000000',
      highlight: 'rgba(255, 214, 0, 0.6)', number: '#000000', objectivesBg: '#f2f2f2', objectivesLine: '#000000',
      tableHead: '#e6e6e6', tableBorder: '#333333', calloutBg: '#f2f2f2', headingBox: '#ededed',
      warning: '#7a1e0c', warningBg: '#fbeee9', figureBg: '#ffffff',
    },
  },
];

export const LESSON_THEMES = Object.freeze(THEMES.map((theme) => Object.freeze({ ...theme, colors: Object.freeze(theme.colors) })));
export const LESSON_THEME_KEYS = Object.freeze(LESSON_THEMES.map((theme) => theme.key));
const BY_KEY = new Map(LESSON_THEMES.map((theme) => [theme.key, theme]));

/** A stored or requested key → a known key; anything unknown or missing is Classic. */
export function normalizeLessonTheme(key) {
  return BY_KEY.has(key) ? key : DEFAULT_LESSON_THEME;
}

/** The theme for a key (Classic for anything unknown). */
export function getLessonTheme(key) {
  return BY_KEY.get(normalizeLessonTheme(key));
}

/**
 * The CSS variables a theme sets on the reader container. They redefine the
 * reader's own tokens (--paper, --ink, --forest…) inside that container only,
 * plus the --lesson-* tokens that exist just for themes.
 */
export function lessonThemeStyle(key) {
  const { colors: c, headingFont } = getLessonTheme(key);
  return {
    '--paper': c.paper,
    '--paper-card': c.surface,
    '--paper-soft': c.surface,
    '--surface': c.surface,
    '--surface-muted': c.paper,
    '--paper-rule': c.rule,
    '--ink': c.ink,
    '--ink-soft': c.inkSoft,
    '--ink-muted': c.inkMuted,
    // Buttons and small UI inside the reader (mission panel, footer) read these.
    '--text': c.ink,
    '--text-muted': c.inkMuted,
    '--border': c.rule,
    '--border-strong': c.tableBorder,
    '--forest': c.accent,
    '--forest-deep': c.heading,
    '--forest-muted': c.accentMuted,
    '--forest-rule': c.listRule,
    '--ochre': c.objectivesLine,
    '--ochre-ink': c.number,
    '--ochre-wash': c.highlight,
    '--clay': c.warning,
    '--font-serif': LESSON_THEME_FONTS[headingFont] ?? LESSON_THEME_FONTS.serif,
    '--lesson-heading': c.heading,
    '--lesson-objectives-bg': c.objectivesBg,
    '--lesson-objectives-line': c.objectivesLine,
    '--lesson-table-head': c.tableHead,
    '--lesson-table-border': c.tableBorder,
    '--lesson-callout-bg': c.calloutBg,
    '--lesson-heading-box': c.headingBox,
    '--lesson-warning-bg': c.warningBg,
    '--lesson-figure-bg': c.figureBg,
  };
}

/** Attributes for the element that carries a theme (the reader container, a thumbnail). */
export function lessonThemeAttributes(key) {
  const theme = getLessonTheme(key);
  return {
    'data-lesson-theme': theme.key,
    'data-heading-style': theme.headingStyle,
    'data-theme-tone': theme.dark ? 'dark' : 'light',
    style: lessonThemeStyle(theme.key),
  };
}
