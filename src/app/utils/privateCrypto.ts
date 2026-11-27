import crypto from 'crypto';

/**
 * Client-side encryption for private documents (invoices, labels, DB backups) stored in S3.
 * Even if the bucket/CDN is misconfigured as public, the stored bytes are unreadable ciphertext.
 *
 * Layout: MAGIC(4) | IV(12) | AUTH_TAG(16) | CIPHERTEXT   (AES-256-GCM)
 * Objects without the magic prefix are treated as legacy plaintext and returned unchanged.
 */
const MAGIC = Buffer.from('IGE1');
const IV_LEN = 12;
const TAG_LEN = 16;

export const parseEncryptionKey = (raw: string | undefined): Buffer | null => {
  if (!raw) return null;
  const value = raw.trim();
  const key = /^[0-9a-fA-F]{64}$/.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new Error('PRIVATE_DOC_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)');
  }
  return key;
};

const getKey = (): Buffer | null => parseEncryptionKey(process.env.PRIVATE_DOC_ENCRYPTION_KEY);

export const isEncrypted = (data: Buffer): boolean =>
  data.length >= MAGIC.length + IV_LEN + TAG_LEN && data.subarray(0, MAGIC.length).equals(MAGIC);

export const encryptPrivateBuffer = (plain: Buffer): Buffer => {
  const key = getKey();
  if (!key) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('PRIVATE_DOC_ENCRYPTION_KEY is not set; refusing to store private documents unencrypted');
    }
    return plain;
  }
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), enc]);
};

export const decryptPrivateBuffer = (data: Buffer): Buffer => {
  if (!isEncrypted(data)) return data;
  const key = getKey();
  if (!key) throw new Error('Object is encrypted but PRIVATE_DOC_ENCRYPTION_KEY is not set');
  const iv = data.subarray(MAGIC.length, MAGIC.length + IV_LEN);
  const tag = data.subarray(MAGIC.length + IV_LEN, MAGIC.length + IV_LEN + TAG_LEN);
  const enc = data.subarray(MAGIC.length + IV_LEN + TAG_LEN);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]);
};
