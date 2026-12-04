function parseRow(row) {
  let size_stocks = {};
  let tags = [];
  try {
    size_stocks = row.size_stocks ? JSON.parse(row.size_stocks) : {};
  } catch (_) {
    size_stocks = {};
  }
  try {
    tags = row.tags ? JSON.parse(row.tags) : [];
  } catch (_) {
    tags = [];
  }
  return {
    ...row,
    trending: Boolean(row.trending),
    active: Boolean(row.active),
    size_stocks,
    tags,
  };
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const all = url.searchParams.get("all") === "1";

  if (all) {
    const auth = request.headers.get("Authorization") || "";
    if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { results } = await env.DB
      .prepare("SELECT * FROM products ORDER BY datetime(created_at) DESC, id DESC")
      .all();
    return Response.json((results || []).map(parseRow));
  }

  const { results } = await env.DB
    .prepare("SELECT * FROM products WHERE active = 1 ORDER BY datetime(created_at) DESC, id DESC")
    .all();
  return Response.json((results || []).map(parseRow));
}

export async function onRequestPost({ request, env }) {
  const auth = request.headers.get("Authorization") || "";
  if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const tagsJson = JSON.stringify(Array.isArray(body.tags) ? body.tags : []);
  const stocksJson = JSON.stringify(
    body.size_stocks && typeof body.size_stocks === "object" ? body.size_stocks : {}
  );

  const info = await env.DB
    .prepare(
      `INSERT INTO products
       (name, brand, category, material, tags, trending, active, size, stock, size_stocks, price, mrp, description, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      String(body.name || "").trim(),
      String(body.brand || "").trim(),
      String(body.category || "").trim(),
      String(body.material || "").trim(),
      tagsJson,
      body.trending ? 1 : 0,
      body.active === false ? 0 : 1,
      String(body.size || "").trim(),
      Number(body.stock) || 0,
      stocksJson,
      Number(body.price) || 0,
      body.mrp != null && body.mrp !== "" ? Number(body.mrp) : null,
      String(body.description || "").trim(),
      String(body.image_url || "").trim()
    )
    .run();

  return Response.json({ id: info.meta?.last_row_id, ok: true }, { status: 201 });
}
