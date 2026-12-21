import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../common/Icon.jsx';
import { TEXT_STYLES, activeTextStyle, readLastTextStyle, textStyleByKey } from '../../utils/textStyles.js';

const EDGE = 8;
const GAP = 6;

/** A sample word drawn with the real look of the style. */
export function StyleSample({ style, children }) {
  return <span className={`hl-sample ${style.color ? '' : 'hl-sample--key'}`} style={style.color ? { background: style.color } : undefined}>{children}</span>;
}

/**
 * The highlight menu: the main half applies the last style used, the chevron
 * opens the named styles (Yellow highlight, Key term, Green, Blue, Pink) and
 * Remove highlight. Picking a style on styled words changes it. The menu is
 * portalled to <body> so the toolbar's sideways scroll on phones never clips it.
 */
export default function HighlightMenu({ editor }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState(readLastTextStyle);
  const anchorRef = useRef(null);
  const chevronRef = useRef(null);
  const menuRef = useRef(null);
  const [position, setPosition] = useState({ top: -9999, left: -9999 });
  const active = activeTextStyle(editor);
  const lastStyle = textStyleByKey(last);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) chevronRef.current?.focus();
  }, []);

  const apply = (key) => {
    setLast(key);
    close();
    editor.chain().focus().setLessonTextStyle(key).run();
  };
  const remove = () => {
    close();
    editor.chain().focus().unsetLessonTextStyle().run();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current?.contains(event.target) || anchorRef.current?.contains(event.target)) return;
      close();
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, close]);

  const place = useCallback(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!anchor || !menu) return;
    const viewportWidth = document.documentElement.clientWidth;
    const left = Math.max(EDGE, Math.min(anchor.left, viewportWidth - menu.offsetWidth - EDGE));
    let top = anchor.bottom + GAP;
    if (top + menu.offsetHeight > window.innerHeight - EDGE) {
      const above = anchor.top - GAP - menu.offsetHeight;
      top = above >= EDGE ? above : Math.max(EDGE, window.innerHeight - menu.offsetHeight - EDGE);
    }
    setPosition({ top: Math.round(top), left: Math.round(left) });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    // Into the menu, on the style in use (or the first), so the arrow keys work.
    const frame = requestAnimationFrame(() => (menuRef.current?.querySelector('[aria-checked="true"]') ?? menuRef.current?.querySelector('[role="menuitemradio"]'))?.focus());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  const onMenuKeyDown = (event) => {
    const items = [...menuRef.current.querySelectorAll('[role^="menuitem"]')];
    const index = items.indexOf(document.activeElement);
    const go = (next) => { event.preventDefault(); items[(next + items.length) % items.length]?.focus(); };
    if (event.key === 'ArrowDown') go(index + 1);
    else if (event.key === 'ArrowUp') go(index - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(items.length - 1);
    else if (event.key === 'Tab') close();
  };

  return (
    <>
      <span ref={anchorRef} className={`rte-color hl-menu ${open ? 'is-open' : ''}`}>
        <button
          type="button"
          className={`rte__tool rte-color__main ${active && active === last ? 'is-active' : ''}`}
          title={`${lastStyle.name}${lastStyle.shortcut ? ` (${lastStyle.shortcut})` : ''}`}
          aria-label={`Highlight: apply ${lastStyle.name}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => apply(last)}
        >
          <Icon name="highlighter" size={16} />
          <span className={`rte-color__bar ${lastStyle.color ? '' : 'hl-bar--key'}`} style={lastStyle.color ? { background: lastStyle.color } : undefined} aria-hidden="true" />
        </button>
        <button
          ref={chevronRef}
          type="button"
          className="rte__tool rte-color__chevron"
          title="Highlight styles"
          aria-label="Highlight styles"
          aria-haspopup="menu"
          aria-expanded={open}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen((value) => !value)}
        >
          <Icon name="chevron-down" size={12} strokeWidth={2.4} />
        </button>
      </span>
      {open && createPortal(
        <div
          ref={menuRef}
          className="hl-menu__list"
          role="menu"
          aria-label="Highlight styles"
          data-rte-popover=""
          style={{ top: position.top, left: position.left }}
          onMouseDown={(event) => event.preventDefault()}
          onKeyDown={onMenuKeyDown}
        >
          {TEXT_STYLES.map((style) => (
            <button
              key={style.key}
              type="button"
              role="menuitemradio"
              aria-checked={active === style.key}
              tabIndex={-1}
              className="hl-menu__item"
              title={`${style.name}${style.shortcut ? ` (${style.shortcut})` : ''}`}
              onClick={() => apply(style.key)}
            >
              <StyleSample style={style}>Aa</StyleSample>
              <span className="hl-menu__text">
                <span className="hl-menu__name">{style.name}</span>
                {style.hint && <span className="hl-menu__hint">{style.hint}</span>}
              </span>
              {style.shortcut && <kbd className="hl-menu__kbd">{style.shortcut}</kbd>}
              {active === style.key && <Icon name="check" size={16} />}
            </button>
          ))}
          <span className="hl-menu__rule" role="separator" />
          <button type="button" role="menuitem" tabIndex={-1} className="hl-menu__item" onClick={remove} disabled={!active}>
            <span className="hl-sample hl-sample--none"><Icon name="ban" size={16} /></span>
            <span className="hl-menu__text"><span className="hl-menu__name">Remove highlight</span></span>
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
