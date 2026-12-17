import { useState } from 'react';
import Card from '../../components/common/Card.jsx';
import { ErrorState, LoadingState, PageHeader } from '../../components/common/Display.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { useToast } from '../../context/ToastContext.jsx';
import { getSettings, saveSettings } from '../../services/adminService.js';
import { SettingSwitch } from '../instructor/SectionsPage.jsx';

export default function AdminSettingsPage() {
  useDocumentTitle('System settings');
  const toast = useToast();
  const { data, error, isLoading, reload } = useAsync(getSettings, []);
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState(null);
  const settings = saved ?? data;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (isLoading || !settings) return <LoadingState label="Loading settings..." />;

  const change = async (key, value) => {
    setBusy(key);
    try {
      setSaved(await saveSettings({ [key]: value }));
      toast.success('Saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="page admin-page">
      <PageHeader title="System settings" subtitle="These choices apply to the whole school." />
      <Card title="Sign up" icon="users">
        <SettingSwitch
          id="set-registration"
          label="Registration is open"
          help="When off, nobody can create a new student or instructor account."
          on={settings.registrationOpen}
          busy={busy === 'registrationOpen'}
          onToggle={(value) => change('registrationOpen', value)}
        />
        <SettingSwitch
          id="set-approve-instructors"
          label="Approve instructor accounts"
          help="On: only accounts you approve can log in as instructors. Off: new instructor accounts are accepted right away."
          on={settings.requireInstructorApproval}
          busy={busy === 'requireInstructorApproval'}
          onToggle={(value) => change('requireInstructorApproval', value)}
        />
        {settings.requireInstructorApproval === false && (
          <p className="admin-warning" role="alert">Anyone who registers as an instructor will get instructor access. Turn this on again after the instructor sign up is done.</p>
        )}
      </Card>
      <Card title="New sections" icon="layers">
        <p className="text-muted">These two choices are the starting point for sections made from now on. Each section can still change them.</p>
        <SettingSwitch
          id="set-auto-approve"
          label="Approve students automatically"
          help="New students join a new section without waiting for their instructor."
          on={settings.autoApproveStudents}
          busy={busy === 'autoApproveStudents'}
          onToggle={(value) => change('autoApproveStudents', value)}
        />
        <SettingSwitch
          id="set-require-password"
          label="Require a section password"
          help="Students must type the section password to join a new section."
          on={settings.requireSectionPassword}
          busy={busy === 'requireSectionPassword'}
          onToggle={(value) => change('requireSectionPassword', value)}
        />
      </Card>
    </div>
  );
}
