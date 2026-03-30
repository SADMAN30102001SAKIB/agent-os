import { db } from "../../lib/db";
import { users } from "./schema";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret";

// TODO: implement signup
export async function signup(email: string, password: string) {
  throw new Error("Not implemented");
}

// TODO: implement login
export async function login(email: string, password: string) {
  throw new Error("Not implemented");
}

// TODO: implement token verification
export async function verifyToken(token: string) {
  throw new Error("Not implemented");
}

// TODO: implement API key verification
export async function verifyApiKey(rawKey: string) {
  throw new Error("Not implemented");
}
