import { useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import './exportMenu.css';

export const PRIVACY_NOTE = 'This file has student information. Keep it private.';
export const SHEETS_HELP = 'How to open in Google Sheets: download the Excel file, upload it to Google Drive and open it with Google Sheets. Or in Google Sheets choose File, Import, Upload and pick the CSV.';
export const PREPARING = 'Preparing your file...';

/** Runs one download at a time and keeps a friendly error for Retry. */
export function useDownload(run) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const start = async (format) => {
    setBusy(format);
    setError(null);
    try {
      await run(format);
    } catch (problem) {
      setError({ format, message: problem?.status === 403 ? (problem.message || 'You do not have access to this file.') : 'The file could not be made. Please try again.' });
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, start, clear: () => setError(null) };
}

/** A small error line with Retry. */
export function DownloadError({ error, onRetry }) {
  if (!error) return null;
  return (
    <p className="rp-error" role="alert">
      <Icon name="alert" size={16} /> {error.message}
      <Button variant="ghost" size="sm" className="btn-touch" icon="refresh" onClick={() => onRetry(error.format)}>Retry</Button>
    </p>
  );
}

export function PrivacyNote() {
  return <p className="rp-privacy"><Icon name="shield" size={16} /> {PRIVACY_NOTE}</p>;
}

/** The two download buttons of an export card. */
export function DownloadButtons({ download, disabled = false }) {
  const { busy, error, start } = download;
  return (
    <>
      <div className="rp-export__buttons">
        <Button className="btn-touch" icon="save" isLoading={busy === 'xlsx'} disabled={disabled || Boolean(busy)} onClick={() => start('xlsx')}>
          {busy === 'xlsx' ? PREPARING : 'Download Excel (.xlsx)'}
        </Button>
        <Button variant="secondary" className="btn-touch" icon="file" isLoading={busy === 'csv'} disabled={disabled || Boolean(busy)} onClick={() => start('csv')}>
          {busy === 'csv' ? PREPARING : 'Download CSV'}
        </Button>
      </div>
      <DownloadError error={error} onRetry={start} />
    </>
  );
}
