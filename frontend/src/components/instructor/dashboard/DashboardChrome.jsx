import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../common/Button.jsx';
import Icon from '../../common/Icon.jsx';
import InfoTooltip from '../../common/InfoTooltip.jsx';
import Modal from '../../common/Modal.jsx';
import {
  RANGE_OPTIONS,
  STATUS_ICONS,
  STATUS_OPTIONS,
  activeFilterCount,
  attentionRows,
  kpiTiles,
  statusLabel,
} from './dashboardText.js';

const readSession = (key) => { try { return window.sessionStorage.getItem(key); } catch { return null; } };
const writeSession = (key, value) => { try { window.sessionStorage.setItem(key, value); } catch { /* storage unavailable */ } };

/** A status with an icon and words, never color alone. Red is only for Needs help. */
export function StatusChip({ status, label }) {
  return (
    <span className={`cd-chip cd-chip--${status}`}>
      <Icon name={STATUS_ICONS[status] ?? 'info'} size={14} />
      {label ?? statusLabel(status)}
    </span>
  );
}

/** "Class Dashboard" header: subtitle, refreshed time, refresh and a small menu. */
export function DashboardHeader({
  refreshedAt, isRefreshing, onRefresh, onExport, onHelp, canExport, updatedText = null, children = null, toolsClassName = '',
  title = 'Class Dashboard', subtitle = 'How your students are doing in Principles of Crop Protection I', helpLabel = 'How to read this dashboard',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menuOpen]);
  const time = refreshedAt ? new Date(refreshedAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : '';
  const pick = (action) => () => { setMenuOpen(false); action(); };
  return (
    <header className="cd-header anim-fade-up">
      <div className="cd-header__text">
        <h1 className="page-header__title">{title}</h1>
        <p className="cd-header__subtitle">{subtitle}</p>
      </div>
      <div className={`cd-header__tools ${toolsClassName}`}>
        <span className="cd-header__time" aria-live="polite">{isRefreshing ? 'Refreshing…' : updatedText ?? (time && `Data refreshed at ${time}`)}</span>
        <Button variant="secondary" size="sm" className="btn-touch" icon="refresh" onClick={onRefresh} disabled={isRefreshing}>Refresh</Button>
        {children}
        {(onExport || onHelp) && <div className="cd-menu" ref={menuRef}>
          <Button variant="secondary" size="sm" className="btn-touch" icon="menu" aria-haspopup="true" aria-expanded={menuOpen} aria-controls={menuId} onClick={() => setMenuOpen((v) => !v)}>
            More
          </Button>
          {menuOpen && (
            <div className="cd-menu__list" id={menuId} role="group" aria-label="More actions">
              {onExport && <button type="button" onClick={pick(onExport)} disabled={!canExport}><Icon name="file" size={16} /> Export CSV</button>}
              {onHelp && <button type="button" onClick={pick(onHelp)}><Icon name="help" size={16} /> {helpLabel}</button>}
            </div>
          )}
        </div>}
      </div>
    </header>
  );
}

/** Slim "Needs your attention" strip. Zero rows are hidden; collapsible for the session. */
export function AttentionStrip({ attention, onStatus }) {
  const KEY = 'agricore.classDashboard.attention.collapsed';
  const [collapsed, setCollapsed] = useState(() => readSession(KEY) === '1');
  const rows = attentionRows(attention);
  const toggle = () => setCollapsed((value) => { writeSession(KEY, value ? '0' : '1'); return !value; });
  return (
    <section className={`cd-attention anim-fade-up ${rows.length ? '' : 'is-clear'}`} aria-labelledby="cd-attention-title">
      <div className="cd-attention__head">
        <h2 id="cd-attention-title"><Icon name={rows.length ? 'alert' : 'check-circle'} size={18} /> Needs your attention</h2>
        {rows.length > 0 && (
          <button type="button" className="cd-linkbtn" onClick={toggle} aria-expanded={!collapsed} aria-controls="cd-attention-body">
            {collapsed ? 'Show' : 'Hide'} <Icon name={collapsed ? 'chevron-down' : 'chevron-up'} size={16} />
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="cd-attention__clear" role="status">All caught up.</p>
      ) : !collapsed && (
        <ul className="cd-attention__list" id="cd-attention-body">
          {rows.map((row) => (
            <li key={row.key} data-row={row.key} className={row.tone ? `is-${row.tone}` : ''}>
              <Icon name={row.icon} size={16} />
              <span className="cd-attention__text">{row.text}</span>
              {row.to
                ? <Link className="cd-attention__action" to={row.to}>{row.action} <Icon name="arrow-right" size={14} /></Link>
                : <button type="button" className="cd-attention__action" onClick={() => onStatus(row.status)}>{row.action} <Icon name="arrow-right" size={14} /></button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function QuickActions({ pendingCount, showCourseContent = true }) {
  return (
    <nav className="cd-quick" aria-label="Quick actions">
      <Button variant={pendingCount ? 'soft' : 'secondary'} size="sm" className="btn-touch" to="/instructor/requests" icon="user-check">
        Approve requests{pendingCount > 0 && <span className="cd-quick__count" aria-label={`${pendingCount} waiting`}>{pendingCount}</span>}
      </Button>
      <Button variant="secondary" size="sm" className="btn-touch" to="/instructor/roster" icon="users">View roster</Button>
      {showCourseContent && <Button variant="secondary" size="sm" className="btn-touch" to="/instructor/course-content" icon="folder">Open Course Content</Button>}
    </nav>
  );
}

const helpKey = (userId) => `agricore.classDashboard.help.seen.${userId}`;
export const helpSeen = (userId) => { try { return window.localStorage.getItem(helpKey(userId)) === '1'; } catch { return true; } };
export const markHelpSeen = (userId) => { try { window.localStorage.setItem(helpKey(userId), '1'); } catch { /* storage unavailable */ } };

/** "How to read this dashboard": four short lines. */
export function HowToRead({ open, onClose }) {
  const ref = useRef(null);
  // Focus only when opened from the menu, not when it opens by itself on the first visit (no jump).
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) ref.current?.focus({ preventScroll: false });
    wasOpen.current = open;
  }, [open]);
  if (!open) return null;
  return (
    <section className="cd-help anim-fade-up" aria-labelledby="cd-help-title" tabIndex={-1} ref={ref}>
      <div className="cd-help__head">
        <h2 id="cd-help-title"><Icon name="lightbulb" size={18} /> How to read this dashboard</h2>
        <Button variant="ghost" size="sm" className="btn-touch" onClick={onClose}>Got it</Button>
      </div>
      <ul>
        <li><strong>Tiles:</strong> the six numbers at the top sum up your class. Tap a tile to filter or sort the student table.</li>
        <li><strong>Needs help:</strong> the average score is below 70 (the pass mark), or there was no activity for 7 days. A student who finished everything is never flagged.</li>
        <li><strong>Lessons to reteach:</strong> lessons where the class average is below 70, or 10 points under the class average. Tap one to see the levels students missed most.</li>
        <li><strong>New students:</strong> approve them in <Link to="/instructor/requests">Account Requests</Link>. They cannot sign in until you do.</li>
      </ul>
    </section>
  );
}

function FilterFields({ options, filters, onChange, idPrefix, fields = null }) {
  const field = (key, label, items, icon) => (
    <label className="cd-filter" htmlFor={`${idPrefix}-${key}`}>
      <span className="cd-filter__label"><Icon name={icon} size={14} /> {label}</span>
      <select id={`${idPrefix}-${key}`} value={filters[key]} onChange={(event) => onChange({ [key]: event.target.value })}>
        {items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
  );
  // A page may pass its own fields: [{ key, label, icon, items: [{ value, label }] }].
  if (fields) return <>{fields.map((f) => <Fragment key={f.key}>{field(f.key, f.label, f.items, f.icon)}</Fragment>)}</>;
  return (
    <>
      {field('section', 'Section', [{ value: '', label: 'All sections' }, ...options.sections.map((s) => ({ value: s.id, label: s.label }))], 'layers')}
      {field('module', 'Module', [{ value: '', label: 'All modules' }, ...options.modules.map((m) => ({ value: m.id, label: `Module ${m.moduleNumber}: ${m.title}` }))], 'book')}
      {field('range', 'Date range', RANGE_OPTIONS, 'clock')}
      {field('status', 'Status', STATUS_OPTIONS, 'users')}
    </>
  );
}

/** The filter row; on phones one "Filters" button that opens a bottom sheet. */
export function FilterBar({ options, filters, onChange, onReset, sheetDescription = 'Choose what the dashboard shows.', fields = null, activeCount = null }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const count = activeCount ?? activeFilterCount(filters);
  return (
    <section className="cd-filters" aria-label="Filters">
      <div className="cd-filters__row">
        <FilterFields options={options} filters={filters} onChange={onChange} idPrefix="cd-f" fields={fields} />
        {count > 0 && <Button variant="ghost" size="sm" className="btn-touch cd-filters__reset" onClick={onReset}>Clear filters</Button>}
      </div>
      <div className="cd-filters__phone">
        <Button variant="secondary" className="btn-touch cd-filters__open" icon="filter" onClick={() => setSheetOpen(true)} aria-haspopup="dialog">
          Filters{count > 0 && <span className="cd-quick__count">{count}</span>}
        </Button>
        {count > 0 && <Button variant="ghost" size="sm" className="btn-touch" onClick={onReset}>Clear</Button>}
      </div>
      <Modal
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filters"
        description={sheetDescription}
        footer={<Button className="btn-touch" onClick={() => setSheetOpen(false)}>Show results</Button>}
      >
        <div className="cd-sheet">
          <FilterFields options={options} filters={filters} onChange={onChange} idPrefix="cd-s" fields={fields} />
        </div>
      </Modal>
    </section>
  );
}

/** Six tiles; each has a help line and applies its filter when tapped. */
export function KpiTiles({ kpis, filters, onApply, tiles = null, label = 'Class summary' }) {
  return (
    <section className="cd-kpis" aria-label={label}>
      {(tiles ?? kpiTiles(kpis)).map((tile, index) => {
        const active = tile.apply && ((tile.apply.status && filters.status === tile.apply.status)
          || (tile.apply.sort && filters.sort === tile.apply.sort && (!tile.apply.dir || filters.dir === tile.apply.dir))
          || (tile.apply.range && filters.range === tile.apply.range));
        return (
          <div key={tile.key} className={`cd-kpi anim-fade-up ${tile.risk ? 'is-risk' : ''} ${active ? 'is-active' : ''}`} style={{ '--i': index }} data-kpi={tile.key}>
            <button type="button" className="cd-kpi__tap" onClick={() => onApply(tile.apply)} aria-pressed={Boolean(active)} aria-label={`${tile.label}: ${tile.display}. ${tile.help}. Tap to filter.`}>
              <span className="cd-kpi__label"><Icon name={tile.icon} size={16} /> {tile.label}</span>
              <strong className="cd-kpi__value">{tile.display}</strong>
              {tile.passMark && tile.value !== null && (
                <span className="cd-kpi__meter" aria-hidden="true">
                  <span className="cd-kpi__fill" style={{ width: `${Math.min(100, tile.value)}%` }} />
                  <span className="cd-kpi__mark" style={{ left: `${kpis.passMark}%` }} />
                </span>
              )}
              <span className="cd-kpi__help">{tile.help}</span>
            </button>
            <span className="cd-kpi__info"><InfoTooltip text={tile.info} label={`About ${tile.label}`} /></span>
          </div>
        );
      })}
    </section>
  );
}

/** A chart card: title, one line "what this shows", an info icon, the chart and a text summary. */
export function ChartCard({ id, title, subtitle, info, summary, actions, className = '', children }) {
  return (
    <section className={`card card--padded cd-card anim-fade-up ${className}`} aria-labelledby={`${id}-title`} data-chart={id}>
      <header className="cd-card__head">
        <div>
          <h2 className="cd-card__title" id={`${id}-title`}>{title} {info && <InfoTooltip text={info} label={`About ${title}`} />}</h2>
          <p className="cd-card__subtitle">{subtitle}</p>
        </div>
        {actions}
      </header>
      <div className="cd-card__body">{children}</div>
      {summary && <p className="cd-card__summary">{summary}</p>}
    </section>
  );
}

/** Skeletons for the first load. */
export function DashboardSkeleton() {
  return (
    <div className="cd-skeleton" aria-busy="true" aria-label="Loading the dashboard">
      <div className="cd-skeleton__row">{Array.from({ length: 6 }, (_, i) => <span key={i} className="cd-skel cd-skel--tile" />)}</div>
      <div className="cd-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="cd-skel cd-skel--card" />)}</div>
    </div>
  );
}

export function ChartsSkeleton() {
  return <div className="cd-grid" aria-busy="true" aria-label="Loading the charts">{Array.from({ length: 6 }, (_, i) => <span key={i} className="cd-skel cd-skel--card" />)}</div>;
}
