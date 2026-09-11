import mongoose, { Schema, models, model } from "mongoose";
import { applyIdTransform } from "@/lib/schema";
import type { ThemeMode } from "@/types";

export interface IWebAuthnCredential {
  credentialId: string;
  publicKey: string;
  counter: number;
  deviceType: string;
  transports: string[];
}

export interface IUser {
  email: string;
  passwordHash: string;
  name: string;
  theme: ThemeMode;
  biometricEnabled: boolean;
  webauthnCredentials: IWebAuthnCredential[];
  webauthnChallenge?: string;
  webauthnChallengeExpires?: Date;
  webauthnLoginToken?: string;
  webauthnLoginExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
}

const WebAuthnCredentialSchema = new Schema<IWebAuthnCredential>(
  {
    credentialId: { type: String, required: true },
    publicKey: { type: String, required: true },
    counter: { type: Number, required: true, default: 0 },
    deviceType: { type: String, default: "unknown" },
    transports: { type: [String], default: [] },
  },
  { _id: false },
);

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    theme: { type: String, default: "system" },
    biometricEnabled: { type: Boolean, default: false },
    webauthnCredentials: { type: [WebAuthnCredentialSchema], default: [] },
    webauthnChallenge: { type: String },
    webauthnChallengeExpires: { type: Date },
    webauthnLoginToken: { type: String },
    webauthnLoginExpires: { type: Date },
    passwordResetToken: { type: String },
    passwordResetExpires: { type: Date },
  },
  { timestamps: true },
);

applyIdTransform(UserSchema);

export const User =
  (models.User as mongoose.Model<IUser>) || model<IUser>("User", UserSchema);
