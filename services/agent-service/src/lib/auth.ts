const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? "http://localhost:8081";

export async function getUserId(authHeader: string | undefined): Promise<string> {
  if (!authHeader) throw new Error("No Authorization header");

  const res = await fetch(`${AUTH_SERVICE_URL}/auth/verify`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) throw new Error("Unauthorized");

  const json = (await res.json()) as { data?: { userId?: string } };
  if (!json.data?.userId) {
    throw new Error("Unauthorized");
  }

  return json.data.userId;
}
