import { Schema, model, models, type Document, type Model } from 'mongoose';

export interface ZerodhaConnectionDoc extends Document {
  userId: string;
  accessToken: string;
  publicToken?: string;
  broker: 'zerodha';
  createdAt: Date;
  updatedAt: Date;
}

const ZerodhaConnectionSchema = new Schema<ZerodhaConnectionDoc>({
  userId: { type: String, required: true, index: true, unique: true },
  accessToken: { type: String, required: true },
  publicToken: { type: String },
  broker: { type: String, default: 'zerodha' },
}, { timestamps: true });

export const ZerodhaConnection: Model<ZerodhaConnectionDoc> =
  (models?.ZerodhaConnection as Model<ZerodhaConnectionDoc>) || model<ZerodhaConnectionDoc>('ZerodhaConnection', ZerodhaConnectionSchema);


