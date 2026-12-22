import Button from '../common/Button.jsx';
import { downloadInstructorReport } from '../../services/reportsService.js';
import { DownloadError, PREPARING, PrivacyNote, useDownload } from './exportParts.jsx';

/** "Download student report" in the student panel: one student's report as Excel or CSV. */
export default function StudentReportButtons({ studentId, name }) {
  const download = useDownload((format) => downloadInstructorReport({ type: 'student', format, studentId }));
  const { busy, error, start } = download;
  return (
    <div className="ex-student">
      <p className="ex-student__line">Scores per module, missions, XP, completion and remarks for {name}.</p>
      <div className="ex-student__buttons" role="group" aria-label="Download student report">
        <Button className="btn-touch" icon="save" isLoading={busy === 'xlsx'} disabled={Boolean(busy)} onClick={() => start('xlsx')} aria-label={`Download student report for ${name} as Excel`}>
          {busy === 'xlsx' ? PREPARING : 'Download Excel (.xlsx)'}
        </Button>
        <Button variant="secondary" className="btn-touch" icon="file" isLoading={busy === 'csv'} disabled={Boolean(busy)} onClick={() => start('csv')} aria-label={`Download student report for ${name} as CSV`}>
          {busy === 'csv' ? PREPARING : 'Download CSV'}
        </Button>
      </div>
      <DownloadError error={error} onRetry={start} />
      <PrivacyNote />
    </div>
  );
}
