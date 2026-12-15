import { useEffect, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../common/Display.jsx';
import { downloadSyllabusPdf, formatSyllabusVersion } from '../../services/syllabusService.js';

export default function SyllabusPdfViewer({ version }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  const viewer = useRef(null);

  useEffect(() => {
    if (version.hasPdf === false) return undefined;
    let active = true;
    let url;
    downloadSyllabusPdf(version._id).then((pdf) => {
      if (!active) return;
      if (pdf.type !== 'application/pdf' || !pdf.size) throw new Error('This syllabus did not return a readable PDF.');
      url = URL.createObjectURL(pdf);
      setResult({ url });
    }).catch((error) => { if (active) setResult({ error }); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [version._id, version.hasPdf, attempt]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(viewer.current && document.fullscreenElement === viewer.current));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  if (version.hasPdf === false || result?.error?.status === 404) {
    return <EmptyState icon="file" title="No PDF available" message="There is no uploaded PDF for this syllabus version." />;
  }
  if (!result) return <LoadingState label="Loading syllabus PDF…" />;
  if (result.error) return <ErrorState error={result.error} onRetry={() => { setResult(null); setAttempt((value) => value + 1); }} />;

  const filename = `AgriCore-Syllabus-${formatSyllabusVersion(version.versionNumber)}.pdf`;
  const canEmbed = navigator.pdfViewerEnabled !== false;
  const toggleFullscreen = async () => {
    setFullscreenError('');
    try {
      if (fullscreen) await document.exitFullscreen();
      else await viewer.current.requestFullscreen();
    } catch {
      setFullscreenError('Fullscreen is unavailable. Open the PDF in a new tab instead.');
    }
  };

  return <section className="syllabus-pdf" ref={viewer} aria-label="Syllabus PDF viewer">
    <div className="syllabus-pdf__actions">
      <a className="btn btn--sm btn--secondary" href={result.url} download={filename}>Download PDF</a>
      <a className="btn btn--sm btn--secondary" href={result.url} target="_blank" rel="noopener noreferrer">Open in new tab</a>
      {canEmbed && document.fullscreenEnabled && (
        <Button size="sm" variant="secondary" onClick={toggleFullscreen}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</Button>
      )}
    </div>
    {fullscreenError && <p className="form-error" role="alert">{fullscreenError}</p>}
    {canEmbed ? (
      <iframe className="syllabus-pdf__frame" title={`${version.title} PDF`} src={`${result.url}#toolbar=1`} allowFullScreen />
    ) : <p className="text-muted">Open the PDF in a new tab or download it to use your device’s PDF viewer.</p>}
  </section>;
}
