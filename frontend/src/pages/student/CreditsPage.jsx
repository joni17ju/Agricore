import { useEffect, useState } from 'react';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import Card from '../../components/common/Card.jsx';
import { LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { loadCoverCredits, viaCommons } from '../../components/student/CoverCredits.jsx';
import { licenceUrlOf, needsCredit } from '../../utils/photoCredit.js';
import { api } from '../../services/apiClient.js';
import { LEADERBOARD_ART } from '../../components/leaderboard/leaderboardArt.js';
import '../../components/student/credits.css';

const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

/**
 * Every credit file, read as it is (nothing here changes the credits data).
 * Only photos whose license asks for a credit are listed; CC0 and public
 * domain photos, and groups left empty, are left out. A photo that staff added
 * in a mission with a name but no license keeps its credit too.
 */
export async function loadAllCredits() {
  const groups = await loadEveryCredit();
  return groups.map((g) => ({ ...g, items: g.items.filter((item) => needsCredit(item.licence)).concat(g.key === 'missions' ? g.items.filter((item) => !item.licence) : []) })).filter((g) => g.items.length > 0);
}

async function loadEveryCredit() {
  const [covers, figures, bugs, weeds, clinic, missions] = await Promise.all([
    loadCoverCredits(),
    getJson('/images/lessons/credits.json'),
    getJson('/images/entomology/module-3/credits.json'),
    getJson('/images/labelling/module-4/credits.json'),
    api.get('/credits/plant-clinic').catch(() => ({ photos: [] })),
    api.get('/credits/mission-photos').catch(() => ({ photos: [] })),
  ]);
  return [
    {
      key: 'covers',
      title: 'Module cover photos',
      items: (covers ?? []).map((c) => ({ id: c.file, what: `Module ${c.module}: ${c.photo}`, author: c.author, licence: c.licence, licenceUrl: c.licenceUrl, source: c.source, note: viaCommons(c) ? 'via Wikimedia Commons, cropped' : c.changes })),
    },
    {
      key: 'figures',
      title: 'Lesson figures',
      items: (Array.isArray(figures) ? figures : []).map((f) => ({ id: f.file, what: `Module ${f.module}, ${f.lessonTitle}: ${f.title}`, author: f.author, licence: f.licence, licenceUrl: f.licenceUrl, source: f.source, note: f.changes })),
    },
    {
      key: 'bugs',
      title: 'Bug Lab insect photos (Module 3)',
      items: (bugs?.photos ?? []).map((p) => ({ id: p.file, what: `${p.species} (${p.scientific})`, author: p.author, licence: p.licence, licenceUrl: p.licenceUrl, source: p.page ?? p.source })),
    },
    {
      key: 'weeds',
      title: 'Weed photos (Module 4)',
      items: Object.entries(weeds ?? {}).map(([file, w]) => ({ id: file, what: w.weed, author: w.author, licence: w.license, licenceUrl: w.licenseUrl, source: w.source })),
    },
    {
      key: 'clinic',
      title: 'Plant Clinic leaf photos (Module 2)',
      help: 'Listed without the plant or problem they show, so no game answer is given away. After a level, each photo in your results also has a small (i) button with its credit.',
      items: (clinic?.photos ?? []).map((p) => ({ id: p.source, what: null, author: p.author, licence: p.license, licenceUrl: p.licenseUrl, source: p.source })),
    },
    {
      key: 'missions',
      title: 'Photos added by your instructors in the missions',
      items: (missions?.photos ?? []).map((p, i) => ({ id: `mission-${i}`, what: `Module ${p.module}`, author: p.author, licence: p.licence, licenceUrl: p.licenceUrl ?? licenceUrlOf(p.licence), source: p.source })),
    },
    {
      key: 'leaderboard',
      title: 'Leaderboard artwork',
      help: LEADERBOARD_ART.length ? null : 'The podium, medals, trophy and decorations are drawn for AgriCore. No outside images are used.',
      items: LEADERBOARD_ART.map((a) => ({ id: a.name, what: a.name, author: a.author, licence: a.licence, licenceUrl: a.licenceUrl, source: a.source })),
    },
  ];
}

function CreditItem({ item }) {
  return (
    <li className="credits__item">
      {item.what && <span className="credits__what">{item.what}</span>}
      <span className="credits__by">
        {item.author}
        {item.licence && <>{', '}{item.licenceUrl ? <a href={item.licenceUrl} target="_blank" rel="noopener noreferrer license">{item.licence}</a> : item.licence}</>}
        {item.source && <>{', '}<a href={item.source} target="_blank" rel="noopener noreferrer">source</a></>}
        {item.note && <span className="credits__note"> ({item.note})</span>}
      </span>
    </li>
  );
}

/** Photo credits: the photos on the student side whose license asks for a credit (opened from the Profile page). */
export default function CreditsPage() {
  useDocumentTitle('Photo credits');
  const [groups, setGroups] = useState(null);
  useEffect(() => {
    let live = true;
    loadAllCredits().then((list) => live && setGroups(list));
    return () => { live = false; };
  }, []);
  return (
    <div className="page credits">
      <PageHeader title="Photo credits" subtitle="These photos are shared by their authors under licenses that ask for a credit. Thank you to every photographer." />
      {!groups && <LoadingState label="Loading the credits…" />}
      {groups?.map((group) => (
        <Card key={group.key} title={group.title} icon="camera" className="credits__group" data-credits={group.key}>
          {group.help && <p className="credits__help">{group.help}</p>}
          {group.items.length > 0 && (
            <ul className="credits__list">
              {group.items.map((item) => <CreditItem key={item.id} item={item} />)}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}
