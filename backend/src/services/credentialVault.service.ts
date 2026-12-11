import crypto from "node:crypto";
import { prisma } from "../database/prisma.js";
import { config } from "../config/env.js";

function getVaultKey(): Buffer {
  const master = process.env.CREDENTIAL_VAULT_SECRET || config.jwtAccessSecret;
  return crypto.scryptSync(master, "collabefy-credential-vault-v1", 32);
}

export function encryptCredential(plaintext: string): {
  ciphertext: string;
  iv: string;
  authTag: string;
} {
  const iv = crypto.randomBytes(12);
  const key = getVaultKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptCredential(payload: {
  ciphertext: string;
  iv: string;
  authTag: string;
}): string {
  const key = getVaultKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(payload.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export async function createVaultSecret(plaintext: string, tx: any = prisma): Promise<string> {
  const enc = encryptCredential(plaintext);
  const created = await tx.credentialVaultSecret.create({
    data: {
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      keyVersion: 1,
    },
  });
  return created.id;
}

export async function rotateVaultSecret(
  secretId: string | null | undefined,
  newPlaintext: string
): Promise<string> {
  const enc = encryptCredential(newPlaintext);
  if (secretId) {
    await prisma.credentialVaultSecret.update({
      where: { id: secretId },
      data: {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: { increment: 1 },
      },
    });
    return secretId;
  }
  const created = await prisma.credentialVaultSecret.create({
    data: {
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      keyVersion: 1,
    },
  });
  return created.id;
}

export async function recordCredentialAccess(params: {
  campaignAccountId: string;
  moderatorId: string;
  accessType: "CREATE" | "REVEAL" | "ROTATE" | "DELETE";
  ipAddress?: string | null;
}): Promise<void> {
  await prisma.credentialAccessLog.create({
    data: {
      campaignAccountId: params.campaignAccountId,
      moderatorId: params.moderatorId,
      accessType: params.accessType,
      ipAddress: params.ipAddress || null,
    },
  });
}
