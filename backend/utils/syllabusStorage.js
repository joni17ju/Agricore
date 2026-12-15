import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import { httpError } from './http.js';

export const MAX_SYLLABUS_PDF_BYTES = 25 * 1024 * 1024;
const BUCKET_NAME = 'syllabusPdfs';

async function deleteWithLog(bucket, fileId, reason) {
  try {
    await bucket.delete(fileId);
  } catch (error) {
    // GridFS reports a missing file after deleting any orphaned chunks.
    if (error.message !== `File not found for id ${fileId}`) {
      console.error(`[syllabus] PDF cleanup failed (${reason})`, error.message);
    }
  }
}

export function syllabusPdfBucket() {
  if (!mongoose.connection.db) throw httpError(503, 'Syllabus storage is unavailable while the database is disconnected.');
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET_NAME });
}

function safeOriginalName(value) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(value ?? 'syllabus.pdf'));
  } catch {
    throw httpError(400, 'Provide a valid PDF filename.');
  }
  const name = decoded.replace(/\\/g, '/').split('/').at(-1).trim();
  return name.toLowerCase().endsWith('.pdf') ? name.slice(0, 160) : '';
}

export async function storeSyllabusPdf(req, syllabusVersion) {
  if (req.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
    throw httpError(415, 'Upload the official syllabus as a PDF file.');
  }
  const originalName = safeOriginalName(req.get('x-file-name'));
  if (!originalName) throw httpError(400, 'Provide a PDF filename.');
  if (Number(req.get('content-length')) > MAX_SYLLABUS_PDF_BYTES) {
    throw httpError(413, 'The syllabus PDF must be 25 MB or smaller.');
  }

  const bucket = syllabusPdfBucket();
  const hash = createHash('sha256');
  let size = 0;
  let prefix = Buffer.alloc(0);
  async function* inspect() {
    // Keep the request socket available for an HTTP error if validation fails.
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > MAX_SYLLABUS_PDF_BYTES) {
        throw httpError(413, 'The syllabus PDF must be 25 MB or smaller.');
      }
      if (prefix.length < 5) {
        const buffered = Buffer.concat([prefix, chunk]);
        prefix = buffered.subarray(0, 5);
        if (prefix.length < 5) continue;
        if (prefix.toString('ascii') !== '%PDF-') throw httpError(415, 'The uploaded file is not a valid PDF.');
        hash.update(buffered);
        yield buffered;
        continue;
      }
      hash.update(chunk);
      yield chunk;
    }
    if (!size) throw httpError(400, 'The syllabus PDF is empty.');
    if (prefix.length < 5) throw httpError(415, 'The uploaded file is not a valid PDF.');
  }
  const upload = bucket.openUploadStream(`syllabus-${syllabusVersion.versionNumber}.pdf`, {
    contentType: 'application/pdf',
    metadata: { syllabusVersionId: String(syllabusVersion._id) },
  });

  try {
    await pipeline(inspect(), upload);
  } catch (error) {
    req.resume();
    // GridFS deletion removes any chunks even when no file record was created.
    await deleteWithLog(bucket, upload.id, 'upload');
    throw error;
  }

  const previousFileId = syllabusVersion.pdfFileId;
  let updated;
  try {
    updated = await mongoose.model('SyllabusVersion').findOneAndUpdate(
      { _id: syllabusVersion._id, status: 'draft', pdfFileId: previousFileId },
      { $set: { pdfFileId: upload.id, pdfOriginalName: originalName, pdfSize: size, pdfSha256: hash.digest('hex') } },
      { returnDocument: 'after' },
    );
  } catch (error) {
    await deleteWithLog(bucket, upload.id, 'save metadata');
    throw error;
  }
  if (!updated) {
    await deleteWithLog(bucket, upload.id, 'draft changed');
    throw httpError(409, 'The syllabus draft or its PDF changed. Reload the page and try again.');
  }
  if (previousFileId && String(previousFileId) !== String(upload.id)) await deleteWithLog(bucket, previousFileId, 'replace');
  return updated;
}

export async function removeSyllabusPdf(fileId) {
  if (!fileId) return;
  await syllabusPdfBucket().delete(fileId);
}

export async function streamSyllabusPdf(fileId, res) {
  const id = typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;
  const files = mongoose.connection.db.collection(`${BUCKET_NAME}.files`);
  const file = await files.findOne({ _id: id });
  if (!file) throw httpError(404, 'Syllabus PDF not found.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', String(file.length));
  res.setHeader('Content-Disposition', 'inline; filename="AgriCore-Syllabus.pdf"');
  try {
    await pipeline(syllabusPdfBucket().openDownloadStream(id), res);
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw error;
  }
}
