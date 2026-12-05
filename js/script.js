import { CFG } from "./config.js";

const DISTRICTS = ["Dhaka"];
let P = [],
    cart = JSON.parse(localStorage.getItem("hl_cart") || "{}"),
    cat = "All",
    searchQuery = "",
    activeProductId = null,
    activeSize = null,
    pdpQty = 1,
    overlayHistoryPushed = false,
    ignoreNextPopstate = false;


const $ = (id) => document.getElementById(id),
    tk = (n) => "৳" + Number(n).toLocaleString("en-IN");
const sb = CFG.SUPABASE_URL ? supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY) : null;

function renderSkeletons(count = 6) {
    const grid = $("grid");
    if (!grid) return;

    grid.innerHTML = Array.from({ length: count }, () => `
        <article class="p is-skeleton" aria-hidden="true">
            <div class="im"><div class="skel-block skel-im"></div></div>
            <div class="in">
                <div class="skel-block skel-title"></div>
                <div class="skel-block skel-meta"></div>
                <div class="skel-block skel-price"></div>
            </div>
        </article>
    `).join("");
}


function getSizes(p) {
    if (!p || !p.size) return ["Standard"];
    if (Array.isArray(p.size)) return p.size.map((s) => String(s).trim()).filter(Boolean);
    const list = String(p.size)
        .split(/[,/|]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    return list.length ? list : ["Standard"];
}

function getMaxStock(p, size) {
    if (!p) return 0;
    let sizeMap = p.size_stocks ?? p.size_stock;
    if (typeof sizeMap === "string") {
        try {
            sizeMap = JSON.parse(sizeMap);
        } catch (_) {
            sizeMap = null;
        }
    }

    if (sizeMap && typeof sizeMap === "object" && size) {
        const target = String(size).trim().toLowerCase();
        const matchedKey = Object.keys(sizeMap).find((k) => String(k).trim().toLowerCase() === target);
        if (matchedKey !== undefined) {
            return Math.max(0, Number(sizeMap[matchedKey]) || 0);
        }
    }

    return Math.max(0, Number(p.stock) || 0);
}

const makeKey = (id, size) => `${id}__${size || "Standard"}`;
function parseKey(key) {
    const idx = key.indexOf("__");
    if (idx === -1) return { id: key, size: null };
    return { id: key.slice(0, idx), size: key.slice(idx + 2) };
}

async function load() {
    if (sb) {
        const { data } = await sb.from("products").select("*").eq("active", true).order("created_at", { ascending: false });
        P = data || [];
    } else P = demo;

    syncCartWithCatalog();
    render();
}

function syncCartWithCatalog() {
    const byId = new Map(P.map((p) => [String(p.id), p]));
    let changed = false;

    for (const key of Object.keys(cart)) {
        const { id, size } = parseKey(key);
        const p = byId.get(String(id));

        if (!p || !size) {
            delete cart[key];
            changed = true;
            continue;
        }

        const validSizes = getSizes(p);
        const maxStock = getMaxStock(p, size);

        if (!validSizes.includes(size) || maxStock <= 0) {
            delete cart[key];
            changed = true;
        } else if (cart[key] > maxStock) {
            cart[key] = maxStock;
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

function img(p) {
    return p.image_url ? `<img src="${p.image_url}" alt="${p.name}" loading="lazy">` : p.brand || p.name;
}

function initSwipeRow(container) {
    if (!container || container.dataset.swipeBound === "1") return;
    container.dataset.swipeBound = "1";

    let startX = 0;
    let startY = 0;
    let isDragging = false;
    let dragged = false;

    container.addEventListener(
        "pointerdown",
        (e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            isDragging = true;
            dragged = false;
            startX = e.clientX;
            startY = e.clientY;
        },
        { passive: true },
    );

    container.addEventListener(
        "pointermove",
        (e) => {
            if (!isDragging) return;
            const dx = Math.abs(e.clientX - startX);
            const dy = Math.abs(e.clientY - startY);
            if (dx > 8 && dx > dy) {
                dragged = true;
            }
        },
        { passive: true },
    );

    const endDrag = () => {
        isDragging = false;
        if (dragged) {
            setTimeout(() => {
                dragged = false;
            }, 0);
        }
    };

    container.addEventListener("pointerup", endDrag, { passive: true });
    container.addEventListener("pointercancel", endDrag, { passive: true });

    container.addEventListener(
        "click",
        (e) => {
            if (dragged) {
                e.preventDefault();
                e.stopPropagation();
                dragged = false;
            }
        },
        true,
    );
}

function render() {
    const isCatalog = Boolean($("search"));

    const catSelect = $("catSelect");
    if (catSelect) {
        const cats = ["All", ...new Set(P.map((p) => p.category).filter(Boolean))];
        catSelect.innerHTML = cats.map((c) => `<option value="${c}" ${c === cat ? "selected" : ""}>${c === "All" ? "Category: All" : c}</option>`).join("");
    }

    if ($("filters")) {
        const cats = ["All", ...new Set(P.map((p) => p.category).filter(Boolean))];
        $("filters").innerHTML = cats.map((c) => `<button class="chip ${c == cat ? "on" : ""}" data-c="${c}">${c}</button>`).join("");
    }

    let L = P;
    if (isCatalog) {
        const terms = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);

        const scored = P.map((p) => {
            const matchCat = cat == "All" || p.category == cat;
            if (!matchCat) return null;
            if (!terms.length) return { p, score: 0 };

            const name = String(p.name || "").toLowerCase();
            const brand = String(p.brand || "").toLowerCase();
            const category = String(p.category || "").toLowerCase();
            const extra = [p.material, p.description, Array.isArray(p.size) ? p.size.join(" ") : p.size, Array.isArray(p.tags) ? p.tags.join(" ") : p.tags].filter(Boolean).join(" ").toLowerCase();
            const fullText = `${name} ${brand} ${category} ${extra}`;

            let score = 0;
            for (const t of terms) {
                if (!fullText.includes(t)) return null;
                if (name.startsWith(t) || brand.startsWith(t)) score += 4;
                else if (name.includes(t) || brand.includes(t)) score += 3;
                else if (category.includes(t)) score += 2;
                else score += 1;
            }

            return { p, score };
        }).filter(Boolean);

        if (terms.length) {
            scored.sort((a, b) => b.score - a.score);
        }
        L = scored.map((item) => item.p);
    } else {
        const trending = P.filter((p) => p.trending);
        L = P.filter((p) => Boolean(p.trending));
    }

    $("grid").innerHTML = L.length
        ? L.map((p) => {
                            const availableSizes = getSizes(p).filter(
                  (sz) => getMaxStock(p, sz) > 0,
              );
              const sizeLabel = availableSizes.length
                  ? availableSizes.join(", ")
                  : "Out of stock";
              const brandLabel = p.brand || "Curated";

              return `<article class="p" data-id="${p.id}" tabindex="0"><div class="im">${img(p)}</div><div class="in"><h3>${p.name}</h3><div class="meta"><span class="meta-brand">${brandLabel}</span><span class="meta-sep" aria-hidden="true">•</span><span class="meta-size">${sizeLabel}</span></div><div class="price">${tk(p.price)}${p.mrp ? `<s>${tk(p.mrp)}</s>` : ""}${p.stock > 0 && p.stock <= 5 ? '<span class="badge">' + p.stock + " left</span>" : ""}</div></div></article>`;

          }).join("")
        : '<p class="empty">No matching pieces found.</p>';

    document.querySelectorAll(".swipe-row").forEach((row) => {
        row.scrollLeft = 0;
        initSwipeRow(row);
    });

    if ($("mq")) {
        const brands = [...new Set(P.map((p) => p.brand).filter(Boolean))];
        const chunk = (brands.length ? brands : ["Curated"])
            .map((b) => b + "&nbsp;&nbsp;•&nbsp;&nbsp;")
            .join("")
            .repeat(3);

        $("mq").innerHTML = `<span class="mq-half">${chunk}</span><span class="mq-half">${chunk}</span>`;

        const halfWidth = $("mq").querySelector(".mq-half")?.getBoundingClientRect().width || 0;
        if (halfWidth > 0) {
            const pxPerSecond = 45; // Adjust speed here (higher = faster, lower = slower)
            const duration = halfWidth / pxPerSecond;
            $("mq").style.animationDuration = `${duration.toFixed(2)}s`;
        }
    }

        const minTagEl = $("minPriceTag");
    if (minTagEl) {
        const prices = P
            .map((p) => Number(p.price))
            .filter((n) => Number.isFinite(n) && n > 0);
        if (prices.length) {
            minTagEl.textContent = tk(Math.min(...prices));
        }
    }


    $("contact").innerHTML = `Order help: <a href="https://wa.me/${CFG.WHATSAPP}">WhatsApp us</a>`;
}

const searchInput = $("search");
const clearBtn = $("clearSearch");
const suggestBox = $("searchSuggest");

function getSuggestions(query) {
    const q = query.trim().toLowerCase();
    if (!q || !P.length) return [];

    const seen = new Set();
    const matches = [];

    for (const p of P) {
        const candidates = [p.name, p.brand, p.category].filter(Boolean);
        for (const text of candidates) {
            const key = String(text).trim().toLowerCase();
            if (key.startsWith(q) && !seen.has(key)) {
                seen.add(key);
                matches.push({
                    value: text,
                    kind: text === p.name ? "Piece" : text === p.brand ? "Brand" : "Category",
                });
            }
            if (matches.length >= 5) return matches;
        }
    }
    return matches;
}

function renderSuggestions() {
    if (!suggestBox || !searchInput) return;
    const items = getSuggestions(searchInput.value);

    if (!items.length) {
        suggestBox.hidden = true;
        suggestBox.innerHTML = "";
        return;
    }

    suggestBox.innerHTML = items
        .map(
            (item) =>
                `<button type="button" class="suggest-item" role="option" data-suggest="${item.value.replace(/"/g, "&quot;")}">
                    <span>${item.value}</span>
                </button>`,
        )
        .join("");
    suggestBox.hidden = false;
}

searchInput?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    if (clearBtn) clearBtn.hidden = !searchQuery.trim();
    render();
    renderSuggestions();
});

searchInput?.addEventListener("focus", renderSuggestions);

suggestBox?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-suggest]");
    if (!btn) return;
    searchQuery = btn.dataset.suggest;
    searchInput.value = searchQuery;
    if (clearBtn) clearBtn.hidden = !searchQuery.trim();
    suggestBox.hidden = true;
    render();
    searchInput.blur();
});

document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap") && suggestBox) {
        suggestBox.hidden = true;
    }
});

searchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        if (suggestBox) suggestBox.hidden = true;
        render();
        searchInput.blur();
    }
});

clearBtn?.addEventListener("click", () => {
    searchQuery = "";
    if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
    }
    clearBtn.hidden = true;
    if (suggestBox) suggestBox.hidden = true;
    render();
});

$("catSelect")?.addEventListener("change", (e) => {
    cat = e.target.value;
    render();
});

function blurActiveIfInside(container) {
    const active = document.activeElement;
    if (active && active !== document.body && (!container || container.contains(active))) {
        active.blur();
    }
}

function pushOverlayState(overlayName) {
    if (!overlayHistoryPushed) {
        window.history.pushState({ haatloomOverlay: overlayName }, "");
        overlayHistoryPushed = true;
    }
}

function popOverlayStateIfNeeded(fromPopstate) {
    if (overlayHistoryPushed && !fromPopstate) {
        overlayHistoryPushed = false;
        ignoreNextPopstate = true;
        window.history.back();
    } else if (fromPopstate) {
        overlayHistoryPushed = false;
    }
}

function finishCloseModal() {
    const modal = $("modal");
    if (!modal) return;
    modal.classList.remove("is-closing");
    if (!modal.classList.contains("on")) {
        document.body.classList.remove("modal-open");
        document.body.style.overflow = "";
        if (!$("drawer")?.classList.contains("on")) {
            window.lenis?.start();
        }
    }
}

function closeModal(fromPopstate = false) {
    const modal = $("modal");
    if (!modal || !modal.classList.contains("on")) return;

    blurActiveIfInside(modal);
    modal.classList.remove("on");
    modal.classList.add("is-closing");
    activeProductId = null;
    activeSize = null;
    pdpQty = 1;

    const onEnd = (e) => {
        if (e && e.target !== modal) return;
        clearTimeout(modal._closeTimer);
        modal.removeEventListener("animationend", onEnd);
        finishCloseModal();
    };

    modal.addEventListener("animationend", onEnd);
    modal._closeTimer = setTimeout(onEnd, 260);

    popOverlayStateIfNeeded(fromPopstate);
}

window.addEventListener("popstate", () => {
    if (ignoreNextPopstate) {
        ignoreNextPopstate = false;
        return;
    }

    if ($("drawer")?.classList.contains("on")) {
        closeCart(true);
        return;
    }

    if ($("modal")?.classList.contains("on")) {
        closeModal(true);
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        if ($("drawer")?.classList.contains("on")) {
            closeCart(false);
        } else if ($("modal")?.classList.contains("on")) {
            closeModal(false);
        }
    }
});

$("pdpExit")?.addEventListener("click", () => closeModal(false));


document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-c]");
    if (c) {
        cat = c.dataset.c;
        render();
    }
    const a = e.target.closest(".p");
    if (a) openP(a.dataset.id);

    const szBtn = e.target.closest("[data-size]");
    if (szBtn && !szBtn.disabled && activeProductId) {
        activeSize = szBtn.dataset.size;
        const p = P.find((x) => x.id == activeProductId);

        document.querySelectorAll("[data-size]").forEach((btn) => {
            const isSelected = btn.dataset.size === activeSize;
            btn.classList.toggle("on", isSelected);
            btn.setAttribute("aria-pressed", isSelected);
        });

        const err = $("pdpSizeErr");
        if (err) err.textContent = "";

        setPdpQty(pdpQty, p, activeSize);

        const waBtn = $("pdpWaBtn");
        if (waBtn && p) {
            const waText = encodeURIComponent(`Hi Haatloom, I'm interested in ${p.name} (${p.brand || "Original"}, Size ${activeSize}) — ${tk(p.price)}/pc.`);
            waBtn.href = `https://wa.me/${CFG.WHATSAPP}?text=${waText}`;
        }
    }

    const step = e.target.closest("[data-pdp-step]");
    if (step && activeProductId) {
        const p = P.find((x) => String(x.id) === String(activeProductId));
        const selectedSize = activeSize || (p ? getSizes(p)[0] : "Standard");
        const delta = Number(step.dataset.pdpStep) || 0;
        setPdpQty(pdpQty + delta, p, selectedSize);
    }

    const ad = e.target.closest("[data-add]");
    if (ad) {
        const prod = P.find((x) => x.id == ad.dataset.add);
        const fallbackSize = prod ? getSizes(prod)[0] : "Standard";
        const chosenSize = activeSize || fallbackSize || "Standard";
        const addedQty = pdpQty;

        add(ad.dataset.add, chosenSize, addedQty);

        if (!ad.dataset.origLabel) {
            ad.dataset.origLabel = ad.textContent.trim();
        }
        clearTimeout(ad._addTimer);
        ad.classList.remove("is-added");
        void ad.offsetWidth; // restart animation if clicked repeatedly
        ad.classList.add("is-added");
        ad.textContent = `Added (${addedQty}x) ✓`;

        ad._addTimer = setTimeout(() => {
            ad.classList.remove("is-added");
            ad.textContent = ad.dataset.origLabel || "Add to basket";
        }, 1200);
    }

    const q = e.target.closest("[data-q]");
    if (q) {
        const { id, size } = parseKey(q.dataset.key);
        add(id, size, +q.dataset.q);
        updateQtyLine(q.dataset.key);
    }
});

function updatePdpAvailability(p, size) {
    const availEl = $("pdpAvail");
    if (!availEl) return;

    const sizeStock = size ? getMaxStock(p, size) : 0;
    availEl.textContent = sizeStock > 0 ? `${sizeStock} pcs available` : "Out of stock";
}

function setPdpQty(nextQty, p, size) {
    const maxStock = getMaxStock(p, size);

    if (maxStock <= 0) {
        pdpQty = 1;
    } else {
        pdpQty = Math.min(maxStock, Math.max(1, Number(nextQty) || 1));
    }

    const out = $("pdpQtyVal");
    if (out) out.textContent = String(pdpQty);

    const decBtn = document.querySelector('[data-pdp-step="-1"]');
    const incBtn = document.querySelector('[data-pdp-step="1"]');
    if (decBtn) decBtn.disabled = maxStock <= 0 || pdpQty <= 1;
    if (incBtn) incBtn.disabled = maxStock <= 0 || pdpQty >= maxStock;

    updatePdpAvailability(p, size);
}

function openP(id) {
    const p = P.find((x) => x.id == id);
    if (!p) return;
    
    const modal = $("modal");
    clearTimeout(modal._closeTimer);
    modal.classList.remove("is-closing");

    const sizes = getSizes(p);
    activeProductId = id;
    activeSize = sizes.find((s) => getMaxStock(p, s) > 0) || sizes[0] || "Standard";
    pdpQty = 1;

    pushOverlayState("pdp");

    const mediaHtml = p.image_url ? `<img src="${p.image_url}" alt="${p.name}">` : `<div class="im-placeholder">${p.brand || p.name}</div>`;

    const activeStock = getMaxStock(p, activeSize);
    const waText = encodeURIComponent(`Hi Haatloom, I want to check availability for ${p.name} (${p.brand || "Curated"}, Size ${activeSize}) — ${tk(p.price)}/pc.`);

    const sizeButtonsHtml = sizes
        .map((sz) => {
            const stockForSize = getMaxStock(p, sz);
            const isOos = stockForSize <= 0;
            const isOn = sz === activeSize && !isOos;
            return `<button type="button" class="sz-btn ${isOn ? "on" : ""}" data-size="${sz}" aria-pressed="${isOn}" ${isOos ? "disabled" : ""}>${sz}</button>`;
        })
        .join("");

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
                <div class="pdp-spec"><span>Brand</span><strong>${p.brand || "Curated"}</strong></div>
                <div class="pdp-spec"><span>Category</span><strong>${p.category || "General"}</strong></div>
                <div class="pdp-spec"><span>Availability</span><strong id="pdpAvail">${activeStock > 0 ? `${activeStock} pcs available` : "Out of stock"}</strong></div>
                                <div class="pdp-spec"><span>Material</span><strong>${p.material || "Quality Checked"}</strong></div>
            </div>

            <p class="pdp-desc">${p.description || "Genuine thrift-sourced branded piece inspected for quality."}</p>

            <div class="pdp-size-block">
                <div class="pdp-size-head">
                    <label>Select Size</label>
                    <span class="pdp-size-err" id="pdpSizeErr" role="alert"></span>
                </div>
                <div class="pdp-sizes" id="pdpSizes" role="group" aria-label="Available sizes">
                    ${sizeButtonsHtml}
                </div>
            </div>

            <div class="pdp-qty-row">
                <label for="pdpQtyVal">Quantity (pcs)</label>
                <div class="qty">
                    <button type="button" data-pdp-step="-1" aria-label="Decrease quantity">−</button>
                    <span id="pdpQtyVal">${pdpQty}</span>
                    <button type="button" data-pdp-step="1" aria-label="Increase quantity">+</button>
                </div>
            </div>
            <div class="pdp-actions">
                <button type="button" class="big" data-add="${p.id}" ${activeStock <= 0 ? "disabled" : ""}>Add to basket</button>
                <a id="pdpWaBtn" class="big wa" style="display:block;text-decoration:none;text-align:center" target="_blank" rel="noopener" href="https://wa.me/${CFG.WHATSAPP}?text=${waText}">Ask on WhatsApp</a>
            </div>
        </div>
    `;

    $("modal").classList.add("on");
    $("modal").scrollTop = 0;
    document.body.classList.add("modal-open");
    window.lenis?.stop();
    setPdpQty(1, p, activeSize);
}

function add(id, size, n) {
    const key = makeKey(id, size);
    const p = P.find((x) => x.id == id);
    const maxStock = p ? getMaxStock(p, size) : Infinity;
    const next = Math.min(maxStock, Math.max(0, (cart[key] || 0) + n));
    if (!next) delete cart[key];
    else cart[key] = next;
    localStorage.setItem("hl_cart", JSON.stringify(cart));
    upd();
}

const qty = () => Object.values(cart).reduce((a, b) => a + b, 0),
    total = () =>
        Object.entries(cart).reduce((s, [key, n]) => {
            const { id } = parseKey(key);
            return s + n * (P.find((p) => p.id == id)?.price || 0);
        }, 0);


function upd() {
    $("cnt").textContent = qty();
}

function updateQtyLine(key) {
    upd();
    const q = qty();
    if (!q) {
        drawLines();
        return;
    }

    const btn = $("lines")?.querySelector(`[data-key="${CSS.escape(key)}"]`);
    const lineEl = btn?.closest(".line");
    const nextCount = cart[key] || 0;

    if (!nextCount && lineEl) {
        lineEl.remove();
    } else if (lineEl) {
        const countSpan = lineEl.querySelector(".qty-val");
        if (countSpan) countSpan.textContent = String(nextCount);
    }

    const totalBox = $("co")?.querySelector(".basket-total-box");
    if (totalBox) totalBox.textContent = tk(total());
}

function drawLines() {
    upd();
    const q = qty();
    $("lines").innerHTML =
        Object.entries(cart)
            .map(([key, n]) => {
                const { id, size } = parseKey(key);
                const p = P.find((x) => x.id == id);
                return p ? `<div class="line"><div class="t">${p.image_url ? `<img src="${p.image_url}" alt="">` : ""}</div><div style="flex:1"><b>${p.name}</b><div class="msg">Size ${size} · ${tk(p.price)} each</div></div><div class="qty"><button data-key="${key}" data-q="-1" aria-label="Remove one">−</button> <span class="qty-val">${n}</span> <button data-key="${key}" data-q="1" aria-label="Add one">+</button></div></div>` : "";
            })
            .join("") || '<p class="empty">Your basket is empty.</p>';
    $("co").innerHTML = q
    ? `<h3 class="basket-total"><span class="basket-total-box">Total&nbsp;&nbsp;•&nbsp;&nbsp;${tk(total())}</span></h3><form id="f"><input name="name" placeholder="Your name" required><input name="shop" placeholder="Shop name (optional)"><input name="phone" type="tel" placeholder="Phone (01XXXXXXXXX)" pattern="01[0-9]{9}" required><select name="district" required><option value="">Select district</option>${DISTRICTS.map((d) => `<option>${d}</option>`).join("")}</select><textarea name="address" rows="2" placeholder="Full address" required></textarea><button class="big" id="sub" ${q < CFG.MIN_QTY ? "disabled style='opacity:.4'" : ""}>Place order</button></form>`
    : "";
}

function openCart() {
    const drawer = $("drawer");
    if (!drawer) return;

    drawer.classList.add("on");
    $("ov")?.classList.add("on");
    document.documentElement.classList.add("cart-open");
    document.body.classList.add("cart-open");
    window.lenis?.stop();
    drawLines();
    pushOverlayState("cart");
}

function closeCart(fromPopstate = false) {
    const drawer = $("drawer");
    if (!drawer || !drawer.classList.contains("on")) return;

    blurActiveIfInside(drawer);
    drawer.classList.remove("on");
    $("ov")?.classList.remove("on");
    document.documentElement.classList.remove("cart-open");
    document.body.classList.remove("cart-open");
    if (!$("modal")?.classList.contains("on")) {
        window.lenis?.start();
    }

    popOverlayStateIfNeeded(fromPopstate);
}

if ($("openCart")) $("openCart").onclick = openCart;
if ($("closeCart")) $("closeCart").onclick = () => closeCart(false);
if ($("ov")) $("ov").onclick = () => closeCart(false);


document.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)),
    b = $("sub");
    b.textContent = "Sending…";
    b.disabled = true;

    const lineEntries = Object.entries(cart).map(([key, n]) => {
        const { id, size } = parseKey(key);
        const p = P.find((x) => x.id == id);
        const resolvedSize = (size || (p ? getSizes(p)[0] : "Standard") || "Standard").toUpperCase();
        return {
            name: p ? p.name : "Item",
            size: resolvedSize,
            qty: n,
        };
    });

    const items = lineEntries.map((x) => `${x.name} [Size ${x.size}] x${x.qty}`).join("; ");

    const sizeTotals = {};
    for (const item of lineEntries) {
        sizeTotals[item.size] = (sizeTotals[item.size] || 0) + item.qty;
    }

    const sizesJson = JSON.stringify(sizeTotals);

    const order = {
        ...f,
        items,
        sizesJson,
        sizeTotals,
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
        const wa = `https://wa.me/${CFG.WHATSAPP}?text=${encodeURIComponent(`New order from ${f.name} (${f.district})\n${items}\nSizes: ${sizesJson}\nTotal ${tk(order.total)}`)}`;
        const orderRef = "HL-" + Date.now().toString().slice(-4);

        cart = {};
        localStorage.removeItem("hl_cart");
        upd();
        $("lines").innerHTML = "";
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
                <span>Quantity</span>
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

renderSkeletons(10);
load();
upd();
