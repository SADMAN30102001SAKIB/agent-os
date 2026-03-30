export async function getUserId(authHeader: string | undefined): Promise<string> {
  if (!authHeader) throw new Error("No Authorization header");

  const res = await fetch(`${process.env.AUTH_SERVICE_URL}/auth/verify`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) throw new Error("Unauthorized");

  const json = (await res.json()) as { data: { userId: string } };
  return json.data.userId;
}
