import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import crypto from "crypto";
import { User } from "@/models/user";

function getRp() {
  const origin = process.env.AUTH_URL ?? "http://localhost:3000";
  const url = new URL(origin);
  return {
    rpName: "Sổ thu chi cá nhân",
    rpID: url.hostname,
    origin,
  };
}

function toUint8(base64: string) {
  return new Uint8Array(Buffer.from(base64, "base64"));
}

function fromUint8(value: Uint8Array) {
  return Buffer.from(value).toString("base64");
}

export async function getRegistrationOptions(userId: string) {
  const user = await User.findById(userId);
  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }
  const { rpName, rpID } = getRp();
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: user.email,
    userDisplayName: user.name,
    userID: new Uint8Array(Buffer.from(String(user._id))),
    attestationType: "none",
    excludeCredentials: user.webauthnCredentials.map((item) => ({
      id: item.credentialId,
      transports: item.transports as ("internal" | "usb" | "nfc" | "ble")[],
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
      authenticatorAttachment: "platform",
    },
  });
  user.webauthnChallenge = options.challenge;
  user.webauthnChallengeExpires = new Date(Date.now() + 5 * 60 * 1000);
  await user.save();
  return options;
}

export async function verifyRegistration(userId: string, response: RegistrationResponseJSON) {
  const user = await User.findById(userId);
  if (!user?.webauthnChallenge) {
    throw new Error("NO_CHALLENGE");
  }
  const { rpID, origin } = getRp();
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: user.webauthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  });
  if (!verification.verified || !verification.registrationInfo) {
    throw new Error("VERIFY_FAILED");
  }
  const { credential, credentialDeviceType } = verification.registrationInfo;
  user.webauthnCredentials.push({
    credentialId: credential.id,
    publicKey: fromUint8(credential.publicKey),
    counter: credential.counter,
    deviceType: credentialDeviceType,
    transports: credential.transports ?? [],
  });
  user.biometricEnabled = true;
  user.webauthnChallenge = undefined;
  user.webauthnChallengeExpires = undefined;
  await user.save();
  return true;
}

export async function getAuthenticationOptions(email: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || user.webauthnCredentials.length === 0) {
    throw new Error("NO_CREDENTIAL");
  }
  const { rpID } = getRp();
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: user.webauthnCredentials.map((item) => ({
      id: item.credentialId,
      transports: item.transports as ("internal" | "usb" | "nfc" | "ble")[],
    })),
  });
  user.webauthnChallenge = options.challenge;
  user.webauthnChallengeExpires = new Date(Date.now() + 5 * 60 * 1000);
  await user.save();
  return options;
}

export async function verifyAuthentication(email: string, response: AuthenticationResponseJSON) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user?.webauthnChallenge) {
    throw new Error("NO_CHALLENGE");
  }
  const cred = user.webauthnCredentials.find((item) => item.credentialId === response.id);
  if (!cred) {
    throw new Error("UNKNOWN_CREDENTIAL");
  }
  const { rpID, origin } = getRp();
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: user.webauthnChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: cred.credentialId,
      publicKey: toUint8(cred.publicKey),
      counter: cred.counter,
      transports: cred.transports as ("internal" | "usb" | "nfc" | "ble")[],
    },
  });
  if (!verification.verified) {
    throw new Error("VERIFY_FAILED");
  }
  cred.counter = verification.authenticationInfo.newCounter;
  const token = crypto.randomBytes(32).toString("hex");
  user.webauthnLoginToken = token;
  user.webauthnLoginExpires = new Date(Date.now() + 2 * 60 * 1000);
  user.webauthnChallenge = undefined;
  user.webauthnChallengeExpires = undefined;
  await user.save();
  return { email: user.email, webauthnToken: token };
}
