const CFG = {
    SUPABASE_URL: "https://aolxiwzuzbyjobwxwour.supabase.co",
    SUPABASE_KEY: "sb_publishable_6JGZZZcyRC7CD6cOW8ilsg_LNTO5Oeg",
    SHEET_VIEW_URL:
        "https://script.google.com/macros/s/AKfycby0A4SvSiRO7Il5mEoV3njX27fJwCgGVzH6o55tZf7xNBZglZyFGaeE2LaoSgv3d9UYlw/exec",
};
const sb = supabase.createClient(
        CFG.SUPABASE_URL || "https://aolxiwzuzbyjobwxwour.supabase.co",
        CFG.SUPABASE_KEY || "sb_publishable_6JGZZZcyRC7CD6cOW8ilsg_LNTO5Oeg",
    ),
    $ = (i) => document.getElementById(i);
const toast = (t) => {
    const e = $("toast");
    e.textContent = t;
    e.style.display = "block";
    setTimeout(() => (e.style.display = "none"), 2500);
};
async function gate() {
    const {
        data: { session },
    } = await sb.auth.getSession();
    $("login").hidden = !!session;
    $("app").hidden = !session;
    if (session) {
        $("sheet").href = CFG.SHEET_VIEW_URL || "#";
        list();
    }
}
$("lf").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithPassword({
        email: $("em").value,
        password: $("pw").value,
    });
    error ? toast("Wrong email or password") : gate();
};
$("out").onclick = async () => {
    await sb.auth.signOut();
    gate();
};
async function list() {
    const { data, error } = await sb
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });
    if (error) return toast(error.message);
    $("list").innerHTML =
        data
            .map(
                (p) =>
                    `<div class="item ${p.active ? "" : "off"}">${p.image_url ? `<img src="${p.image_url}">` : '<div class="ph"></div>'}<div style="flex:1"><b>${p.name}</b><br>৳${p.price} · ${p.stock} left${p.active ? "" : " · hidden"}</div><button data-e='${JSON.stringify(p).replace(/'/g, "&#39;")}'>Edit</button><button class="y" data-t="${p.id}" data-a="${p.active}">${p.active ? "Hide" : "Show"}</button><button class="r" data-d="${p.id}">Delete</button></div>`,
            )
            .join("") || "<p>No products yet. Add your first one above.</p>";
}
$("list").onclick = async (e) => {
    const b = e.target;
    if (b.dataset.e) {
        const p = JSON.parse(b.dataset.e);
        $("ft").textContent = "Edit product";
        [
            "id",
            "name",
            "brand",
            "category",
            "size",
            "price",
            "mrp",
            "stock",
        ].forEach((k) => ($(k).value = p[k] ?? ""));
        $("desc").value = p.description || "";
        scrollTo(0, 0);
    }
    if (b.dataset.t) {
        await sb
            .from("products")
            .update({ active: b.dataset.a != "true" })
            .eq("id", b.dataset.t);
        list();
    }
    if (b.dataset.d && confirm("Delete this product for good?")) {
        await sb.from("products").delete().eq("id", b.dataset.d);
        list();
        toast("Deleted");
    }
};
$("clr").onclick = () => {
    $("pf").reset();
    $("id").value = "";
    $("ft").textContent = "Add a product";
};
$("pf").onsubmit = async (e) => {
    e.preventDefault();
    const f = $("file").files[0];
    let url;
    if (f) {
        const path = Date.now() + "-" + f.name.replace(/[^\w.]/g, "_");
        const { error } = await sb.storage.from("products").upload(path, f);
        if (error) return toast(error.message);
        url = sb.storage.from("products").getPublicUrl(path).data.publicUrl;
    }
    const row = {
        name: $("name").value,
        brand: $("brand").value,
        category: $("category").value,
        size: $("size").value,
        price: +$("price").value,
        mrp: +$("mrp").value || null,
        stock: +$("stock").value,
        description: $("desc").value,
    };
    if (url) row.image_url = url;
    const r = $("id").value
        ? await sb.from("products").update(row).eq("id", $("id").value)
        : await sb.from("products").insert(row);
    r.error
        ? toast(r.error.message)
        : (toast("Saved"), $("clr").click(), list());
};
gate();
