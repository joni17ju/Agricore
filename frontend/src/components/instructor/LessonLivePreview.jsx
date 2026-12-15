import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import LessonDocument from '../common/lesson/LessonDocument.jsx';
import { getLessonTheme } from '../../constants/lessonThemes.js';
import './lessonThemes.css';

/** Shown when the lesson has no text yet, so a theme can still be judged. */
const SAMPLE_LESSON_HTML = [
  '<ul class="lesson-objectives"><li><p>Explain why world food demand keeps growing.</p></li><li><p>Describe how pests, diseases and weeds reduce crop yields.</p></li></ul>',
  '<h2>World population and food supply</h2>',
  '<p>Food demand rises with <strong>population growth</strong> and with income, so farms must harvest more from the same land. <strong>Crop protection</strong> keeps that harvest from being lost before it reaches the table.</p>',
  '<ul><li><p>Insect pests feed on leaves, stems and grain.</p></li><li><p>Diseases spread fastest in warm, wet weather.</p></li><li><p>Weeds compete with the crop for light, water and nutrients.</p></li></ul>',
  '<div data-callout="info"><p><strong>Remember</strong></p><p>Losses happen in the field and again in storage.</p></div>',
  '<h2>Measuring crop losses</h2>',
  '<p>Losses are given as a share of the <strong>attainable yield</strong>: what the crop would give with no pests at all.</p>',
].join('');

const isBlankHtml = (html) => !String(html ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

/** Phone mode draws the student page this wide (desktop uses the panel's full width). */
const PHONE_WIDTH = 390;

/** A value that follows `value` after it has stopped changing for `delay` ms. */
function useDebounced(value, delay) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/**
 * The lesson as students see it, beside the editor: the same reader component
 * (LessonDocument) with the lesson's text, title and theme, updating shortly
 * after each change. `theme` may be a theme being previewed from the gallery.
 *
 * Desktop fills the panel's width; Phone draws the page 390 px wide in a
 * phone frame (zoomed down only if the panel is narrower). On narrower
 * screens the panel is a drawer under the editor (see lessonThemes.css).
 */
export default function LessonLivePreview({ title, html, fourAs = null, theme, isPreviewingTheme, kicker, context, mediaAssets = [] }) {
  const [mode, setMode] = useState('desktop');
  const [isOpen, setIsOpen] = useState(false);
  const [available, setAvailable] = useState(0);
  const scrollRef = useRef(null);
  const settledHtml = useDebounced(html, 250);
  const settledFourAs = useDebounced(fourAs, 250);
  const settledTitle = useDebounced(title, 250);
  const isSample = !settledFourAs && isBlankHtml(settledHtml);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [isOpen]);

  // The phone frame adds 12 px of border around the page.
  const frameStyle = mode === 'phone'
    ? { width: PHONE_WIDTH, zoom: available > 0 ? Math.min(1, available / (PHONE_WIDTH + 12)) : 1 }
    : { width: '100%' };
  const themeName = getLessonTheme(theme).name;

  return (
    <aside className={`live-preview${isOpen ? ' is-open' : ''}`} aria-label="Live preview">
      <div className="live-preview__bar">
        <span className="live-preview__title"><Icon name="eye" size={15} /> Live preview</span>
        <button type="button" className="live-preview__toggle" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
          <Icon name="eye" size={15} /> Preview
          <span className="icon-chevron" aria-hidden="true"><Icon name="chevron-down" size={14} /></span>
        </button>
        <span className="live-preview__state" aria-live="polite">
          {isPreviewingTheme ? <>Trying <b>{themeName}</b></> : themeName}
        </span>
        <span className="live-preview__modes" role="group" aria-label="Preview size">
          <button type="button" className="live-preview__mode" aria-pressed={mode === 'desktop'} onClick={() => setMode('desktop')}>
            Desktop
          </button>
          <button type="button" className="live-preview__mode" aria-pressed={mode === 'phone'} onClick={() => setMode('phone')}>
            Phone
          </button>
        </span>
      </div>
      <div className="live-preview__body">
        <div className="live-preview__scroll" ref={scrollRef}>
          {isSample && <p className="live-preview__sample"><Icon name="info" size={13} /> Sample content</p>}
          <div className={`live-preview__frame lesson-surface is-${mode}`} style={frameStyle} inert>
            <LessonDocument
              kicker={kicker}
              context={context}
              title={settledTitle || 'Untitled lesson'}
              titleAs="h2"
              html={isSample ? SAMPLE_LESSON_HTML : settledHtml}
              fourAs={settledFourAs}
              mediaAssets={isSample ? [] : mediaAssets}
              theme={theme}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
