import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { PageHeader } from '../../components/common/Display.jsx';
import PestDex from '../../components/missions/pest/PestDex.jsx';
import '../../components/missions/pest/pest.css';

/** The student's Pest Dex (Module 3), outside the game: every card they have discovered (a photo that needs a credit has a small (i) button). */
export default function PestDexPage() {
  useDocumentTitle('Pest Dex');
  return (
    <div className="page">
      <PageHeader title="Pest Dex" backTo="/student/missions" backLabel="All missions" />
      <div className="pid-dexpage"><PestDex /></div>
    </div>
  );
}
