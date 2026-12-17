import { useEffect, useState } from 'react';
import AuthPanel, { AUTH_VIEWS } from '../../components/auth/AuthPanel.jsx';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';

/**
 * /admin/login: the hidden sign-in page of the administrator (program head).
 *
 * Same card, logo, colors, inputs and buttons as /login (it is the same
 * AuthPanel), but with no Student and Instructor toggle and no link to
 * register. Nothing links here. Search engines are told to skip it.
 */
export default function AdminLoginPage() {
  const [view, setView] = useState(AUTH_VIEWS.LOGIN);
  useDocumentTitle('Administrator Login');

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  return (
    <div className="auth-page">
      <div className="auth-page__card">
        <AuthPanel admin view={view} onChangeView={setView} />
      </div>
    </div>
  );
}
