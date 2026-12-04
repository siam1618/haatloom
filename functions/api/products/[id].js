function requireAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  return Boolean(env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`);
}

export async function onRequestPatch({ request, params, env }) {
  if (!requireAdmin(request, env)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = Number(params.id);
  const body = await request.json();
  const sets = [];
  const vals = [];

  const mapField = (col, val) => {
    sets.push(`${col} = ?`);
    vals.push(val);
  };

  if ("name" in body) mapField("name", String(body.name || "").trim());
  if ("brand" in body) mapField("brand", String(body.brand || "").trim());
  if ("category" in body) mapField("category", String(body.category || "").trim());
  if ("material" in body) mapField("material", String(body.material || "").trim());
  if ("tags" in body) mapField("tags", JSON.stringify(Array.isArray(body.tags) ? body.tags : []));
  if ("trending" in body) mapField("trending", body.trending ? 1 : 0);
  if ("active" in body) mapField("active", body.active ? 1 : 0);
  if ("size" in body) mapField("size", String(body.size || "").trim());
  if ("stock" in body) mapField("stock", Number(body.stock) || 0);
  if ("size_stocks" in body) {
    mapField(
      "size_stocks",
      JSON.stringify(body.size_stocks && typeof body.size_stocks === "object" ? body.size_stocks : {})
    );
  }
  if ("price" in body) mapField("price", Number(body.price) || 0);
  if ("mrp" in body) mapField("mrp", body.mrp != null && body.mrp !== "" ? Number(body.mrp) : null);
  if ("description" in body) mapField("description", String(body.description || "").trim());
  if ("image_url" in body) mapField("image_url", String(body.image_url || "").trim());

  if (!sets.length) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  vals.push(id);
  await env.DB.prepare(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`).bind(...vals).run();
  return Response.json({ ok: true });
}

export async function onRequestDelete({ request, params, env }) {
  if (!requireAdmin(request, env)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = Number(params.id);
  await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
  return Response.json({ ok: true });
}
