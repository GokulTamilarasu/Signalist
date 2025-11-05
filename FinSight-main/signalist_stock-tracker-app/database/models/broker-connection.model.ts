import { Schema, model, models, type Document, type Model } from 'mongoose';

export interface BrokerConnectionDoc extends Document {
  userId: string;
  broker: 'zerodha' | 'upstox' | 'groww';
  accessToken: string;
  refreshToken?: string;
  publicToken?: string;
  credentials?: {
    username?: string;
    password?: string; // encrypted
    totpSecret?: string; // encrypted
  };
  isCredentialsStored: boolean;
  needsWebsiteLogin?: boolean;
  lastLoginAt: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const BrokerConnectionSchema = new Schema<BrokerConnectionDoc>({
  userId: { type: String, required: true, index: true },
  broker: { type: String, required: true, enum: ['zerodha', 'upstox', 'groww'] },
  accessToken: { type: String, required: true },
  refreshToken: { type: String },
  publicToken: { type: String },
  credentials: {
    username: { type: String },
    password: { type: String }, // will be encrypted
    totpSecret: { type: String }, // will be encrypted
  },
  isCredentialsStored: { type: Boolean, default: false },
  needsWebsiteLogin: { type: Boolean, default: false },
  lastLoginAt: { type: Date, default: Date.now },
  expiresAt: { type: Date },
}, { timestamps: true });

// Prevent duplicate connections per user per broker
BrokerConnectionSchema.index({ userId: 1, broker: 1 }, { unique: true });

export const BrokerConnection: Model<BrokerConnectionDoc> =
  (models?.BrokerConnection as Model<BrokerConnectionDoc>) || model<BrokerConnectionDoc>('BrokerConnection', BrokerConnectionSchema);
