import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import Icon from '../common/Icon.jsx';
import { CountUp, StatusPill } from '../common/Display.jsx';
import { NEEDS_HELP_RULE_TEXT } from '../../constants/rules.js';
import { attentionRows } from '../../utils/dashboardAttention.js';

export { attentionRows };

const readFlag = (key) => {
  try { return window.sessionStorage.getItem(key); } catch { return null; }
};
const writeFlag = (key, value) => {
  try { window.sessionStorage.setItem(key, value); } catch { /* storage unavailable */ }
};

export function AttentionCard({ rows, onFilter }) {
  const KEY = 'agricore.dashboard.attention.collapsed';
  const [collapsed, setCollapsed] = useState(() => readFlag(KEY) === '1');
  const toggle = () => {
    setCollapsed((value) => {
      writeFlag(KEY, value ? '0' : '1');
      return !value;
    });
  };
  return (
    <Card
      title="Needs your attention"
      icon="alert"
      className="attention-card anim-fade-up"
      actions={(
        <button type="button" className="attention-card__toggle" onClick={toggle} aria-expanded={!collapsed} aria-controls="attention-body">
          {collapsed ? 'Show' : 'Hide'} <Icon name={collapsed ? 'chevron-down' : 'chevron-up'} size={16} />
        </button>
      )}
    >
      {!collapsed && (
        <div id="attention-body">
          {rows.length === 0 ? (
            <p className="attention-card__clear" role="status"><Icon name="check-circle" size={20} /> All caught up. Nothing needs your attention right now.</p>
          ) : (
            <ul className="attention-card__list">
              {rows.map((row) => (
                <li key={row.key} data-row={row.key}>
                  <span className="attention-card__count" aria-hidden="true">{row.count}</span>
                  <div className="attention-card__text">
                    {row.text && <p>{row.text}</p>}
                    {row.chip && <StatusPill tone="neutral" icon="info" className="attention-card__chip">{row.chip}</StatusPill>}
                  </div>
                  {row.action && (row.to
                    ? <Button size="sm" variant="secondary" className="btn-touch" to={row.to} iconRight="arrow-right">{row.action}</Button>
                    : <Button size="sm" variant="secondary" className="btn-touch" onClick={() => onFilter(row.filter)} iconRight="arrow-right">{row.action}</Button>)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

/** The three welcome tiles. Each one filters the students list below. */
export function SummaryTiles({ summary, filter, onFilter }) {
  const tiles = [
    { key: 'all', value: summary.totalStudents, suffix: '', label: 'Students', help: 'Approved students in your sections', apply: 'all' },
    { key: 'progress', value: summary.averageProgress, suffix: '%', label: 'Average progress', help: 'Share of lessons and missions finished, on average', apply: 'all' },
    { key: 'needs-help', value: summary.needsHelpCount, suffix: '', label: 'Need help', help: 'Low score or no activity for 7 days', apply: 'needs-help', risk: true },
  ];
  return (
    <div className="instructor-banner__tiles">
      {tiles.map((tile) => {
        const active = tile.apply !== 'all' && filter === tile.apply;
        return (
          <button
            key={tile.key}
            type="button"
            className={`banner-tile banner-tile--button ${tile.risk ? 'banner-tile--risk' : ''} ${active ? 'is-active' : ''}`}
            title={tile.key === 'needs-help' ? NEEDS_HELP_RULE_TEXT : tile.help}
            aria-pressed={tile.apply === 'all' ? undefined : active}
            onClick={() => onFilter(active ? 'all' : tile.apply)}
          >
            <strong><CountUp value={tile.value} />{tile.suffix}</strong>
            <span>{tile.label}</span>
            <small>{tile.help}</small>
          </button>
        );
      })}
    </div>
  );
}

export function QuickActions({ pendingCount }) {
  return (
    <nav className="quick-actions" aria-label="Quick actions">
      {pendingCount > 0 && (
        <Button variant="soft" className="btn-touch" to="/instructor/requests" icon="user-check">
          Approve requests <span className="quick-actions__count">{pendingCount}</span>
        </Button>
      )}
      <Button variant="secondary" className="btn-touch" to="/instructor/roster" icon="users">View roster</Button>
      <Button variant="secondary" className="btn-touch" to="/instructor/course-content" icon="folder">Open Course Content</Button>
    </nav>
  );
}

/** "How to read this dashboard". Open on the first visit, closed after that. */
export function HowToRead({ userId }) {
  const seenKey = `agricore.dashboard.help.seen.${userId}`;
  const [firstVisit] = useState(() => {
    try { return window.localStorage.getItem(seenKey) !== '1'; } catch { return false; }
  });
  const [tipOpen, setTipOpen] = useState(firstVisit);
  const close = () => {
    setTipOpen(false);
    try { window.localStorage.setItem(seenKey, '1'); } catch { /* storage unavailable */ }
  };
  return (
    <>
      {tipOpen && (
        <div className="dashboard-tip" role="status">
          <Icon name="lightbulb" size={18} />
          <p>New here? Start with the card "Needs your attention". Open "How to read this dashboard" below if you want to know what the numbers mean.</p>
          <Button size="sm" variant="ghost" className="btn-touch" onClick={close}>Got it</Button>
        </div>
      )}
      <details className="how-to-read" open={firstVisit} onToggle={(event) => { if (!event.currentTarget.open) close(); }}>
        <summary>How to read this dashboard</summary>
        <ul>
          <li><strong>Tiles:</strong> Students are the approved students in your sections. Average progress is the share of lessons and missions finished, on average. Need help is explained below. Tap a tile to filter the list.</li>
          <li><strong>Need help:</strong> {NEEDS_HELP_RULE_TEXT}</li>
          <li><strong>Lessons to reteach:</strong> lessons where the class average is below 70, or at least 10 points below the average of all lessons. Tap a lesson to see which levels students missed most.</li>
          <li><strong>Approving students:</strong> new student requests wait in <Link to="/instructor/requests">Account Requests</Link>. Students cannot sign in until you approve them.</li>
        </ul>
      </details>
    </>
  );
}
