import { db } from "../../lib/db";
import { users } from "./schema";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

const JWT_SECRET = process.env.JWT_SECRET?.trim();
const EFFECTIVE_JWT_SECRET = JWT_SECRET || "dev-secret";

if (!JWT_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET must be set in production");
}

type AuthTokenPayload = {
  userId: string;
  email: string;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, EFFECTIVE_JWT_SECRET, { expiresIn: "7d" });
}

export async function signup(email: string, password: string) {
  const normalizedEmail = normalizeEmail(email);
  const safePassword = password.trim();

  if (!normalizedEmail || !safePassword) {
    throw new Error("email and password are required");
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    throw new Error("Email already exists");
  }

  const passwordHash = await bcrypt.hash(safePassword, 10);

  const inserted = await db
    .insert(users)
    .values({ email: normalizedEmail, password: passwordHash })
    .returning({ id: users.id, email: users.email });

  const user = inserted[0];
  if (!user) {
    throw new Error("Failed to create user");
  }

  const token = signAuthToken({ userId: user.id, email: user.email });

  return { token };
}

export async function login(email: string, password: string) {
  const normalizedEmail = normalizeEmail(email);
  const safePassword = password.trim();

  if (!normalizedEmail || !safePassword) {
    throw new Error("email and password are required");
  }

  const rows = await db
    .select({ id: users.id, email: users.email, password: users.password })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const user = rows[0];
  if (!user) {
    throw new Error("Invalid credentials");
  }

  const isValidPassword = await bcrypt.compare(safePassword, user.password);
  if (!isValidPassword) {
    throw new Error("Invalid credentials");
  }

  const token = signAuthToken({ userId: user.id, email: user.email });

  return { token };
}

export async function verifyToken(token: string) {
  const payload = jwt.verify(token, EFFECTIVE_JWT_SECRET) as AuthTokenPayload;

  if (!payload?.userId || !payload?.email) {
    throw new Error("Invalid token payload");
  }

  return { userId: payload.userId, email: payload.email };
}

export async function verifyApiKey(rawKey: string) {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    throw new Error("API key is required");
  }

  const keyHash = hashApiKey(apiKey);

  const result = await db.execute(sql`
    SELECT user_id
    FROM api_keys
    WHERE key_hash = ${keyHash}
    LIMIT 1
  `);

  const row = result.rows[0] as { user_id?: string } | undefined;
  if (!row?.user_id) {
    throw new Error("Invalid API key");
  }

  return { userId: row.user_id };
}
