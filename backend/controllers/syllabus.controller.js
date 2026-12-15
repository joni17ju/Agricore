import mongoose from 'mongoose';
import { canEditCourseContent } from '../middleware/auth.js';
import { Lesson, Mission, Module, SyllabusSequence, SyllabusVersion, Term } from '../models/index.js';
import { actorOf, logActivity } from '../utils/contentHistory.js';
import { httpError, toObjectId } from '../utils/http.js';
import { assignedSyllabusForStudent, studentSyllabusView } from '../utils/studentSyllabus.js';
import { syllabusMissionCoverage } from '../utils/syllabusCoverage.js';
import { storeSyllabusPdf, streamSyllabusPdf } from '../utils/syllabusStorage.js';

const isStudent = (user) => user?.role === 'student';
const isPublishedLesson = { isPublished: { $ne: false } };

function cleanTitle(value) {
  const title = String(value ?? '').trim();
  if (title.length < 3 || title.length > 120) throw httpError(400, 'Version title must be between 3 and 120 characters.');
  return title;
}

function publicVersion(version) {
  const plain = typeof version?.toObject === 'function' ? version.toObject() : version;
  if (!plain) return null;
  const { pdfFileId, pdfSha256, ...safe } = plain;
  return {
    ...safe,
    hasPdf: Boolean(pdfFileId),
    pdfUrl: pdfFileId ? `/api/syllabus-versions/${plain._id}/pdf` : null,
  };
}

async function findDraft(id) {
  const version = await SyllabusVersion.findById(toObjectId(id, 'syllabus version id'));
  if (!version) throw httpError(404, 'Syllabus version not found.');
  if (version.status !== 'draft') throw httpError(409, 'Published syllabus versions are immutable.');
  return version;
}

async function cleanMapping(value, session = null) {
  if (!Array.isArray(value) || !value.length || value.length > 50) {
    throw httpError(400, 'Map at least one module and no more than 50 modules.');
  }
  const seenModules = new Set();
  const rows = [];
  for (const [index, item] of value.entries()) {
    if (!item || typeof item !== 'object' || !Array.isArray(item.lessonIds) || !item.lessonIds.length) {
      throw httpError(400, `Mapping row ${index + 1} needs at least one lesson.`);
    }
    const moduleId = toObjectId(item.moduleId, `mapping[${index}].moduleId`);
    const moduleKey = String(moduleId);
    if (seenModules.has(moduleKey)) throw httpError(400, 'A module can appear only once in the mapping.');
    seenModules.add(moduleKey);
    const lessonIds = item.lessonIds.map((id) => toObjectId(id, `mapping[${index}].lessonIds`));
    if (new Set(lessonIds.map(String)).size !== lessonIds.length) throw httpError(400, 'A lesson can appear only once in a module mapping.');
    const module = await Module.findById(moduleId).select('_id').session(session).lean();
    if (!module) throw httpError(400, 'The mapping includes a module that is no longer available.');
    const lessons = await Lesson.find({ _id: { $in: lessonIds }, moduleId, ...isPublishedLesson }).select('_id').session(session).lean();
    if (lessons.length !== lessonIds.length) throw httpError(400, 'Every mapped lesson must be an available lesson in its selected module.');
    rows.push({ moduleId, lessonIds });
  }
  return rows;
}

function cleanMappingOrder(value = 'shared') {
  if (value !== 'shared' && value !== 'custom') throw httpError(400, 'Invalid syllabus mapping order.');
  return value;
}

async function orderMapping(mapping, order, session = null) {
  if (order === 'custom' || !mapping.length) return mapping;
  const modules = await Module.find({ _id: { $in: mapping.map((row) => row.moduleId) } })
    .select('moduleNumber').session(session).lean();
  const lessons = await Lesson.find({ _id: { $in: mapping.flatMap((row) => row.lessonIds) } })
    .select('lessonNumber').session(session).lean();
  const moduleOrder = new Map(modules.map((module) => [String(module._id), module.moduleNumber]));
  const lessonOrder = new Map(lessons.map((lesson) => [String(lesson._id), lesson.lessonNumber]));
  const position = (orderById, id) => orderById.get(String(id)) ?? Number.MAX_SAFE_INTEGER;
  return [...mapping]
    .sort((a, b) => position(moduleOrder, a.moduleId) - position(moduleOrder, b.moduleId))
    .map(({ moduleId, lessonIds }) => ({
      moduleId,
      lessonIds: [...lessonIds].sort((a, b) => position(lessonOrder, a) - position(lessonOrder, b)),
    }));
}

export async function getPublishedSyllabusOverview(req, res) {
  const versions = await SyllabusVersion.find(canEditCourseContent(req.user) ? {} : { status: { $ne: 'draft' } })
    .select('versionNumber title status mapping mappingOrder').sort({ versionNumber: -1 }).lean();
  const version = versions.find(({ status }) => status === 'current');
  return res.json({
    versions,
    syllabus: version ? {
      versionNumber: version.versionNumber,
      title: version.title,
      status: version.status,
      moduleCount: version.mapping.length,
      lessonCount: version.mapping.reduce((count, row) => count + row.lessonIds.length, 0),
    } : null,
  });
}

export async function listSyllabusVersions(req, res) {
  const versions = await SyllabusVersion.find().sort({ versionNumber: -1 }).lean();
  const terms = await Term.find({ syllabusVersionId: { $in: versions.map((item) => item._id) } }).select('name syllabusVersionId isCurrent endedAt').lean();
  res.json(versions.map((version) => ({
    ...publicVersion(version),
    assignedBatches: terms.filter((term) => String(term.syllabusVersionId) === String(version._id)).map((term) => ({
      name: term.name,
      isCurrent: term.isCurrent,
      endedAt: term.endedAt,
    })),
  })));
}

export async function createSyllabusVersion(req, res) {
  const title = cleanTitle(req.body?.title);
  const copyFrom = req.body?.copyFromVersionId;
  const source = copyFrom ? await SyllabusVersion.findById(toObjectId(copyFrom, 'source syllabus version')).select('mapping mappingOrder').lean() : null;
  if (copyFrom && !source) throw httpError(404, 'The source syllabus version could not be found.');
  const mappingOrder = cleanMappingOrder(source?.mappingOrder);
  const mapping = await orderMapping(source?.mapping ?? [], mappingOrder);
  const sequence = await SyllabusSequence.findOneAndUpdate(
    { _id: 'syllabus-version' },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  const version = await SyllabusVersion.create({
    versionNumber: sequence.value,
    title,
    mapping,
    mappingOrder,
    createdBy: req.user?._id ?? null,
  });
  await logActivity({
    entityType: 'term',
    entityId: version._id,
    entityTitle: title,
    action: 'create-syllabus-version',
    actor: actorOf(req.user),
    summary: `Created draft syllabus version ${version.versionNumber}.`,
  });
  res.status(201).json(publicVersion(version));
}

export async function updateSyllabusVersion(req, res) {
  const version = await findDraft(req.params.id);
  const { title, mapping, mappingOrder } = req.body ?? {};
  const changes = [];
  if (title !== undefined) {
    version.title = cleanTitle(title);
    changes.push('title');
  }
  if (mapping !== undefined || mappingOrder !== undefined) {
    const input = mapping === undefined ? version.mapping : mapping;
    const validMapping = Array.isArray(input) && input.length === 0 ? [] : await cleanMapping(input);
    version.mappingOrder = cleanMappingOrder(mappingOrder === undefined ? version.mappingOrder : mappingOrder);
    version.mapping = await orderMapping(validMapping, version.mappingOrder);
    changes.push('mapping');
  }
  if (changes.length) {
    version.$where = { status: 'draft' };
    try {
      await version.save();
    } catch (error) {
      if (error instanceof mongoose.Error.DocumentNotFoundError) {
        throw httpError(409, 'This syllabus version is no longer a draft.');
      }
      throw error;
    }
    await logActivity({
      entityType: 'term',
      entityId: version._id,
      entityTitle: version.title,
      action: 'edit-syllabus-draft',
      actor: actorOf(req.user),
      summary: `Updated draft syllabus version ${version.versionNumber}.`,
      changedFields: changes,
    });
  }
  res.json(publicVersion(version));
}

export async function uploadSyllabusPdf(req, res) {
  const version = await findDraft(req.params.id);
  const saved = await storeSyllabusPdf(req, version);
  await logActivity({
    entityType: 'term',
    entityId: saved._id,
    entityTitle: saved.title,
    action: 'upload-syllabus-pdf',
    actor: actorOf(req.user),
    summary: `Uploaded the official PDF for syllabus version ${saved.versionNumber}.`,
    changedFields: ['pdf'],
  });
  res.json(publicVersion(saved));
}

export async function publishSyllabusVersion(req, res) {
  const versionId = toObjectId(req.params.id, 'syllabus version id');
  const { title, mapping, mappingOrder } = req.body ?? {};
  const session = await mongoose.startSession();
  let published;
  try {
    await session.withTransaction(async () => {
      const version = await SyllabusVersion.findOne({ _id: versionId, status: 'draft' }).session(session);
      if (!version) throw httpError(404, 'Draft syllabus version not found.');
      if (!version.pdfFileId) throw httpError(400, 'Upload the official PDF before publishing.');
      const pdf = await mongoose.connection.db.collection('syllabusPdfs.files').findOne({ _id: version.pdfFileId }, { session });
      if (!pdf) throw httpError(400, 'Upload the official PDF again before publishing this version.');
      version.mappingOrder = cleanMappingOrder(mappingOrder === undefined ? version.mappingOrder : mappingOrder);
      const validMapping = await cleanMapping(mapping === undefined ? version.mapping : mapping, session);
      version.mapping = await orderMapping(validMapping, version.mappingOrder, session);
      if (title !== undefined) version.title = cleanTitle(title);
      await version.validate();
      await SyllabusVersion.updateOne({ status: 'current' }, { $set: { status: 'archived' } }, { session });
      version.status = 'current';
      version.publishedAt = new Date();
      version.publishedBy = req.user?._id ?? null;
      await version.save({ session });
      published = version.toObject();
    });
  } finally {
    await session.endSession();
  }
  await logActivity({
    entityType: 'term',
    entityId: published._id,
    entityTitle: published.title,
    action: 'publish-syllabus-version',
    actor: actorOf(req.user),
    summary: `Published syllabus version ${published.versionNumber}.`,
  });
  res.json(publicVersion(published));
}

export async function reviewSyllabusVersion(req, res) {
  const version = await findDraft(req.params.id);
  const title = req.body?.title === undefined ? version.title : cleanTitle(req.body.title);
  const mapping = await cleanMapping(req.body?.mapping === undefined ? version.mapping : req.body.mapping);
  if (!version.pdfFileId || !await mongoose.connection.db.collection('syllabusPdfs.files').findOne({ _id: version.pdfFileId })) {
    throw httpError(400, 'Upload the official PDF before publishing.');
  }
  res.json({ title, missionCoverage: await syllabusMissionCoverage({ mapping }) });
}

export async function getSyllabusVersion(req, res) {
  const version = await SyllabusVersion.findById(toObjectId(req.params.id, 'syllabus version id')).lean();
  if (!version) throw httpError(404, 'Syllabus version not found.');
  res.json({ ...publicVersion(version), missionCoverage: await syllabusMissionCoverage(version) });
}

export async function assignSyllabusToTerm(req, res) {
  const termId = toObjectId(req.params.id, 'term id');
  const versionId = toObjectId(req.body?.syllabusVersionId, 'syllabusVersionId');
  const [term, version] = await Promise.all([
    Term.findById(termId),
    SyllabusVersion.findById(versionId),
  ]);
  if (!term) throw httpError(404, 'Batch not found.');
  if (term.endedAt) throw httpError(409, 'An ended batch cannot be assigned a different syllabus.');
  if (!version || version.status !== 'current') throw httpError(400, 'Assign the currently published syllabus version.');
  if (String(term.syllabusVersionId ?? '') === String(version._id)) throw httpError(409, 'This batch already has that syllabus version.');

  const coverage = await syllabusMissionCoverage(version);
  const needsReview = coverage.excludedMissionLevels > 0;
  const acknowledged = req.body?.missionCoverageAcknowledged === true;
  const reason = String(req.body?.missionCoverageReason ?? '').trim().replace(/\s+/g, ' ').slice(0, 500);
  if (needsReview && (!acknowledged || reason.length < 10)) {
    throw httpError(400, 'Review the affected Mission levels and provide an acknowledgment with a rationale of at least 10 characters.');
  }

  const previousVersionId = term.syllabusVersionId ?? null;
  const assignment = {
    previousVersionId,
    syllabusVersionId: version._id,
    changedBy: req.user?._id ?? null,
    assignedAt: new Date(),
    reason: String(req.body?.reason ?? '').trim().replace(/\s+/g, ' ').slice(0, 500),
    missionCoverageAcknowledged: needsReview && acknowledged,
    missionCoverageReason: needsReview ? reason : '',
  };
  const updated = await Term.findOneAndUpdate(
    { _id: term._id, endedAt: null, syllabusVersionId: previousVersionId },
    { $set: { syllabusVersionId: version._id }, $push: { syllabusAssignments: assignment } },
    { returnDocument: 'after' },
  );
  if (!updated) throw httpError(409, 'The batch or its syllabus assignment changed. Reload the page and try again.');
  const previousVersion = previousVersionId ? await SyllabusVersion.findById(previousVersionId).select('versionNumber title').lean() : null;
  await logActivity({
    entityType: 'term',
    entityId: term._id,
    entityTitle: term.name,
    action: 'assign-syllabus',
    actor: actorOf(req.user),
    summary: `Assigned syllabus version ${version.versionNumber} to "${term.name}".`,
    changedFields: ['syllabus'],
    details: {
      previousVersionNumber: previousVersion?.versionNumber ?? null,
      syllabusVersionNumber: version.versionNumber,
      missionCoverageAcknowledged: needsReview && acknowledged,
    },
  });
  res.json({
    term: { _id: updated._id, name: updated.name, syllabusVersionId: updated.syllabusVersionId },
    previousVersion,
    version: publicVersion(version),
    missionCoverage: coverage,
  });
}

export async function getAssignedSyllabus(req, res) {
  res.json(await studentSyllabusView(req.user));
}

export async function streamAssignedOrEditorSyllabusPdf(req, res) {
  const version = await SyllabusVersion.findById(toObjectId(req.params.id, 'syllabus version id')).select('status pdfFileId').lean();
  if (!version?.pdfFileId) throw httpError(404, 'Syllabus PDF not found.');
  if (isStudent(req.user)) {
    const assignment = await assignedSyllabusForStudent(req.user);
    if (!assignment.version || String(assignment.version._id) !== String(version._id)) {
      throw httpError(404, 'Syllabus PDF not found.');
    }
  }
  await streamSyllabusPdf(version.pdfFileId, res);
}
