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
let P = [],
    cart = JSON.parse(localStorage.getItem("hl_cart") || "{}"),
    cat = "All",
    activeProductId = null,
    pdpQty = 1,
    closingFromPopstate = false;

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

    syncCartWithCatalog();
    render();
}

function syncCartWithCatalog() {
    const byId = new Map(P.map((p) => [String(p.id), p]));
    let changed = false;

    for (const id of Object.keys(cart)) {
        const p = byId.get(String(id));
        const maxStock = p && p.stock > 0 ? Number(p.stock) : 0;

        if (!p || maxStock <= 0) {
            delete cart[id];
            changed = true;
        } else if (cart[id] > maxStock) {
            cart[id] = maxStock;
            changed = true;
        }
    }

    if (changed) {
        localStorage.setItem("hl_cart", JSON.stringify(cart));
    }
    upd();
    if ($("drawer").classList.contains("on")) {
        drawLines();
    }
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

function closeModal(fromPopstate = false) {
    const modal = $("modal");
    if (!modal.classList.contains("on")) return;

    modal.classList.remove("on");
    document.body.style.overflow = "";
    activeProductId = null;
    pdpQty = 1;

    if (!fromPopstate && window.history.state && window.history.state.pdpOpen) {
        closingFromPopstate = true;
        window.history.back();
    }
}

window.addEventListener("popstate", () => {
    if (closingFromPopstate) {
        closingFromPopstate = false;
        return;
    }
    if ($("modal").classList.contains("on")) {
        closeModal(true);
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("modal").classList.contains("on")) {
        closeModal(false);
    }
});

$("pdpExit").addEventListener("click", () => closeModal(false));

document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-c]");
    if (c) {
        cat = c.dataset.c;
        render();
    }
    const a = e.target.closest(".p");
    if (a) openP(a.dataset.id);

    const step = e.target.closest("[data-pdp-step]");
    if (step && activeProductId) {
        const p = P.find((x) => x.id == activeProductId);
        const maxStock = p?.stock > 0 ? p.stock : 99;
        pdpQty = Math.min(
            maxStock,
            Math.max(1, pdpQty + Number(step.dataset.pdpStep)),
        );
        const out = $("pdpQtyVal");
        if (out) out.textContent = pdpQty;
    }

    const ad = e.target.closest("[data-add]");
    if (ad) {
        add(ad.dataset.add, pdpQty);
        closeModal(false);
        openCart();
    }
    const q = e.target.closest("[data-q]");
    if (q) {
        add(q.dataset.id, +q.dataset.q);
        drawLines();
    }
});

function openP(id) {
    const p = P.find((x) => x.id == id);
    if (!p) return;

    activeProductId = id;
    pdpQty = 1;

    if (!window.history.state || !window.history.state.pdpOpen) {
        window.history.pushState(
            { pdpOpen: true, id },
            "",
            `#product-${encodeURIComponent(id)}`,
        );
    }

    const mediaHtml = p.image_url
        ? `<img src="${p.image_url}" alt="${p.name}">`
        : `<div class="im-placeholder">${p.brand || p.name}</div>`;

    const waText = encodeURIComponent(
        `Hi Haaloom, I'm interested in ${p.name} (${p.brand || "Original"}, Size ${p.size || "-"}) — ${tk(p.price)}/pc.`,
    );

    $("mbox").innerHTML = `
        <div class="im">${mediaHtml}</div>
        <div class="in">
            <h2 id="pdpTitle">${p.name}</h2>
            <div class="price" style="border-top:0;padding-top:4px;font-size:26px">
                ${tk(p.price)}
                ${p.mrp ? `<s>${tk(p.mrp)}</s>` : ""}
                <span class="msg" style="font-family:var(--font-mono);font-size:13px">per piece</span>
                ${p.stock > 0 && p.stock <= 5 ? `<span class="badge">Only ${p.stock} left</span>` : ""}
            </div>
            <div class="pdp-specs">
                <div class="pdp-spec"><span>Brand</span><strong>${p.brand || "Original"}</strong></div>
                <div class="pdp-spec"><span>Category</span><strong>${p.category || "General"}</strong></div>
                <div class="pdp-spec"><span>Sizes</span><strong>${p.size || "-"}</strong></div>
                <div class="pdp-spec"><span>Availability</span><strong>${p.stock > 0 ? `${p.stock} pcs available` : "Limited Drop"}</strong></div>
            </div>
            <p class="pdp-desc">${p.description || "Genuine thrift-sourced branded piece inspected for quality."}</p>
            <div class="pdp-qty-row">
                <label for="pdpQtyVal">Quantity (pcs)</label>
                <div class="qty">
                    <button type="button" data-pdp-step="-1" aria-label="Decrease quantity">−</button>
                    <span id="pdpQtyVal">${pdpQty}</span>
                    <button type="button" data-pdp-step="1" aria-label="Increase quantity">+</button>
                </div>
            </div>
            <div class="pdp-actions">
                <button type="button" class="big" data-add="${p.id}">Add to basket</button>
                <a class="big wa" style="display:block;text-decoration:none;text-align:center" target="_blank" rel="noopener" href="https://wa.me/${CFG.WHATSAPP}?text=${waText}">Ask on WhatsApp</a>
            </div>
        </div>
    `;

    $("modal").classList.add("on");
    $("modal").scrollTop = 0;
    document.body.style.overflow = "hidden";
}

function add(id, n) {
    const p = P.find((x) => x.id == id);
    const maxStock = p?.stock > 0 ? p.stock : Infinity;
    const next = Math.min(maxStock, Math.max(0, (cart[id] || 0) + n));
    if (!next) delete cart[id];
    else cart[id] = next;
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
        ? `<h3 class="basket-total" style="font-size:22px;margin-top:8px">Total ${tk(total())}</h3><form id="f"><input name="name" placeholder="Your name" required><input name="shop" placeholder="Shop name (optional)"><input name="phone" type="tel" placeholder="Phone (01XXXXXXXXX)" pattern="01[0-9]{9}" required><select name="district" required><option value="">Select district</option>${DISTRICTS.map((d) => `<option>${d}</option>`).join("")}</select><textarea name="address" rows="2" placeholder="Full address" required></textarea><button class="big" id="sub" ${q < CFG.MIN_QTY ? "disabled style='opacity:.4'" : ""}>Place order</button></form>`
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
        const orderRef = "HL-" + Date.now().toString().slice(-4);

        cart = {};
        localStorage.removeItem("hl_cart");
        upd();
        $("lines").innerHTML = "";
        $("barMsg").textContent = "";
        $("bar").style.width = "0";

        $("co").innerHTML = `
    <div class="ok-card">
        <div class="ok-head">
            <div class="ok-badge" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            </div>
            <span class="ok-ref">REF // ${orderRef}</span>
        </div>

        <h3 class="ok-title">Order received.</h3>
        <p class="ok-sub">We’ll call <strong>${f.phone}</strong> within a few hours to confirm dispatch to <strong>${f.district}</strong>.</p>

        <div class="ok-summary">
            <div class="ok-row">
                <span>Bundle</span>
                <strong>${order.qty} pcs</strong>
            </div>
            <div class="ok-row">
                <span>Payable</span>
                <strong>${tk(order.total)}</strong>
            </div>
            <div class="ok-row">
                <span>Payment</span>
                <strong>bKash / COD</strong>
            </div>
        </div>

        <div class="ok-actions">
            <a class="big wa" href="${wa}" target="_blank" rel="noopener">Confirm faster on WhatsApp</a>
            <button type="button" class="ok-done" onclick="closeCart()">Continue browsing</button>
        </div>
    </div>
`;
    } catch (err) {
        b.textContent = "Failed. Try again";
        b.disabled = false;
    }
});

load();
upd();
