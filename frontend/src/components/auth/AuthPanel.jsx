import { useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { returnPathFor } from '../../routes/RequireRole.jsx';
import Button, { IconButton } from '../common/Button.jsx';
import Icon from '../common/Icon.jsx';
import { Logo } from '../common/Display.jsx';
import LogoPair from '../common/LogoPair.jsx';
import { ROLE_HOME, ROLES } from '../../constants/roles.js';
import LoginForm from './LoginForm.jsx';
import PasswordResetFlow from './PasswordResetFlow.jsx';
import RegisterForm from './RegisterForm.jsx';
import VerifyEmailScreen from './VerifyEmailScreen.jsx';

/**
 * The split sign-in surface: brand panel on the left, form on the right.
 *
 * One component for both presentations. The landing page wraps it in a Modal
 * and passes `onClose` to get the X; /login and /register render it directly
 * on a page with no close button. Either way the views, the switching between
 * them and the auth calls are the same code.
 *
 * @param {{
 *   view: string,
 *   onChangeView: (view: string) => void,
 *   onClose?: () => void,
 * }} props
 */

/** Where the "Log in" button of the ready screen leaves the new student's email. */
export const READY_EMAIL_KEY = 'agricore.readyEmail';

export const AUTH_VIEWS = { LOGIN: 'login', REGISTER: 'register', FORGOT: 'forgot', PENDING: 'pending', VERIFY: 'verify', READY: 'ready' };

const HEADINGS = {
  [AUTH_VIEWS.LOGIN]: { title: 'Welcome back', subtitle: 'Sign in to your AgriCore account.' },
  [AUTH_VIEWS.REGISTER]: { title: 'Create your account', subtitle: 'Join AgriCore for Principles of Crop Protection I.' },
  [AUTH_VIEWS.PENDING]: { title: 'Request sent', subtitle: null },
  [AUTH_VIEWS.READY]: { title: 'Your account is ready.', subtitle: null },
  [AUTH_VIEWS.VERIFY]: { title: 'Check your email', subtitle: null },
};

export default function AuthPanel({ view, onChangeView, onClose, admin = false }) {
  const navigate = useNavigate();
  // The reset flow owns its step titles and reports them up.
  const [resetTitle, setResetTitle] = useState('Reset password');
  // The section the new student asked to join, for the "Request sent" screen.
  const [pendingSection, setPendingSection] = useState('');
  const [waitingForHead, setWaitingForHead] = useState(false);
  // The email of a student whose section approved them right away, filled in on the login.
  const [readyEmail, setReadyEmail] = useState('');
  // A teacher who has to type the code sent to their email (from registering or signing in).
  const [verifyInfo, setVerifyInfo] = useState(null);
  const askForCode = (info) => {
    setVerifyInfo(info);
    onChangeView(AUTH_VIEWS.VERIFY);
  };

  /* Stable identity: the reset flow reports its title from an effect keyed on
     this callback, so a new function each render would loop. */
  const handleResetTitle = useCallback((title) => setResetTitle(title), []);

  const location = useLocation();
  const { sessionNotice } = useAuth();

  // Back to the page a route guard (or an expired session) sent them away from.
  const goHome = (user) => {
    onClose?.();
    navigate(returnPathFor(user, location.state?.from), { replace: true });
  };

  const heading =
    view === AUTH_VIEWS.FORGOT
      ? { title: resetTitle, subtitle: null }
      : admin
        ? { title: 'Administrator Login', subtitle: 'Sign in with your administrator account.' }
        : view === AUTH_VIEWS.PENDING && waitingForHead
          ? { title: 'Waiting for approval', subtitle: null }
          : HEADINGS[view] ?? HEADINGS[AUTH_VIEWS.LOGIN];

  return (
    <div className={`auth-split auth-split--${view}`}>
      {/* ── Brand panel ── */}
      <aside className="auth-brand" aria-hidden="true">
        <span className="auth-brand__wash" />
        <svg className="auth-brand__shapes" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
          <path className="shape shape--a" d="M40 90 Q150 20 250 80 Q170 170 40 90 Z" />
          <path className="shape shape--b" d="M300 420 Q400 360 392 470 Q330 540 300 420 Z" />
          <path className="shape shape--c" d="M-30 330 Q90 280 140 380 Q60 470 -30 330 Z" />
          <circle className="shape shape--d" cx="330" cy="150" r="58" />
          <path className="shape shape--e" d="M120 520 Q210 470 260 560 Q180 610 120 520 Z" />
        </svg>

        <div className="auth-brand__content">
          <LogoPair tone="dark" className="auth-brand__logos" />
          <p className="auth-brand__welcome">Welcome to</p>
          <span className="auth-brand__logo"><Logo light /></span>
          <p className="auth-brand__tagline">Principles of Crop Protection I</p>
        </div>
      </aside>

      {/* ── Form panel ── */}
      <div className="auth-form-panel">
        {onClose && (
          <div className="auth-form-panel__close">
            <IconButton icon="x" label="Close" onClick={onClose} />
          </div>
        )}

        <div className="auth-form-panel__inner">
          <header className="auth-form-panel__head">
            <h1>{heading.title}</h1>
            {heading.subtitle && <p>{heading.subtitle}</p>}
          </header>

          {view === AUTH_VIEWS.LOGIN && (
            <>
              {sessionNotice && (
                <p className="auth-notice" role="status">
                  <Icon name="info" size={16} /> {sessionNotice}
                </p>
              )}
              <LoginForm
                admin={admin}
                initialIdentifier={readyEmail}
                onSuccess={goHome}
                onForgotPassword={() => onChangeView(AUTH_VIEWS.FORGOT)}
                onEmailUnverified={(info) => askForCode({ ...info, fromLogin: true, cooldownSeconds: 0 })}
              />
              {!admin && (
                <p className="auth-switch">
                  Don&apos;t have an account?{' '}
                  <button type="button" className="auth-switch__link" onClick={() => onChangeView(AUTH_VIEWS.REGISTER)}>
                    Create Account
                  </button>
                </p>
              )}
            </>
          )}

          {view === AUTH_VIEWS.REGISTER && (
            <>
              <RegisterForm
                // A student account is active immediately, so registering signs them in.
                onSuccess={() => {
                  onClose?.();
                  navigate(ROLE_HOME[ROLES.STUDENT], { replace: true });
                }}
                onAccountReady={(sectionName, email) => {
                  setPendingSection(sectionName ?? '');
                  setReadyEmail(email ?? '');
                  onChangeView(AUTH_VIEWS.READY);
                }}
                onPendingApproval={(sectionName) => {
                  setWaitingForHead(false);
                  setPendingSection(sectionName ?? '');
                  onChangeView(AUTH_VIEWS.PENDING);
                }}
                onVerificationRequired={(info) => askForCode({ ...info, fromLogin: false })}
              />
              <p className="auth-switch">
                Already have an account?{' '}
                <button type="button" className="auth-switch__link" onClick={() => onChangeView(AUTH_VIEWS.LOGIN)}>
                  Sign in
                </button>
              </p>
            </>
          )}

          {view === AUTH_VIEWS.FORGOT && (
            <PasswordResetFlow
              portal={admin ? 'admin' : undefined}
              onTitleChange={handleResetTitle}
              // With no modal to close, cancelling returns to the sign-in view.
              onCancel={() => (onClose ? onClose() : onChangeView(AUTH_VIEWS.LOGIN))}
              onSignIn={() => onChangeView(AUTH_VIEWS.LOGIN)}
            />
          )}

          {view === AUTH_VIEWS.VERIFY && verifyInfo && (
            <VerifyEmailScreen
              key={`${verifyInfo.email}-${verifyInfo.fromLogin}`}
              email={verifyInfo.email}
              maskedEmail={verifyInfo.maskedEmail}
              cooldownSeconds={verifyInfo.cooldownSeconds}
              fromLogin={verifyInfo.fromLogin}
              onVerified={(user) => {
                setVerifyInfo(null);
                if (user.awaitingApproval) {
                  setWaitingForHead(true);
                  onChangeView(AUTH_VIEWS.PENDING);
                  return;
                }
                onClose?.();
                navigate(ROLE_HOME[user.role] ?? ROLE_HOME[ROLES.INSTRUCTOR], { replace: true });
              }}
              onUseDifferentEmail={() => {
                setVerifyInfo(null);
                onChangeView(verifyInfo.fromLogin ? AUTH_VIEWS.LOGIN : AUTH_VIEWS.REGISTER);
              }}
            />
          )}

          {view === AUTH_VIEWS.VERIFY && !verifyInfo && (
            <div className="auth-view auth-pending">
              <p role="status">Sign in with your email and password to get a new code.</p>
              <div className="auth-view__actions">
                <Button onClick={() => onChangeView(AUTH_VIEWS.LOGIN)}>Back to sign in</Button>
              </div>
            </div>
          )}

          {view === AUTH_VIEWS.READY && (
            <div className="auth-view auth-pending auth-ready">
              <span className="auth-pending__icon">
                <Icon name="check-circle" size={28} />
              </span>
              <p role="status">
                {pendingSection ? <>You joined <strong>{pendingSection}</strong>. </> : null}
                You can log in now with your email and the password you created.
              </p>
              <div className="auth-view__actions">
                <Button
                  iconRight="arrow-right"
                  onClick={() => {
                    // Kept for the login form even if the page changes on the way.
                    try { sessionStorage.setItem(READY_EMAIL_KEY, readyEmail); } catch { /* private mode */ }
                    onChangeView(AUTH_VIEWS.LOGIN);
                  }}
                >
                  Log in
                </Button>
              </div>
            </div>
          )}

          {view === AUTH_VIEWS.PENDING && (
            <div className="auth-view auth-pending">
              <span className="auth-pending__icon">
                <Icon name="user-check" size={28} />
              </span>
              {waitingForHead ? (
                <p role="status">Your email is verified. Waiting for the program head to approve your account. We will email you when it is done.</p>
              ) : (
              <p role="status">
                {pendingSection
                  ? <>Request sent. Your instructor for <strong>{pendingSection}</strong> will approve your account.</>
                  : 'Request sent. Your instructor will approve your account.'}{' '}
                You can sign in as soon as it has been approved.
              </p>
              )}
              <div className="auth-view__actions">
                <Button onClick={() => onChangeView(AUTH_VIEWS.LOGIN)}>Back to sign in</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
