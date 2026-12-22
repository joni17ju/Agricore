import { useEffect, useId, useRef, useState } from 'react';
import Button from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import Modal from '../common/Modal.jsx';
import { DownloadError, PREPARING, PRIVACY_NOTE, SHEETS_HELP, useDownload } from './exportParts.jsx';

export const LOCKED_HINT = 'Ask the program head for the permission to export grades.';
const isPhone = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 560px)').matches);

/** A small locked line in place of the Export button. */
export function ExportLocked({ className = '' }) {
  return <p className={`ex-locked ${className}`}><Icon name="lock" size={16} /> {LOCKED_HINT}</p>;
}

function MenuItems({ onPick, busy }) {
  return (
    <>
      <button type="button" role="menuitem" className="ex-menu__item" onClick={() => onPick('xlsx')} disabled={Boolean(busy)}><Icon name="table" size={18} /> Download Excel (.xlsx)</button>
      <button type="button" role="menuitem" className="ex-menu__item" onClick={() => onPick('csv')} disabled={Boolean(busy)}><Icon name="file" size={18} /> Download CSV</button>
      <p className="ex-menu__help"><Icon name="help" size={14} /> {SHEETS_HELP}</p>
      <p className="ex-menu__privacy"><Icon name="shield" size={14} /> {PRIVACY_NOTE}</p>
    </>
  );
}

/**
 * The "Export" split button: the main part downloads Excel, the arrow opens a menu with Excel,
 * CSV and how to open the file in Google Sheets (a bottom sheet on phones).
 */
export default function ExportMenu({ count, onDownload, label = null, disabled = false }) {
  const download = useDownload(onDownload);
  const [open, setOpen] = useState(null);
  const ref = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (open !== 'menu') return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !ref.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const pick = (format) => { setOpen(null); download.start(format); };
  const text = label ?? `Export ${count} ${count === 1 ? 'student' : 'students'}`;
  const busy = download.busy;

  return (
    <div className="ex" ref={ref}>
      <div className="ex__split" role="group" aria-label={text}>
        <Button size="sm" className="btn-touch ex__main" icon="save" isLoading={Boolean(busy)} disabled={disabled || Boolean(busy)} onClick={() => download.start('xlsx')} title={text}>
          {busy ? PREPARING : 'Download Excel'}
        </Button>
        <Button
          size="sm"
          className="btn-touch ex__more"
          aria-label="More export choices"
          aria-haspopup={isPhone() ? 'dialog' : 'menu'}
          aria-expanded={Boolean(open)}
          aria-controls={open === 'menu' ? menuId : undefined}
          disabled={disabled || Boolean(busy)}
          onClick={() => setOpen((v) => (v ? null : isPhone() ? 'sheet' : 'menu'))}
        >
          <Icon name="chevron-down" size={18} />
        </Button>
      </div>
      <span className="ex__count">{text}</span>
      {open === 'menu' && (
        <div className="ex-menu" id={menuId} role="menu" aria-label="Export choices">
          <MenuItems onPick={pick} busy={busy} />
        </div>
      )}
      <Modal isOpen={open === 'sheet'} onClose={() => setOpen(null)} title="Export" description={text} className="ex-sheet">
        <div className="ex-sheet__list" role="menu" aria-label="Export choices">
          <MenuItems onPick={pick} busy={busy} />
        </div>
      </Modal>
      <DownloadError error={download.error} onRetry={download.start} />
    </div>
  );
}
