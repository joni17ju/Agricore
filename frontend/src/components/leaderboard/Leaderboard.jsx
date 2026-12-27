/**
 * Section leaderboard UI (Proposal Fig 23) shared by students and instructors: a podium on a
 * hero panel (original artwork, PodiumArt.jsx) and the ranked list as cards.
 * Only display fields: name, XP, level and badge count. No emails or account details.
 */
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../common/Display.jsx';
import Icon from '../common/Icon.jsx';
import TrophyEmblem from '../illustrations/TrophyEmblem.jsx';
import { Crown, Laurel, Medal, Sparkles } from './PodiumArt.jsx';

const PODIUM_ORDER = [1, 0, 2]; // 2nd, 1st, 3rd

/** "Ana R." for students; instructors see the full name. */
export const displayName = (student, short = true) => (short ? `${student.firstName} ${student.lastName?.[0] ?? ''}.` : `${student.firstName} ${student.lastName}`);

export function Podium({ rows, highlightId, short = true }) {
  const top = rows.slice(0, 3);
  if (top.length === 0) return null;
  return (
    <div className="podium-stage">
      <span className="podium-stage__rays" aria-hidden="true" />
      <span className="podium-stage__glow" aria-hidden="true" />
      <Sparkles />
      <div className="podium" aria-label="Top three students">
        {PODIUM_ORDER.map((position) => {
          const row = top[position];
          const place = position + 1;
          if (!row) {
            // Fewer than three students: a quiet, empty step.
            return (
              <div key={`empty-${place}`} className={`podium__slot podium__slot--${place} is-empty`}>
                <span className="podium__placeholder" aria-hidden="true"><Icon name="user" size={22} /></span>
                <span className="podium__name podium__name--empty">Open spot</span>
                <div className="podium__step"><span className="podium__num">{place}</span></div>
              </div>
            );
          }
          const name = displayName(row.student, short);
          return (
            <div key={row.student._id} className={`podium__slot podium__slot--${place} ${row.student._id === highlightId ? 'is-me' : ''}`}>
              {place === 1 && (
                <span className="podium__trophy">
                  <Laurel side="left" />
                  <span className="podium__crown"><Crown size={34} /><TrophyEmblem size={58} /></span>
                  <Laurel side="right" />
                </span>
              )}
              <span className="podium__person">
                <Avatar firstName={row.student.firstName} lastName={row.student.lastName} size={place === 1 ? 68 : 54} className="podium__avatar" src={row.student.avatarUrl} />
                <span className="podium__medal"><Medal place={place} size={place === 1 ? 26 : 22} /></span>
              </span>
              <strong className="podium__name" title={name}>{name}</strong>
              <span className="podium__xp">{row.xp.toLocaleString()} XP</span>
              <div className="podium__step">
                <span className="podium__num">{row.rank}</span>
              </div>
            </div>
          );
        })}
      </div>
      <span className="podium-stage__ground" aria-hidden="true" />
    </div>
  );
}

export function RankChange({ value }) {
  // No change: nothing at all, so the # column shows only the rank.
  if (!value) return null;
  const up = value > 0;
  return (
    <span className={`rank-change rank-change--${up ? 'up' : 'down'}`} title={`${up ? 'Up' : 'Down'} ${Math.abs(value)} this week`}>
      <Icon name={up ? 'arrow-up' : 'arrow-down'} size={13} strokeWidth={2.6} />
      {Math.abs(value)}
    </span>
  );
}

/** The ranked list as white cards. The student's own row has a green ring; on a long list a
 * "Your position" bar stays at the bottom while that row is off screen. */
export function LeaderboardTable({ rows, highlightId, showMovement = true, short = true }) {
  const leader = Math.max(1, ...rows.map((row) => row.xp));
  const mine = rows.find((row) => row.student._id === highlightId) ?? null;
  const mineRef = useRef(null);
  const [mineVisible, setMineVisible] = useState(true);
  const long = rows.length > 8;
  useEffect(() => {
    if (!long || !mineRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setMineVisible(entry.isIntersecting), { threshold: 0.6 });
    observer.observe(mineRef.current);
    return () => observer.disconnect();
  }, [long, mine]);
  return (
    <>
      <ol className="leaderboard-table" aria-label="Rankings">
        {rows.map((row, index) => {
          const isMe = row.student._id === highlightId;
          const name = displayName(row.student, short);
          return (
            <li
              key={row.student._id}
              ref={isMe ? mineRef : undefined}
              className={`leaderboard-table__row anim-fade-up ${isMe ? 'is-me' : ''} ${row.rank <= 3 ? `is-top is-top-${row.rank}` : ''}`}
              style={{ '--i': Math.min(index, 12) }}
              tabIndex={0}
            >
              <span className="leaderboard-table__rank">
                <span className={`rank-badge rank-badge--${row.rank <= 3 ? row.rank : 'n'}`}>{row.rank}</span>
                {showMovement && <RankChange value={row.rankChange} />}
              </span>
              <span className="cell-user">
                <Avatar firstName={row.student.firstName} lastName={row.student.lastName} size={36} src={row.student.avatarUrl} />
                <span className="cell-user__text">
                  <strong className="cell-user__name" title={name}>{name}</strong>
                  {isMe && <span className="lb-you">You</span>}
                </span>
              </span>
              <span className="lb-level">Lv {row.level}</span>
              <span className="leaderboard-table__badges" title="Badges"><Icon name="award" size={14} /> {row.student.badgeCount}<span className="visually-hidden"> badges</span></span>
              <span className="leaderboard-table__xpcell">
                <strong className="leaderboard-table__xp">{row.xp.toLocaleString()} XP</strong>
                <span className="lb-xpbar" aria-hidden="true"><span style={{ width: `${Math.round((row.xp / leader) * 100)}%` }} /></span>
              </span>
            </li>
          );
        })}
      </ol>
      {long && mine && !mineVisible && (
        <div className="lb-mybar" role="status">
          <span className={`rank-badge rank-badge--${mine.rank <= 3 ? mine.rank : 'n'}`}>{mine.rank}</span>
          <span className="lb-mybar__text">Your position: <strong>#{mine.rank}</strong> with {mine.xp.toLocaleString()} XP</span>
          <button type="button" className="lb-mybar__go" onClick={() => mineRef.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>Show me</button>
        </div>
      )}
    </>
  );
}
