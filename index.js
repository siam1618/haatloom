/* ====== EDIT THESE 5 LINES ====== */
const CFG = {
    SUPABASE_URL: "https://aolxiwzuzbyjobwxwour.supabase.co",
    SUPABASE_KEY: "sb_publishable_6JGZZZcyRC7CD6cOW8ilsg_LNTO5Oeg",
    SHEET_URL:
        "https://script.google.com/macros/s/AKfycby0A4SvSiRO7Il5mEoV3njX27fJwCgGVzH6o55tZf7xNBZglZyFGaeE2LaoSgv3d9UYlw/exec",
    WHATSAPP: "8801886041182",
    MIN_QTY: 5,
};
/* ================================ */
const DISTRICTS = [
    "Gopalganj",
    "Narail",
    "Jhalokathi",
    "Bagerhat",
    "Pirojpur",
    "Barguna",
    "Madaripur",
    "Shariatpur",
    "Jashore",
    "Magura",
    "Faridpur",
    "Rajbari",
    "Other",
];
const demo = [
    {
        id: "d1",
        name: "Zara Oxford Shirt",
        brand: "Zara",
        category: "Shirts",
        size: "M, L",
        price: 420,
        mrp: 3500,
        stock: 12,
        description: "Original Zara, slim fit, light wear.",
    },
    {
        id: "d2",
        name: "Zara Linen Shirt",
        brand: "Zara",
        category: "Shirts",
        size: "L, XL",
        price: 450,
        mrp: 3900,
        stock: 8,
        description: "Breathable linen, perfect for summer.",
    },
    {
        id: "d3",
        name: "Check Flannel",
        brand: "Zara",
        category: "Shirts",
        size: "M",
        price: 380,
        mrp: 3200,
        stock: 10,
        description: "Soft flannel, like new.",
    },
    {
        id: "d4",
        name: "Polo Tee",
        brand: "Zara",
        category: "T-shirts",
        size: "S, M, L",
        price: 350,
        mrp: 2500,
        stock: 20,
        description: "Clean collar, strong colour.",
    },
];

let P = [],
    cart = JSON.parse(localStorage.getItem("hl_cart") || "{}"),
    cat = "All";
const $ = (id) => document.getElementById(id),
    tk = (n) => "৳" + Number(n).toLocaleString("en-IN");
const sb = CFG.SUPABASE_URL
    ? supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY)
    : null;
async function load() {
    if (sb) {
        const { data } = await sb
            .from("products")
            .select("*")
            .eq("active", true)
            .order("created_at", { ascending: false });
        P = data || [];
    } else P = demo;
    render();
}
function img(p, i) {
    return p.image_url
        ? `<img src="${p.image_url}" alt="${p.name}" loading="lazy">`
        : p.brand || p.name;
}
function render() {
    const cats = ["All", ...new Set(P.map((p) => p.category).filter(Boolean))];
    $("filters").innerHTML = cats
        .map(
            (c) =>
                `<button class="chip ${c == cat ? "on" : ""}" data-c="${c}">${c}</button>`,
        )
        .join("");
    const L = P.filter((p) => cat == "All" || p.category == cat);
    $("grid").innerHTML = L.length
    ? L.map(
          (p) =>
              `<article class="p" data-id="${p.id}" tabindex="0"><div class="im">${img(p)}</div><div class="in"><h3>${p.name}</h3><div class="meta">${p.brand || ""} · Size ${p.size || "-"}</div><div class="price">${tk(p.price)}${p.mrp ? `<s>${tk(p.mrp)}</s>` : ""}${p.stock <= 5 ? '<span class="badge">Only ' + p.stock + " left</span>" : ""}</div></div></article>`,
      ).join("")
    : '<p class="empty">New pieces are being photographed. Check back soon.</p>';
    const brands = [...new Set(P.map((p) => p.brand).filter(Boolean))];
    const m = (brands.length ? brands : ["Original"])
        .map((b) => b + " · 100% genuine · ")
        .join("")
        .repeat(6);
    $("mq").innerHTML = m + m;
    $("contact").innerHTML =
        `Order help: <a href="https://wa.me/${CFG.WHATSAPP}">WhatsApp us</a>`;
}
document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-c]");
    if (c) {
        cat = c.dataset.c;
        render();
    }
    const a = e.target.closest(".p");
    if (a) openP(a.dataset.id);
    const ad = e.target.closest("[data-add]");
    if (ad) {
        add(ad.dataset.add, 1);
        $("modal").classList.remove("on");
        openCart();
    }
    const q = e.target.closest("[data-q]");
    if (q) {
        add(q.dataset.id, +q.dataset.q);
        drawLines();
    }
    if (e.target == $("modal")) $("modal").classList.remove("on");
});
function openP(id) {
    const p = P.find((x) => x.id == id);
    $("mbox").innerHTML =
        `<div class="im" style="display:grid;place-items:center">${img(p)}</div><div class="in"><h2 style="font-size:36px">${p.name}</h2><p class="msg">${p.brand || ""} · Size ${p.size || "-"}</p><p style="margin:14px 0">${p.description || ""}</p><div class="price">${tk(p.price)} <span class="msg">per piece</span></div><button class="big" data-add="${p.id}">Add to basket</button></div>`;
    $("modal").classList.add("on");
}
function add(id, n) {
    cart[id] = Math.max(0, (cart[id] || 0) + n);
    if (!cart[id]) delete cart[id];
    localStorage.setItem("hl_cart", JSON.stringify(cart));
    upd();
}
const qty = () => Object.values(cart).reduce((a, b) => a + b, 0),
    total = () =>
        Object.entries(cart).reduce(
            (s, [id, n]) => s + n * (P.find((p) => p.id == id)?.price || 0),
            0,
        );
function upd() {
    $("cnt").textContent = qty();
}
function drawLines() {
    upd();
    const q = qty(),
        pct = Math.min(100, (q / CFG.MIN_QTY) * 100);
    $("bar").style.width = pct + "%";
    $("bar").style.background =
        q >= CFG.MIN_QTY ? "var(--accent)" : "var(--alert)";
    $("barMsg").textContent =
        q >= CFG.MIN_QTY
            ? "Wholesale unlocked. Ready to order."
            : `Add ${CFG.MIN_QTY - q} more piece${CFG.MIN_QTY - q > 1 ? "s" : ""} to order.`;
    $("lines").innerHTML =
        Object.entries(cart)
            .map(([id, n]) => {
                const p = P.find((x) => x.id == id);
                return p
                    ? `<div class="line"><div class="t">${p.image_url ? `<img src="${p.image_url}" alt="">` : ""}</div><div style="flex:1"><b>${p.name}</b><div class="msg">${tk(p.price)} each</div></div><div class="qty"><button data-id="${id}" data-q="-1" aria-label="Remove one">−</button> ${n} <button data-id="${id}" data-q="1" aria-label="Add one">+</button></div></div>`
                    : "";
            })
            .join("") || '<p class="empty">Your basket is empty.</p>';
    $("co").innerHTML = q
        ? `<h3 style="font-size:22px;margin-top:8px">Total ${tk(total())}</h3><form id="f"><input name="name" placeholder="Your name" required><input name="shop" placeholder="Shop name (optional)"><input name="phone" type="tel" placeholder="Phone (01XXXXXXXXX)" pattern="01[0-9]{9}" required><select name="district" required><option value="">Select district</option>${DISTRICTS.map((d) => `<option>${d}</option>`).join("")}</select><textarea name="address" rows="2" placeholder="Full address" required></textarea><button class="big" id="sub" ${q < CFG.MIN_QTY ? "disabled style='opacity:.4'" : ""}>Place order</button></form>`
        : "";
}
function openCart() {
    $("drawer").classList.add("on");
    $("ov").classList.add("on");
    drawLines();
}
function closeCart() {
    $("drawer").classList.remove("on");
    $("ov").classList.remove("on");
}
$("openCart").onclick = openCart;
$("closeCart").onclick = closeCart;
$("ov").onclick = closeCart;
document.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)),
        b = $("sub");
    b.textContent = "Sending…";
    b.disabled = true;
    const items = Object.entries(cart)
        .map(([id, n]) => {
            const p = P.find((x) => x.id == id);
            return `${p.name} x${n}`;
        })
        .join("; ");
    const order = {
        ...f,
        items,
        qty: qty(),
        total: total(),
        time: new Date().toLocaleString("en-GB"),
    };
    try {
        if (CFG.SHEET_URL)
            await fetch(CFG.SHEET_URL, {
                method: "POST",
                mode: "no-cors",
                headers: { "Content-Type": "text/plain" },
                body: JSON.stringify(order),
            });
        const wa = `https://wa.me/${CFG.WHATSAPP}?text=${encodeURIComponent(`New order from ${f.name} (${f.district})\n${items}\nTotal ${tk(order.total)}`)}`;
        cart = {};
        localStorage.removeItem("hl_cart");
        upd();
        $("lines").innerHTML = "";
        $("barMsg").textContent = "";
        $("bar").style.width = "0";
        $("co").innerHTML =
            `<div class="ok"><div class="tick">✅</div><h3 style="font-size:28px">Order received</h3><p class="msg">We’ll call ${f.phone} within a few hours to confirm.</p><a class="big wa" style="display:block;text-decoration:none;text-align:center" href="${wa}">Confirm faster on WhatsApp</a></div>`;
    } catch (err) {
        b.textContent = "Failed. Try again";
        b.disabled = false;
    }
});
load();
upd();
