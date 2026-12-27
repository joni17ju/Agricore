import { useEffect, useId, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { DownloadError, PREPARING, PRIVACY_NOTE, useDownload } from './exportParts.jsx';

export const LOCKED_HINT = 'Ask the program head for the permission to export grades.';
export const EXCEL_SHEETS_HELP = 'How to open in Google Sheets: download the Excel file, upload it to Google Drive and open it with Google Sheets.';

const studentsText = (count) => `${count} ${count === 1 ? 'student' : 'students'}`;

/** A small locked line in place of the Download Excel button. */
export function ExportLocked({ className = '' }) {
  return <p className={`ex-locked ${className}`}><Icon name="lock" size={16} /> {LOCKED_HINT}</p>;
}

/** The 44 px info button with the Google Sheets help and the privacy line in a small popover. */
export function ExportInfo() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <span className="ex-info" ref={ref}>
      <button type="button" className="ex-info__btn" aria-label="About the Excel file" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((v) => !v)}>
        <Icon name="info" size={20} />
      </button>
      {open && (
        <span className="ex-info__pop" id={id} role="note">
          <span className="ex-info__line"><Icon name="help" size={16} /> {EXCEL_SHEETS_HELP}</span>
          <span className="ex-info__line ex-info__line--privacy"><Icon name="shield" size={16} /> {PRIVACY_NOTE}</span>
        </span>
      )}
    </span>
  );
}

/**
 * One primary "Download Excel" button (no CSV on this page). The number of students is in the
 * tooltip and in the "Preparing" toast; the info button next to it explains Google Sheets.
 */
export default function ExportMenu({ count, onDownload, disabled = false }) {
  const toast = useToast();
  const download = useDownload(onDownload);
  const busy = Boolean(download.busy);
  const start = () => {
    toast?.info?.(`Preparing ${studentsText(count)}...`);
    download.start('xlsx');
  };
  return (
    <>
      <Button size="sm" className="btn-touch ex-excel" icon="save" isLoading={busy} disabled={disabled || busy} onClick={start} title={`Download Excel: ${studentsText(count)}`}>
        {busy ? PREPARING : 'Download Excel'}
      </Button>
      <ExportInfo />
      <DownloadError error={download.error} onRetry={() => start()} />
    </>
  );
}
