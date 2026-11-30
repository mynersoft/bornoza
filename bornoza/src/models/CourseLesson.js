import mongoose from "mongoose";

const lessonAttachmentSchema = new mongoose.Schema(
  {
    attachmentId: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["pdf", "video", "image", "audio", "link"],
      required: true,
    },
    title: { type: String, default: "", trim: true, maxlength: 160 },
    url: { type: String, required: true, trim: true, maxlength: 1200 },
    publicId: { type: String, default: null, trim: true },
    mimeType: { type: String, default: "", trim: true, maxlength: 120 },
    sizeBytes: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const lessonVocabSchema = new mongoose.Schema(
  {
    word: { type: String, required: true, trim: true, maxlength: 100 },
    meaningBn: { type: String, required: true, trim: true, maxlength: 240 },
    pronunciation: { type: String, default: "", trim: true, maxlength: 120 },
    partOfSpeech: { type: String, default: "noun", trim: true, maxlength: 40 },
    exampleEn: { type: String, default: "", trim: true, maxlength: 400 },
    exampleBn: { type: String, default: "", trim: true, maxlength: 400 },
  },
  { _id: false }
);

const grammarExampleSchema = new mongoose.Schema(
  {
    en: { type: String, required: true, trim: true, maxlength: 400 },
    bn: { type: String, default: "", trim: true, maxlength: 400 },
  },
  { _id: false }
);

const grammarTopicSchema = new mongoose.Schema(
  {
    title: { type: String, default: "", trim: true, maxlength: 160 },
    formula: { type: String, default: "", trim: true, maxlength: 240 },
    explanation: { type: String, default: "", trim: true, maxlength: 4000 },
    examples: { type: [grammarExampleSchema], default: [] },
  },
  { _id: false }
);

const quizQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["mcq", "true_false", "short_answer"],
      default: "mcq",
    },
    prompt: { type: String, required: true, trim: true, maxlength: 500 },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, required: true, trim: true, maxlength: 300 },
    explanationBn: { type: String, default: "", trim: true, maxlength: 600 },
  },
  { _id: false }
);

const courseLessonSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    dayNumber: { type: Number, required: true, min: 1, max: 365 },
    orderInDay: { type: Number, default: 1, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    summary: { type: String, default: "", trim: true, maxlength: 400 },
    textContent: { type: String, default: "", trim: true, maxlength: 25000 },
    grammarTopic: { type: grammarTopicSchema, default: () => ({}) },
    vocabularyItems: { type: [lessonVocabSchema], default: [] },
    quizQuestions: { type: [quizQuestionSchema], default: [] },
    attachments: { type: [lessonAttachmentSchema], default: [] },
    estimatedMinutes: { type: Number, default: 15, min: 1, max: 240 },
    isFreePreview: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false, index: true },
    createdByUid: { type: String, default: null },
  },
  { timestamps: true }
);

courseLessonSchema.index({ courseId: 1, dayNumber: 1, orderInDay: 1 });
courseLessonSchema.index({ courseId: 1, isPublished: 1, dayNumber: 1 });

export default mongoose.models.CourseLesson ||
  mongoose.model("CourseLesson", courseLessonSchema);
