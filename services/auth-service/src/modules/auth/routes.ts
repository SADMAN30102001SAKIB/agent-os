import { Hono } from "hono";
import * as authService from "./service";

const authRoutes = new Hono();

// POST /auth/signup
authRoutes.post("/signup", async (c) => {
  try {
    const { email, password } = await c.req.json();
    if (!email || !password) return c.json({ error: "email and password are required" }, 400);
    const data = await authService.signup(email, password);
    return c.json({ data }, 201);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// POST /auth/login
authRoutes.post("/login", async (c) => {
  try {
    const { email, password } = await c.req.json();
    if (!email || !password) return c.json({ error: "email and password are required" }, 400);
    const data = await authService.login(email, password);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 401);
  }
});

// GET /auth/verify  — verifies JWT, returns { userId, email }
authRoutes.get("/verify", async (c) => {
  try {
    const authHeader = c.req.header("Authorization");
    const token = authHeader?.replace("Bearer ", "");
    if (!token) return c.json({ error: "No token provided" }, 401);
    const data = await authService.verifyToken(token);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error: `Invalid or expired token: ${error}` }, 401);
  }
});

// GET /auth/verify-apikey  — verifies raw API key, returns { userId }
authRoutes.get("/verify-apikey", async (c) => {
  try {
    const rawKey = c.req.header("x-api-key");
    if (!rawKey) return c.json({ error: "No API key provided" }, 401);
    const data = await authService.verifyApiKey(rawKey);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error: `Invalid API key: ${error}` }, 401);
  }
});

export default authRoutes;
