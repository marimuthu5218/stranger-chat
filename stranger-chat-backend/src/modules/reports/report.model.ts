import mongoose, { Document, Schema } from 'mongoose';

export type ReportReason =
  | 'nudity'
  | 'hate_speech'
  | 'harassment'
  | 'underage'
  | 'gender_solicitation'
  | 'fake_camera'
  | 'spam'
  | 'other';

export type ReportStatus = 'open' | 'under_review' | 'resolved_actioned' | 'dismissed';

export interface IEvidenceMessage {
  senderId: string;
  content: string;
  createdAt: Date;
}

export interface IReport extends Document {
  reporterId: string;
  reportedUserId: string;
  conversationId: mongoose.Types.ObjectId;
  reason: ReportReason;
  details: string;
  evidenceSnapshot: IEvidenceMessage[];
  status: ReportStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  resolutionNote: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const evidenceMessageSchema = new Schema<IEvidenceMessage>(
  {
    senderId: { type: String, required: true },
    content: { type: String, required: true, maxlength: 2000 },
    createdAt: { type: Date, required: true },
  },
  { _id: false }
);

const reportSchema = new Schema<IReport>(
  {
    reporterId: { type: String, required: true, index: true },
    reportedUserId: { type: String, required: true, index: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    reason: {
      type: String,
      enum: ['nudity', 'hate_speech', 'harassment', 'underage', 'gender_solicitation', 'fake_camera', 'spam', 'other'],
      required: true,
    },
    details: { type: String, default: '', trim: true, maxlength: 500 },
    evidenceSnapshot: { type: [evidenceMessageSchema], default: [] },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved_actioned', 'dismissed'],
      default: 'open',
      index: true,
    },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    resolutionNote: { type: String, default: null, maxlength: 500 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

reportSchema.index({ reporterId: 1, conversationId: 1 }, { unique: true });
reportSchema.index({ reportedUserId: 1, createdAt: -1 });
reportSchema.index({ status: 1, createdAt: 1 });
reportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ReportModel = mongoose.model<IReport>('Report', reportSchema);