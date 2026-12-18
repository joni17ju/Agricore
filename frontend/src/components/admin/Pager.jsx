import Button from '../common/Button.jsx';

/** Previous and Next with "Page 2 of 5". Hidden when everything fits on one page. */
export default function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  return (
    <nav className="manage-pager" aria-label="Pages">
      <Button size="sm" variant="secondary" icon="chevron-left" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
      <span aria-live="polite">Page {page} of {pages}</span>
      <Button size="sm" variant="secondary" iconRight="chevron-right" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </nav>
  );
}
