import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * A picture a teacher added to a 4 A's question or answer choice. Stored once
 * and never changed or deleted, so every lesson version that points at it
 * still shows it (replacing a picture uploads a new one). `key` is a random
 * id: it says nothing about the question or its answer.
 */
const lessonPictureSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    lessonId: { type: Schema.Types.ObjectId, ref: 'Lesson', required: true, index: true },
    type: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    data: { type: Buffer, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    thumbType: { type: String },
    thumb: { type: Buffer },
    bytes: { type: Number, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export default mongoose.model('LessonPicture', lessonPictureSchema);
