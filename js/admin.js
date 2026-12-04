const CFG = {
    SUPABASE_URL: "https://aolxiwzuzbyjobwxwour.supabase.co",
    SUPABASE_KEY: "sb_publishable_6JGZZZcyRC7CD6cOW8ilsg_LNTO5Oeg",
    SHEET_VIEW_URL:
        "https://docs.google.com/spreadsheets/d/1utXymmQFuk1xsUhB7OqOGMDW4lNYmIZfcgDMSD0PwRI/edit?gid=0#gid=0", // Google Sheet //
    SHEET_URL:
        "https://script.google.com/macros/s/AKfycbwWQP1JNFU3roNKg8lF3YPvtUFLVvZTAF-HBxBBI5-7No_DXkP9xIr3Wm0VUeW0lr8mqg/exec", // Google Apps Script //
    WHATSAPP: "8801716803004",
    MIN_QTY: 5,
};

const sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

const esc = (str) =>
    String(str ?? "").replace(
        /[&<>"']/g,
        (c) =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            })[c],
    );

const toast = (msg) => {
    const el = $("toast");
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.style.display = "none"), 2600);
};

/* =========================================================
   DYNAMIC PER-SIZE STOCK MATRIX
   ========================================================= */
let currentSizeStocks = {};

function parseSizes(raw) {
    return [
        ...new Set(
            String(raw || "")
                .split(",")
                .map((s) => s.trim().toUpperCase())
                .filter(Boolean),
        ),
    ];
}

function normalizeMaterial(raw) {
    const clean = String(raw || "")
        .trim()
        .replace(/\s+/g, " ");
    if (!clean) return "";
    const match = cachedProducts.find(
        (p) =>
            p.material &&
            p.material.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (match) return match.material.trim();
    return clean.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function parseTags(raw) {
    if (Array.isArray(raw)) {
        return [...new Set(raw.map((t) => String(t).trim()).filter(Boolean))];
    }
    return [
        ...new Set(
            String(raw || "")
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
        ),
    ];
}

function syncMaterialSuggestions() {
    const dl = $("materialList");
    if (!dl) return;
    const seen = new Map();
    cachedProducts.forEach((p) => {
        const mat = String(p.material || "").trim();
        if (mat && !seen.has(mat.toLowerCase())) {
            seen.set(mat.toLowerCase(), mat);
        }
    });
    const options = [...seen.values()].sort((a, b) => a.localeCompare(b));
    dl.innerHTML = options
        .map((mat) => `<option value="${esc(mat)}"></option>`)
        .join("");
}

function normalizeCategory(raw) {
    const clean = String(raw || "")
        .trim()
        .replace(/\s+/g, " ");
    if (!clean) return "";
    // Match existing category casing if it already exists in the catalog
    const match = cachedProducts.find(
        (p) =>
            p.category &&
            p.category.trim().toLowerCase() === clean.toLowerCase(),
    );
    if (match) return match.category.trim();
    // Otherwise format cleanly as Title Case (e.g. "oxford shirts" -> "Oxford Shirts")
    return clean.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function syncCategorySuggestions() {
    const seen = new Map();
    cachedProducts.forEach((p) => {
        const cat = String(p.category || "").trim();
        if (cat && !seen.has(cat.toLowerCase())) {
            seen.set(cat.toLowerCase(), cat);
        }
    });

    const options = [...seen.values()].sort((a, b) => a.localeCompare(b));
    $("categoryList").innerHTML = options
        .map((cat) => `<option value="${esc(cat)}"></option>`)
        .join("");
}

function updateTotalStockBadge() {
    const inputs = $("sizeStockGrid").querySelectorAll("input[data-sz]");
    let total = 0;
    inputs.forEach((inp) => {
        const val = Math.max(0, parseInt(inp.value, 10) || 0);
        currentSizeStocks[inp.dataset.sz] = val;
        total += val;
    });
    $("totalStockBadge").textContent = `${total} pcs`;
    return total;
}

function renderSizeStockInputs(existingMap = null) {
    if (existingMap && typeof existingMap === "object") {
        currentSizeStocks = { ...existingMap };
    }

    const sizes = parseSizes($("size").value);
    const grid = $("sizeStockGrid");

    if (!sizes.length) {
        grid.innerHTML = `<p class="hint">Enter sizes above (e.g. S, M, L) to assign stock quantities per size.</p>`;
        $("totalStockBadge").textContent = "0 pcs";
        return;
    }

    grid.innerHTML = sizes
        .map((sz) => {
            const val = currentSizeStocks[sz] ?? 0;
            return `
                <div class="sz-box">
                    <label for="sz_${esc(sz)}">${esc(sz)}</label>
                    <input id="sz_${esc(sz)}" data-sz="${esc(sz)}" type="number" min="0" value="${val}" required />
                </div>
            `;
        })
        .join("");

    grid.querySelectorAll("input[data-sz]").forEach((inp) => {
        inp.addEventListener("input", updateTotalStockBadge);
        inp.addEventListener("focus", () => {
            setTimeout(() => inp.select(), 0);
        });
    });

    updateTotalStockBadge();
}

$("size").addEventListener("input", () => renderSizeStockInputs());

/* =========================================================
   AUTH & SESSION GATE
   ========================================================= */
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
    error ? toast("Invalid credentials") : gate();
};

$("out").onclick = async () => {
    await sb.auth.signOut();
    gate();
};

/* =========================================================
   PASSKEY VISIBILITY TOGGLE
   ========================================================= */
const pwInput = $("pw");
const togglePwBtn = $("togglePw");
const pwIcon = $("pwIcon");

const ICON_EYE = `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
const ICON_EYE_OFF = `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>`;

function setPasskeyVisibility(visible) {
    if (!pwInput || !togglePwBtn || !pwIcon) return;
    pwInput.type = visible ? "text" : "password";
    pwIcon.innerHTML = visible ? ICON_EYE_OFF : ICON_EYE;
    togglePwBtn.setAttribute("aria-pressed", String(visible));
    const label = visible ? "Hide passkey" : "Show passkey";
    togglePwBtn.setAttribute("aria-label", label);
    togglePwBtn.setAttribute("title", label);
}

togglePwBtn?.addEventListener("click", () => {
    if (!pwInput) return;
    setPasskeyVisibility(pwInput.type === "password");
    pwInput.focus();
});

/* =========================================================
   INVENTORY LIST, SEARCH & FILTER ENGINE
   ========================================================= */
let cachedProducts = [];
let invSearchQuery = "";
let invSelectedCat = "All";
let invSelectedStatus = "all";

function syncInventoryCategoryDropdown() {
    const sel = $("invCatSelect");
    if (!sel) return;

    const seen = new Map();
    cachedProducts.forEach((p) => {
        const cat = String(p.category || "").trim();
        if (cat && !seen.has(cat.toLowerCase())) {
            seen.set(cat.toLowerCase(), cat);
        }
    });

    const cats = [
        "All",
        ...[...seen.values()].sort((a, b) => a.localeCompare(b)),
    ];
    if (!cats.some((c) => c.toLowerCase() === invSelectedCat.toLowerCase())) {
        invSelectedCat = "All";
    }

    sel.innerHTML = cats
        .map(
            (c) =>
                `<option value="${esc(c)}" ${c.toLowerCase() === invSelectedCat.toLowerCase() ? "selected" : ""}>${c === "All" ? "Category: All" : esc(c)}</option>`,
        )
        .join("");
}

function getFilteredInventory() {
    const terms = invSearchQuery
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

    const scored = cachedProducts
        .map((p) => {
            // 1. Category filter
            const matchCat =
                invSelectedCat === "All" ||
                String(p.category || "")
                    .trim()
                    .toLowerCase() === invSelectedCat.toLowerCase();
            if (!matchCat) return null;

            // 2. Admin status / stock filter
            const totalStock = Number(p.stock ?? 0);
            if (invSelectedStatus === "live" && !p.active) return null;
            if (invSelectedStatus === "hidden" && p.active) return null;
            if (invSelectedStatus === "trending" && !p.trending) return null;
            if (
                invSelectedStatus === "low" &&
                !(totalStock > 0 && totalStock <= 5)
            )
                return null;
            if (invSelectedStatus === "oos" && totalStock > 0) return null;

            // 3. Multi-term relevance scoring across all admin fields
            if (!terms.length) return { p, score: 0 };

            const name = String(p.name || "").toLowerCase();
            const brand = String(p.brand || "").toLowerCase();
            const category = String(p.category || "").toLowerCase();
            const material = String(p.material || "").toLowerCase();
            const tags = (
                Array.isArray(p.tags) ? p.tags.join(" ") : String(p.tags || "")
            ).toLowerCase();
            const sizes = String(p.size || "").toLowerCase();
            const desc = String(p.description || "").toLowerCase();
            const idStr = String(p.id || "").toLowerCase();

            const fullText = `${name} ${brand} ${category} ${material} ${tags} ${sizes} ${desc} ${idStr}`;

            let score = 0;
            for (const t of terms) {
                if (!fullText.includes(t)) return null;
                if (name.startsWith(t) || brand.startsWith(t)) score += 5;
                else if (name.includes(t) || brand.includes(t)) score += 4;
                else if (category.includes(t) || tags.includes(t)) score += 3;
                else if (material.includes(t) || sizes.includes(t)) score += 2;
                else score += 1;
            }

            return { p, score };
        })
        .filter(Boolean);

    if (terms.length) {
        scored.sort((a, b) => b.score - a.score);
    }

    return scored.map((item) => item.p);
}

function renderInventory() {
    const filtered = getFilteredInventory();
    const isFiltered =
        Boolean(invSearchQuery.trim()) ||
        invSelectedCat !== "All" ||
        invSelectedStatus !== "all";

    $("invCount").textContent = isFiltered
        ? `${filtered.length} / ${cachedProducts.length}`
        : cachedProducts.length;

    const resetBtn = $("invResetFilters");
    if (resetBtn) resetBtn.hidden = !isFiltered;

    if (!cachedProducts.length) {
        $("list").innerHTML =
            `<div class="empty-state">Warehouse archive is empty. Add your first garment drop above.</div>`;
        return;
    }

    if (!filtered.length) {
        $("list").innerHTML =
            `<div class="empty-state">No warehouse items match your current search or filters.</div>`;
        return;
    }

    $("list").innerHTML = filtered
        .map((p) => {
            const sizes = parseSizes(p.size);
            const sizeStocks =
                p.size_stocks && typeof p.size_stocks === "object"
                    ? p.size_stocks
                    : {};
            const hasBreakdown = Object.keys(sizeStocks).length > 0;

            const pillsHtml = sizes.length
                ? sizes
                      .map((sz) => {
                          if (hasBreakdown) {
                              const qty = Number(sizeStocks[sz] ?? 0);
                              return `<span class="size-pill ${qty === 0 ? "zero" : ""}">${esc(sz)}: <b>${qty}</b></span>`;
                          }
                          return `<span class="size-pill">${esc(sz)}</span>`;
                      })
                      .join("")
                : `<span class="size-pill">One Size</span>`;

            const totalStock = Number(p.stock ?? 0);
            const brandCat =
                [p.brand, p.category].filter(Boolean).join(" // ") ||
                "ARCHIVE DROP";

            return `
                <article class="inv-item ${p.active ? "" : "off"}">
                    <div class="inv-thumb">
                        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" />` : esc((p.name || "HL").slice(0, 2).toUpperCase())}
                    </div>

                    <div class="inv-info">
                        <div class="inv-meta-top">
        <span class="status-badge ${p.active ? "live" : "hidden"}">${p.active ? "Live" : "Hidden"}</span>
        ${p.trending ? `<span class="status-badge trending">Trending ★</span>` : ""}
    </div>
    <div class="inv-tag">${esc(brandCat)}</div>
    <h3 class="inv-title">${esc(p.name)}</h3>
                        <div class="inv-price">
    ৳${p.price}
    ${p.mrp ? `<s>৳${p.mrp}</s>` : ""}
</div>

                    </div>

                    <div class="inv-stock-col">
                        <span class="inv-total-stock ${totalStock <= 5 ? "low" : ""}">
                            ${totalStock} pcs in warehouse
                        </span>
                        <div class="size-pills">${pillsHtml}</div>
                    </div>

                    <div class="inv-actions">
                        <button type="button" class="btn ghost sm" data-edit="${p.id}">Edit</button>
                        <button type="button" class="btn accent sm" data-toggle="${p.id}" data-active="${p.active}">
                            ${p.active ? "Hide" : "Publish"}
                        </button>
                        <button type="button" class="btn danger sm" data-del="${p.id}">Delete</button>
                    </div>
                </article>
            `;
        })
        .join("");
}

function getInventorySuggestions(query) {
    const q = query.trim().toLowerCase();
    if (!q || !cachedProducts.length) return [];

    const seen = new Set();
    const matches = [];

    for (const p of cachedProducts) {
        const tagList = Array.isArray(p.tags) ? p.tags : parseTags(p.tags);
        const candidates = [
            { value: p.name, kind: "Title" },
            { value: p.brand, kind: "Brand" },
            { value: p.category, kind: "Category" },
            { value: p.material, kind: "Material" },
            ...tagList.map((t) => ({ value: t, kind: "Tag" })),
        ].filter((c) => c.value);

        for (const item of candidates) {
            const key = `${item.kind}:${String(item.value).trim().toLowerCase()}`;
            if (
                String(item.value).trim().toLowerCase().includes(q) &&
                !seen.has(key)
            ) {
                seen.add(key);
                matches.push({
                    value: String(item.value).trim(),
                    kind: item.kind,
                });
            }
            if (matches.length >= 6) return matches;
        }
    }
    return matches;
}

function renderInventorySuggestions() {
    const box = $("invSearchSuggest");
    const input = $("invSearch");
    if (!box || !input) return;

    const items = getInventorySuggestions(input.value);
    if (!items.length) {
        box.hidden = true;
        box.innerHTML = "";
        return;
    }

    box.innerHTML = items
        .map(
            (item) =>
                `<button type="button" class="suggest-item" role="option" data-inv-suggest="${esc(item.value)}">
                    <span>${esc(item.value)}</span>
                    <small>${esc(item.kind)}</small>
                </button>`,
        )
        .join("");
    box.hidden = false;
}

$("invSearch")?.addEventListener("input", (e) => {
    invSearchQuery = e.target.value;
    if ($("invClearSearch"))
        $("invClearSearch").hidden = !invSearchQuery.trim();
    renderInventory();
    renderInventorySuggestions();
});

$("invSearch")?.addEventListener("focus", renderInventorySuggestions);

$("invSearch")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        if ($("invSearchSuggest")) $("invSearchSuggest").hidden = true;
        renderInventory();
        $("invSearch").blur();
    }
});

$("invSearchSuggest")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-inv-suggest]");
    if (!btn) return;
    invSearchQuery = btn.dataset.invSuggest;
    $("invSearch").value = invSearchQuery;
    if ($("invClearSearch")) $("invClearSearch").hidden = false;
    $("invSearchSuggest").hidden = true;
    renderInventory();
    $("invSearch").blur();
});

$("invClearSearch")?.addEventListener("click", () => {
    invSearchQuery = "";
    $("invSearch").value = "";
    $("invClearSearch").hidden = true;
    if ($("invSearchSuggest")) $("invSearchSuggest").hidden = true;
    renderInventory();
    $("invSearch").focus();
});

$("invCatSelect")?.addEventListener("change", (e) => {
    invSelectedCat = e.target.value;
    renderInventory();
});

$("invStatusSelect")?.addEventListener("change", (e) => {
    invSelectedStatus = e.target.value;
    renderInventory();
});

$("invResetFilters")?.addEventListener("click", () => {
    invSearchQuery = "";
    invSelectedCat = "All";
    invSelectedStatus = "all";
    if ($("invSearch")) $("invSearch").value = "";
    if ($("invClearSearch")) $("invClearSearch").hidden = true;
    if ($("invSearchSuggest")) $("invSearchSuggest").hidden = true;
    if ($("invCatSelect")) $("invCatSelect").value = "All";
    if ($("invStatusSelect")) $("invStatusSelect").value = "all";
    renderInventory();
});

document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap") && $("invSearchSuggest")) {
        $("invSearchSuggest").hidden = true;
    }
});

async function list() {
    const { data, error } = await sb
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return toast(error.message);
    cachedProducts = data || [];
    syncCategorySuggestions();
    syncMaterialSuggestions();
    syncInventoryCategoryDropdown();
    renderInventory();
}

$("list").onclick = async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;

    if (btn.dataset.edit) {
        const p = cachedProducts.find(
            (item) => String(item.id) === String(btn.dataset.edit),
        );
        if (!p) return;

        $("ft").textContent = `Editing: ${p.name}`;
        $("saveBtn").textContent = "Update Product";
        ["id", "name", "brand", "category", "size", "price", "mrp"].forEach(
            (k) => {
                $(k).value = p[k] ?? "";
            },
        );
        $("desc").value = p.description || "";
        $("material").value = p.material || "";
        $("tags").value = Array.isArray(p.tags)
            ? p.tags.join(", ")
            : p.tags || "";
        $("trending").checked = Boolean(p.trending);

        // Populate per-size stocks (fallback gracefully if editing a legacy row)
        const sizes = parseSizes(p.size);
        let stockMap = {};
        if (p.size_stocks && Object.keys(p.size_stocks).length > 0) {
            stockMap = { ...p.size_stocks };
        } else if (sizes.length === 1) {
            stockMap[sizes[0]] = Number(p.stock || 0);
        } else if (sizes.length > 1) {
            const perSize = Math.floor(Number(p.stock || 0) / sizes.length);
            sizes.forEach((sz, idx) => {
                stockMap[sz] =
                    idx === 0
                        ? Number(p.stock || 0) - perSize * (sizes.length - 1)
                        : perSize;
            });
        }

        renderSizeStockInputs(stockMap);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    if (btn.dataset.toggle) {
        const nextState = btn.dataset.active !== "true";
        const { error } = await sb
            .from("products")
            .update({ active: nextState })
            .eq("id", btn.dataset.toggle);
        if (error) return toast(error.message);
        toast(nextState ? "Product published" : "Product hidden");
        list();
    }

    if (
        btn.dataset.del &&
        confirm("Permanently delete this product from the archive?")
    ) {
        const { error } = await sb
            .from("products")
            .delete()
            .eq("id", btn.dataset.del);
        if (error) return toast(error.message);
        toast("Product deleted");
        list();
    }
};

/* =========================================================
   FORM RESET & SUBMIT
   ========================================================= */
$("clr").onclick = () => {
    $("pf").reset();
    $("id").value = "";
    $("trending").checked = false;
    $("ft").textContent = "Add New Drop";
    $("saveBtn").textContent = "Publish to Archive";
    currentSizeStocks = {};
    renderSizeStockInputs({});
};

$("pf").onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = $("saveBtn");
    saveBtn.disabled = true;

    try {
        const f = $("file").files[0];
        let url;
        if (f) {
            const path = `${Date.now()}-${f.name.replace(/[^\w.]/g, "_")}`;
            const { error } = await sb.storage.from("products").upload(path, f);
            if (error) throw error;
            url = sb.storage.from("products").getPublicUrl(path).data.publicUrl;
        }

        const sizes = parseSizes($("size").value);
        const totalStock = updateTotalStockBadge();
        const cleanSizeStocks = {};
        sizes.forEach((sz) => {
            cleanSizeStocks[sz] = Math.max(
                0,
                parseInt(currentSizeStocks[sz], 10) || 0,
            );
        });

        const row = {
            name: $("name").value.trim(),
            brand: $("brand").value.trim(),
            category: normalizeCategory($("category").value),
            material: normalizeMaterial($("material").value),
            tags: parseTags($("tags").value),
            trending: Boolean($("trending").checked),
            size: sizes.join(", "),
            stock: totalStock,
            size_stocks: cleanSizeStocks,
            price: +$("price").value,
            mrp: +$("mrp").value || null,
            description: $("desc").value.trim(),
        };

        if (url) row.image_url = url;

        const res = $("id").value
            ? await sb.from("products").update(row).eq("id", $("id").value)
            : await sb.from("products").insert(row);

        if (res.error) throw res.error;

        toast($("id").value ? "Product updated" : "Drop published");
        $("clr").click();
        list();
    } catch (err) {
        toast(err.message || "Error saving product");
    } finally {
        saveBtn.disabled = false;
    }
};

gate();
