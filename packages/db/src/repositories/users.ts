import { eq } from "drizzle-orm";

import { InvariantViolationError, asId, newId, toDateTimeString } from "@oncontrol/domain-types";
import type { User, UserId } from "@oncontrol/domain-types";

import type { Db } from "../client";
import { users } from "../schema";

type UserRow = typeof users.$inferSelect;

/** Mapeia uma linha de `users` para a entidade de domínio {@link User} (sem passwordHash). */
function mapUserRow(row: UserRow): User {
  return {
    id: asId<"UserId">(row.id),
    name: row.name,
    email: row.email,
    createdAt: toDateTimeString(row.createdAt),
    updatedAt: toDateTimeString(row.updatedAt),
  };
}

/** Busca um usuário pelo e-mail (único). */
export async function findUserByEmail(db: Db, email: string): Promise<User | null> {
  const rows = await db.select().from(users).where(eq(users.email, email));
  const row = rows[0];
  return row ? mapUserRow(row) : null;
}

/** Busca um usuário pelo id. */
export async function findUserById(db: Db, id: UserId): Promise<User | null> {
  const rows = await db.select().from(users).where(eq(users.id, id));
  const row = rows[0];
  return row ? mapUserRow(row) : null;
}

/** Credenciais completas de um usuário (inclui o hash para verificação de senha). */
export interface UserCredentials {
  user: User;
  passwordHash: string;
}

/**
 * Busca o usuário + hash de senha pelo e-mail. Usado apenas no fluxo de login;
 * o hash não deve vazar para fora da camada de aplicação.
 */
export async function findUserCredentialsByEmail(
  db: Db,
  email: string,
): Promise<UserCredentials | null> {
  const rows = await db.select().from(users).where(eq(users.email, email));
  const row = rows[0];
  if (row === undefined) {
    return null;
  }
  return { user: mapUserRow(row), passwordHash: row.passwordHash };
}

/** Cria um usuário com hash de senha já calculado pela camada de aplicação. */
export async function createUser(
  db: Db,
  input: { name: string; email: string; passwordHash: string },
): Promise<User> {
  const id = newId<"UserId">();
  const rows = await db
    .insert(users)
    .values({ id, name: input.name, email: input.email, passwordHash: input.passwordHash })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de usuário não retornou linha");
  }
  return mapUserRow(row);
}
