import { SystemSetting } from '../models/index.js';

/** The school wide settings, with defaults when nothing was saved yet. */
export async function getSystemSettings() {
  const saved = await SystemSetting.findById('system').lean();
  return {
    registrationOpen: saved?.registrationOpen !== false,
    autoApproveStudents: saved?.autoApproveStudents === true,
    requireSectionPassword: saved?.requireSectionPassword !== false,
    requireInstructorApproval: saved?.requireInstructorApproval !== false,
  };
}

export async function registrationOpen() {
  return (await getSystemSettings()).registrationOpen;
}
