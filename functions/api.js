// functions/api.js — all D1 queries in one file
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";

  if (action === "admin-login" && request.method === "POST") {
    const { password } = await request.json().catch(() => ({}));
    if (!env.ADMIN_PASSWORD || !env.ADMIN_TOKEN || password !== env.ADMIN_PASSWORD) {
      return Response.json({ error: "Invalid credentials" }, { status: 401 });
    }
    return Response.json({ token: env.ADMIN_TOKEN });
  }

  if (action === "products" && request.method === "GET") {
    const all = url.searchParams.get("all") === "1";
    if (all) {
      const auth = request.headers.get("Authorization") || "";
      if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      const { results } = await env.DB
        .prepare("SELECT * FROM products ORDER BY datetime(created_at) DESC, id DESC")
        .all();
      return Response.json(results || []);
    }
    const { results } = await env.DB
      .prepare("SELECT * FROM products WHERE active = 1 ORDER BY datetime(created_at) DESC, id DESC")
      .all();
    return Response.json(results || []);
  }

  if (action === "products" && request.method === "POST") {
    const auth = request.headers.get("Authorization") || "";
    if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await request.json();
    const info = await env.DB
      .prepare(
        `INSERT INTO products (name, brand, category, material, tags, trending, active, size, stock, size_stocks, price, mrp, description, image_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        String(body.name || "").trim(),
        String(body.brand || "").trim(),
        String(body.category || "").trim(),
        String(body.material || "").trim(),
        JSON.stringify(body.tags || []),
        body.trending ? 1 : 0,
        body.active === false ? 0 : 1,
        String(body.size || "").trim(),
        Number(body.stock) || 0,
        JSON.stringify(body.size_stocks || {}),
        Number(body.price) || 0,
        body.mrp != null && body.mrp !== "" ? Number(body.mrp) : null,
        String(body.description || "").trim(),
        String(body.image_url || "").trim()
      )
      .run();
    return Response.json({ id: info.meta?.last_row_id, ok: true }, { status: 201 });
  }

  return Response.json({ error: "Not found" }, { status: 404 });
}
