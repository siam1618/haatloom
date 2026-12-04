export async function onRequestPost({ request, env }) {
  const { password } = await request.json().catch(() => ({}));
  if (!env.ADMIN_PASSWORD || !env.ADMIN_TOKEN || password !== env.ADMIN_PASSWORD) {
    return Response.json({ error: "Invalid credentials" }, { status: 401 });
  }
  return Response.json({ token: env.ADMIN_TOKEN });
}
