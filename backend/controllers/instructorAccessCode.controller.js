import { httpError } from '../utils/http.js';
import { rotateInstructorAccessCode } from '../utils/instructorAccessCode.js';
import { InstructorAccessCode } from '../models/index.js';

export async function instructorAccessCodeStatus(req, res) {
  const record = await InstructorAccessCode.findById('active').select('createdBy updatedAt rotatedAt').lean();
  res.json(record
    ? { configured: true, createdBy: record.createdBy, updatedAt: record.updatedAt, rotatedAt: record.rotatedAt }
    : { configured: false, createdBy: null, updatedAt: null, rotatedAt: null });
}

export async function rotateInstructorAccessCodeRoute(req, res) {
  const result = await rotateInstructorAccessCode({
    _id: req.user._id,
    name: `${req.user.firstName} ${req.user.lastName}`.trim(),
    role: req.user.role,
  });
  if (!result?.code) throw httpError(500, 'The instructor access code could not be created.');
  res.status(201).json({
    code: result.code,
    createdBy: result.record.createdBy,
    updatedAt: result.record.updatedAt,
    rotatedAt: result.record.rotatedAt,
  });
}
