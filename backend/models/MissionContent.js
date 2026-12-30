import mongoose from 'mongoose';

const { Schema } = mongoose;

/*
 * The edited content of mission levels (docs/mission-editor.md). The Mission
 * document itself is never changed: it is the built-in default. These
 * collections only hold what staff changed on top of it.
 *
 * All of them are looked up by _id, so none needs an extra index.
 */

const change = { _id: false };
const changeSchema = new Schema({
  key: { type: String, required: true },
  value: { type: Schema.Types.Mixed },
  // A symptom or disease chosen from the approved list, copied here so the level never needs a second lookup.
  term: { type: Schema.Types.Mixed, default: undefined },
}, change);

const editorSchema = new Schema({ id: { type: Schema.Types.ObjectId, default: null }, name: { type: String, default: 'System' }, role: { type: String, default: 'system' } }, change);

/**
 * One document per level (_id = the mission's id): the version students get
 * now (`current`, null = the built-in default) and the one draft.
 */
const missionContentSchema = new Schema(
  {
    _id: { type: Schema.Types.ObjectId, ref: 'Mission' },
    current: {
      type: new Schema({
        versionId: { type: String, required: true },
        versionNumber: { type: Number, required: true },
        isDefault: { type: Boolean, default: false },
        changes: { type: [changeSchema], default: [] },
        maxXP: { type: Number, default: null },
        editor: { type: editorSchema, default: () => ({}) },
        publishedAt: { type: Date, default: Date.now },
      }, change),
      default: null,
    },
    draft: {
      type: new Schema({
        revision: { type: Number, required: true },
        changes: { type: [changeSchema], default: [] },
        maxXP: { type: Number, default: null },
        editor: { type: editorSchema, default: () => ({}) },
        updatedAt: { type: Date, default: Date.now },
      }, change),
      default: null,
    },
    // Counts every save, publish, restore and reset: an editor that is behind is told so.
    revision: { type: Number, default: 0 },
    lastVersion: { type: Number, default: 0 },
  },
  { collection: 'missioncontents', timestamps: true },
);

/**
 * Every published version, never changed or deleted. _id is
 * "<mission id>:v<number>", so a number cannot be used two times.
 */
const missionContentVersionSchema = new Schema(
  {
    _id: { type: String },
    missionId: { type: Schema.Types.ObjectId, ref: 'Mission', required: true },
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', default: null },
    versionNumber: { type: Number, required: true },
    status: { type: String, enum: ['published'], default: 'published' },
    kind: { type: String, enum: ['seed', 'publish', 'restore', 'reset'], required: true },
    fromVersion: { type: Number, default: null },
    isDefault: { type: Boolean, default: false },
    changes: { type: [changeSchema], default: [] },
    maxXP: { type: Number, default: null },
    // Version 1 from the seed script keeps a full copy of the built-in level, for the record.
    snapshot: { type: Schema.Types.Mixed, default: undefined },
    editor: { type: editorSchema, default: () => ({}) },
    publishedAt: { type: Date, default: Date.now },
  },
  { collection: 'missioncontentversions', timestamps: true },
);

/** A picture uploaded in the mission editor. _id is a random key. Never changed or deleted, so old versions keep it. */
const missionPictureSchema = new Schema(
  {
    _id: { type: String },
    missionId: { type: Schema.Types.ObjectId, ref: 'Mission', required: true },
    type: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    data: { type: Buffer, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    smallType: { type: String },
    small: { type: Buffer },
    bytes: { type: Number, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { collection: 'missionpictures', timestamps: { createdAt: true, updatedAt: false } },
);

/** A symptom or disease an admin added to the approved list of the Plant Clinic. _id is "<kind>:<term id>". */
const missionTermSchema = new Schema(
  {
    _id: { type: String },
    kind: { type: String, enum: ['symptom', 'disease'], required: true },
    term: { type: Schema.Types.Mixed, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { collection: 'missionterms', timestamps: true },
);

export const MissionContent = mongoose.model('MissionContent', missionContentSchema);
export const MissionContentVersion = mongoose.model('MissionContentVersion', missionContentVersionSchema);
export const MissionPicture = mongoose.model('MissionPicture', missionPictureSchema);
export const MissionTerm = mongoose.model('MissionTerm', missionTermSchema);
