import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * Hashing de senha com `crypto.scrypt` (nativo do Node, sem dependências extras).
 *
 * Formato armazenado: `base64(salt):base64(hash)` com salt aleatório de 16 bytes
 * e chave derivada de 64 bytes. A verificação usa comparação em tempo constante
 * (`timingSafeEqual`) para mitigar ataques de temporização.
 */

const scryptAsync = promisify(scrypt);

const SALT_LENGTH = 16;
const KEY_LENGTH = 64;

/** Gera um hash de senha no formato `base64(salt):base64(hash)`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt.toString("base64")}:${derived.toString("base64")}`;
}

/** Verifica uma senha contra um hash armazenado. Retorna `false` se malformado. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [saltB64, hashB64] = parts;
  if (!saltB64 || !hashB64) {
    return false;
  }
  const salt = Buffer.from(saltB64, "base64");
  const storedHash = Buffer.from(hashB64, "base64");
  // Rejeita hash com tamanho divergente do padrão, garantindo que `timingSafeEqual`
  // nunca receba buffers de comprimentos diferentes (que lançaria exceção).
  if (salt.length !== SALT_LENGTH || storedHash.length !== KEY_LENGTH) {
    return false;
  }
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return timingSafeEqual(derived, storedHash);
}
