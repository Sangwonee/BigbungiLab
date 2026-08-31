import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const FORMAT = "scrypt";
const VERSION = "1";
const COST = 16_384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;
const MAX_MEMORY = 64 * 1024 * 1024;

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      {
        N: COST,
        r: BLOCK_SIZE,
        p: PARALLELIZATION,
        maxmem: MAX_MEMORY,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(SALT_LENGTH);
  const derivedKey = await deriveKey(password, salt);

  return [
    FORMAT,
    VERSION,
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString("base64url"),
    derivedKey.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(password: string, storedHash: string) {
  try {
    const parts = storedHash.split("$");

    if (
      parts.length !== 7 ||
      parts[0] !== FORMAT ||
      parts[1] !== VERSION ||
      parts[2] !== String(COST) ||
      parts[3] !== String(BLOCK_SIZE) ||
      parts[4] !== String(PARALLELIZATION) ||
      !/^[A-Za-z0-9_-]+$/.test(parts[5]) ||
      !/^[A-Za-z0-9_-]+$/.test(parts[6])
    ) {
      return false;
    }

    const salt = Buffer.from(parts[5], "base64url");
    const expectedKey = Buffer.from(parts[6], "base64url");

    if (salt.length !== SALT_LENGTH || expectedKey.length !== KEY_LENGTH) {
      return false;
    }

    const actualKey = await deriveKey(password, salt);
    return timingSafeEqual(actualKey, expectedKey);
  } catch {
    return false;
  }
}
