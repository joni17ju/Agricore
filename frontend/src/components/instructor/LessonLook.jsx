import { useEffect, useId, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { LESSON_THEMES, lessonThemeAttributes, normalizeLessonTheme } from '../../constants/lessonThemes.js';
import './lessonThemes.css';

/**
 * "Look: Classic": how the lesson looks to students, as one button in the
 * lesson editor's bar. It opens a small window with a real miniature page for
 * every theme. Picking one changes the writing page right away, and the window
 * stays open so a teacher can try a few. Escape, Done or a click outside closes it.
 *
 * Keyboard: the thumbnails are one radio group. Arrow keys move, Home and End
 * jump, Enter or Space picks.
 */
export default function LessonLook({ value, onChange }) {
  const selected = normalizeLessonTheme(value);
  const name = LESSON_THEMES.find((theme) => theme.key === selected)?.name ?? selected;
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const group = useRef(null);
  const id = useId();

  const close = () => { setOpen(false); button.current?.focus(); };

  useEffect(() => {
    if (!open) return undefined;
    group.current?.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
    const onDown = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <div
      className="lesson-look"
      ref={box}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <button type="button" ref={button} className="lesson-look__button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} title="How the lesson looks to students" onClick={() => setOpen((v) => !v)}>
        <span className="lesson-look__swatch" aria-hidden="true" {...lessonThemeAttributes(selected)}><i /><i /><i /></span>
        <span>Look: {name}</span>
        <Icon name="chevron-down" size={16} />
      </button>
      {open && (
        <div className="lesson-look__popover" id={id} role="dialog" aria-label="Lesson look">
          <div className="lesson-look__head">
            <p>Choose how this lesson looks to students.</p>
            <Button size="sm" variant="secondary" onClick={close}>Done</Button>
          </div>
          <ThemeGroup ref={group} selected={selected} onPick={onChange} />
        </div>
      )}
    </div>
  );
}

/** A radio group of theme thumbnails with one tab stop and arrow-key movement. */
function ThemeGroup({ ref, selected, onPick }) {
  const move = (event) => {
    const items = [...event.currentTarget.querySelectorAll('[role="radio"]')];
    const at = items.indexOf(document.activeElement);
    if (at === -1) return;
    const columns = getComputedStyle(event.currentTarget).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const steps = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
    let next = null;
    if (event.key in steps) next = Math.min(items.length - 1, Math.max(0, at + steps[event.key]));
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next === null) return;
    event.preventDefault();
    items[next].focus();
    items[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div
      ref={ref}
      className="lesson-look__grid"
      role="radiogroup"
      aria-label="Lesson look"
      onKeyDown={move}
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
function ThemeThumbnail({ themeKey }) {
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
