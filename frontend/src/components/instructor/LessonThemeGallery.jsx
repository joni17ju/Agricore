import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import { LESSON_THEMES, lessonThemeAttributes, normalizeLessonTheme } from '../../constants/lessonThemes.js';
import { readThemePanelOpen, saveThemePanelOpen } from './themePanelState.js';
import './lessonThemes.css';

/**
 * The lesson Themes gallery, in the style of a word processor's Design ribbon:
 *
 *   [Themes]  [thumb][thumb][thumb][thumb]…  [▲][▼][⌄]
 *                      Lesson Formatting
 *
 * Every thumbnail is the same sample page (objectives box, a numbered heading,
 * body text with a highlighted term, a bullet, a table) drawn with that
 * theme's variables — a real miniature, not an image.
 *
 * Hovering or focusing a thumbnail previews it (onPreview(key)); leaving the
 * gallery ends the preview (onPreview(null)). Clicking, Enter or Space picks
 * it (onChange). The arrows page the row; the Themes button and the expand
 * button open every theme in a grid.
 *
 * Keyboard: each row/grid is a radio group with one tab stop. Arrow keys move
 * (and preview), Home/End jump, Enter or Space picks, Escape ends the
 * preview and closes the grid; Escape anywhere else in the panel collapses it.
 *
 * A slim header ("Theme", the current theme name and a round chevron button)
 * collapses the whole panel, so the editing area gets the space back. The
 * choice is remembered per instructor (themePanelState.js); with nothing
 * saved it starts collapsed below 1024 px and open from 1024 px.
 *
 * The full grid of themes sits in the page flow under the row, never on top
 * of anything: it used to be an overlay that covered the editor toolbar.
 */
export default function LessonThemeGallery({ value, onChange, onPreview, userId }) {
  const selected = normalizeLessonTheme(value);
  const selectedName = LESSON_THEMES.find((theme) => theme.key === selected)?.name ?? selected;
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(() => readThemePanelOpen(userId));
  const toggleRef = useRef(null);
  const bodyId = useId();
  const [edges, setEdges] = useState({ start: true, end: false });
  const rowRef = useRef(null);
  const panelRef = useRef(null);
  const expandRef = useRef(null);
  const rootRef = useRef(null);
  const panelId = useId();

  // Which ends of the row are in view, for the paging arrows.
  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    setEdges({ start: row.scrollLeft <= 2, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 });
  }, []);
  useEffect(() => {
    measure();
    const row = rowRef.current;
    if (!row || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [measure]);

  // Keep the selected theme in view when it changes (also on first render).
  useEffect(() => {
    const row = rowRef.current;
    const item = row?.querySelector(`[data-key="${selected}"]`);
    if (!row || !item) return;
    const left = item.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + item.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left - 8), behavior: 'auto' });
    }
  }, [selected]);

  const page = (direction) => {
    const row = rowRef.current;
    if (!row) return;
    row.scrollBy({ left: direction * Math.max(120, row.clientWidth - 40), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const close = useCallback((returnFocus) => {
    setIsOpen(false);
    onPreview(null);
    // After the row is shown again (it is hidden while the grid is open).
    if (returnFocus) requestAnimationFrame(() => expandRef.current?.focus());
  }, [onPreview]);

  // The grid closes on a click outside the gallery.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onDown = (event) => {
      if (!rootRef.current?.contains(event.target)) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [isOpen, close]);

  // On opening, focus the selected theme in the grid.
  useEffect(() => {
    if (isOpen) panelRef.current?.querySelector('[aria-checked="true"]')?.focus();
  }, [isOpen]);

  /** Open or collapse the whole panel, and remember the choice for this instructor. */
  const setExpanded = (next, { focusToggle = false } = {}) => {
    setIsExpanded(next);
    saveThemePanelOpen(userId, next);
    if (!next) {
      setIsOpen(false);
      onPreview(null);
    }
    if (focusToggle) toggleRef.current?.focus();
  };

  // Escape anywhere in the open panel collapses it (the grid handles its own Escape first).
  const onKeyDown = (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !isExpanded) return;
    if (event.target === toggleRef.current) return;
    event.preventDefault();
    setExpanded(false, { focusToggle: true });
  };

  const pick = (key, fromPanel) => {
    onChange(key);
    onPreview(null);
    if (fromPanel) close(true);
  };

  return (
    <section className={`theme-ribbon${isExpanded ? '' : ' is-collapsed'}${isOpen ? ' has-grid' : ''}`} aria-label="Lesson theme" ref={rootRef} onKeyDown={onKeyDown}>
      <div className="theme-ribbon__header">
        <span className="theme-ribbon__title">Theme</span>
        <span className="theme-ribbon__current" title={selectedName}>{selectedName}</span>
        <button
          type="button"
          ref={toggleRef}
          className="theme-ribbon__toggle"
          aria-label={isExpanded ? 'Hide themes' : 'Show themes'}
          title={isExpanded ? 'Hide themes' : 'Show themes'}
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          onClick={() => setExpanded(!isExpanded)}
        >
          <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} />
        </button>
      </div>
      {/* Collapsed: out of the tab order and hidden from screen readers, and its height animates to 0. */}
      <div id={bodyId} className="theme-ribbon__body" inert={!isExpanded} aria-hidden={!isExpanded || undefined}>
      <div className="theme-ribbon__body-inner">
      <div className="theme-ribbon__group">
        <button
          type="button"
          className="theme-ribbon__big"
          aria-haspopup="true"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => (isOpen ? close(false) : setIsOpen(true))}
          title="All lesson themes"
        >
          <span className="theme-ribbon__big-icon" aria-hidden="true"><ThemesIcon /></span>
          <span className="theme-ribbon__big-label">Themes</span>
        </button>

        <div className="theme-ribbon__gallery">
          <ThemeGroup
            ref={rowRef}
            className="theme-ribbon__row"
            label="Lesson theme"
            selected={selected}
            onPick={(key) => pick(key, false)}
            onPreview={onPreview}
            onEscape={() => setExpanded(false, { focusToggle: true })}
            onScroll={measure}
            orientation="horizontal"
          />
          <div className="theme-ribbon__arrows">
            <button type="button" className="theme-ribbon__arrow" onClick={() => page(-1)} disabled={edges.start} aria-label="Previous themes" title="Previous themes">
              <Icon name="chevron-up" size={14} />
            </button>
            <button type="button" className="theme-ribbon__arrow" onClick={() => page(1)} disabled={edges.end} aria-label="More themes" title="More themes">
              <Icon name="chevron-down" size={14} />
            </button>
            <button
              type="button"
              ref={expandRef}
              className="theme-ribbon__arrow theme-ribbon__arrow--expand"
              onClick={() => (isOpen ? close(false) : setIsOpen(true))}
              aria-label="Show all themes"
              aria-haspopup="true"
              aria-expanded={isOpen}
              aria-controls={panelId}
              title="Show all themes"
            >
              <ExpandGlyph />
            </button>
          </div>
        </div>
      </div>

      <div id={panelId} className="theme-ribbon__panel" hidden={!isOpen} ref={panelRef}>
        {isOpen && (
          <>
            <div className="theme-ribbon__panel-head">
              <p className="theme-ribbon__panel-title">All lesson themes</p>
              <button type="button" className="theme-ribbon__panel-close" onClick={() => close(true)}>
                <Icon name="x" size={16} /> Close
              </button>
            </div>
            <ThemeGroup
              className="theme-ribbon__grid"
              label="All lesson themes"
              selected={selected}
              onPick={(key) => pick(key, true)}
              onPreview={onPreview}
              onEscape={() => close(true)}
              orientation="grid"
            />
          </>
        )}
      </div>
      </div>
      </div>
    </section>
  );
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** A radio group of theme thumbnails with one tab stop and arrow-key movement. */
function ThemeGroup({ ref, className, label, selected, onPick, onPreview, onEscape, onScroll, orientation }) {
  const move = (event) => {
    const items = [...event.currentTarget.querySelectorAll('[role="radio"]')];
    const at = items.indexOf(document.activeElement);
    if (at === -1) return;
    let columns = 1;
    if (orientation === 'grid') {
      columns = getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    }
    const steps = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: orientation === 'grid' ? columns : 1,
      ArrowUp: orientation === 'grid' ? -columns : -1,
    };
    let next = null;
    if (event.key in steps) next = Math.min(items.length - 1, Math.max(0, at + steps[event.key]));
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
      return;
    }
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
    items[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div
      ref={ref}
      className={className}
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
      onScroll={onScroll}
      onMouseLeave={() => onPreview(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onPreview(null);
      }}
    >
      {LESSON_THEMES.map((theme) => {
        const isSelected = theme.key === selected;
        return (
          <button
            key={theme.key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            data-key={theme.key}
            className={`theme-option${isSelected ? ' is-selected' : ''}`}
            title={`${theme.name}: ${theme.description}`}
            onClick={() => onPick(theme.key)}
            onMouseEnter={() => onPreview(theme.key)}
            onFocus={() => onPreview(theme.key)}
          >
            <ThemeThumbnail themeKey={theme.key} />
            <span className="theme-option__name">{theme.name}</span>
            {isSelected && <span className="theme-option__check" aria-hidden="true"><Icon name="check" size={12} /></span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The sample lesson page in one theme, drawn at three times its size and
 * scaled down, so the type keeps its real proportions. Decorative: the button
 * around it carries the name.
 */
export function ThemeThumbnail({ themeKey }) {
  const attributes = lessonThemeAttributes(themeKey);
  return (
    <span className="theme-thumb" aria-hidden="true">
      <span className="theme-thumb__page" {...attributes}>
        <span className="tt-obj">
          <span className="tt-label">Learning objectives</span>
          <span className="tt-obj-item"><span className="tt-n">1</span>Explain why food demand grows</span>
          <span className="tt-obj-item"><span className="tt-n">2</span>Describe crop losses to pests</span>
        </span>
        <span className="tt-h"><span className="tt-hnum">1</span>World population and food supply</span>
        <span className="tt-p">Food demand rises with <b className="tt-term">population growth</b> and income, so harvests must grow too.</span>
        <span className="tt-ul"><span className="tt-li">Pests cut yields every season</span></span>
        <span className="tt-table">
          <span className="tt-tr tt-tr--head"><span>Crop</span><span>Loss</span></span>
          <span className="tt-tr"><span>Rice</span><span>37%</span></span>
        </span>
      </span>
    </span>
  );
}

/** A page with a swatch of colours, for the Themes button (no matching icon exists in Icon.jsx). */
function ThemesIcon() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
      <rect x="5" y="3.5" width="22" height="25" rx="2.5" fill="var(--surface)" stroke="currentColor" strokeWidth="1.6" />
      <rect x="8.5" y="7" width="15" height="4" rx="1" fill="var(--green-600)" />
      <path d="M8.5 14.5h15M8.5 18h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="10.5" cy="23.5" r="2" fill="#c9922e" />
      <circle cx="16" cy="23.5" r="2" fill="#2f7d9a" />
      <circle cx="21.5" cy="23.5" r="2" fill="#b8553a" />
    </svg>
  );
}

/** The gallery's "more" glyph: a bar over a chevron, as word processors draw it. */
function ExpandGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path d="M3 4h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M4.5 8l3.5 3.5L11.5 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
