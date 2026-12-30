(function () {
  "use strict";

  const DATA = window.HASAWI_DATA;
  if (!DATA) return;

  const STORAGE_KEYS = {
    favs: "hasawi_chef_favs_v1",
    shop: "hasawi_chef_shop_v1",
    checks: "hasawi_chef_checks_v1"
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      /* ignore storage errors */
    }
  }

  const state = {
    category: "all",
    tag: null,
    search: "",
    onlyFavs: false,
    view: "grid",
    activeRecipeId: null,
    favs: new Set(loadJson(STORAGE_KEYS.favs, [])),
    shop: loadJson(STORAGE_KEYS.shop, []),
    checks: loadJson(STORAGE_KEYS.checks, {})
  };

  // Arabic text normalization for forgiving live search
  function normalizeAr(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getYoutubeId(url) {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([A-Za-z0-9_-]{6,})/);
    return match ? match[1] : null;
  }

  function getThumbUrl(url) {
    const id = getYoutubeId(url);
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
  }

  function getCategory(id) {
    return DATA.categories.find((c) => c.id === id) || DATA.categories[0];
  }

  function typeBadgeClass(type) {
    if (type === "وزنية") return "type-badge is-weight";
    if (type === "ضيافة") return "type-badge is-drink";
    return "type-badge";
  }

  function formatNum(n, maxFrac = 2) {
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: maxFrac });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2600);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch {
      showToast("تعذّر النسخ تلقائياً");
    }
    ta.remove();
  }

  function updateCounters() {
    const favCountEl = document.getElementById("navFavCount");
    const shopCountEl = document.getElementById("navShopCount");
    const navFavBtn = document.getElementById("navFavBtn");
    if (favCountEl) favCountEl.textContent = String(state.favs.size);
    if (shopCountEl) shopCountEl.textContent = String(state.shop.filter((i) => !i.done).length);
    if (navFavBtn) navFavBtn.classList.toggle("is-active", state.onlyFavs);
  }

  // ==================== Filtering ====================
  function getFilteredRecipes() {
    const q = normalizeAr(state.search);
    return DATA.recipes.filter((r) => {
      if (state.category !== "all" && r.category !== state.category) return false;
      if (state.onlyFavs && !state.favs.has(r.id)) return false;
      if (state.tag && !(r.tags || []).includes(state.tag)) return false;
      if (q) {
        const hay = normalizeAr([
          r.id,
          r.title,
          r.serving,
          r.notes,
          r.type,
          getCategory(r.category).label,
          (r.tags || []).join(" "),
          (r.ingredients || []).join(" ")
        ].join(" "));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  // ==================== Render Static Sections ====================
  function renderDedication() {
    document.getElementById("dedicationPrayer").textContent = DATA.meta.dedication.prayer;
    document.getElementById("dedicationBody").textContent = DATA.meta.dedication.body;
    document.getElementById("dedicationClosing").textContent = DATA.meta.dedication.closing;
  }

  function renderCategoryIndex() {
    const grid = document.getElementById("categoryIndexGrid");
    const cats = DATA.categories.filter((c) => c.id !== "all");
    grid.innerHTML = cats
      .map((c) => {
        const selected = state.category === c.id ? " is-selected" : "";
        return `
          <button type="button" class="category-card${selected}" data-pick-cat="${c.id}">
            <div class="category-card-top">
              <span class="category-card-count">${c.count}</span>
              <span class="category-card-range">أرقام ${c.range}</span>
            </div>
            <div>
              <div class="category-card-title">${c.label}</div>
              <p class="category-card-desc">${c.description}</p>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function renderCategoryTabs() {
    const container = document.getElementById("categoryTabs");
    container.innerHTML = DATA.categories
      .map((c) => {
        const active = state.category === c.id && !state.onlyFavs ? " is-active" : "";
        return `
          <button type="button" class="tab-btn${active}" role="tab" aria-selected="${state.category === c.id}" data-cat="${c.id}">
            <span>${c.shortLabel}</span>
            <span class="tab-count">${c.count}</span>
          </button>
        `;
      })
      .join("");
  }

  function renderQuickTags() {
    const row = document.getElementById("quickTagsRow");
    const label = `<span class="tags-label">تصفية سريعة:</span>`;
    const chips = DATA.quickTags
      .map((t) => {
        const active = state.tag === t.id ? " is-active" : "";
        return `<button type="button" class="tag-chip${active}" data-tag="${t.id}">${t.label}</button>`;
      })
      .join("");
    row.innerHTML = label + chips;
  }

  function renderRules() {
    const grid = document.getElementById("rulesGrid");
    grid.innerHTML = DATA.goldenRules
      .map(
        (rule) => `
        <article class="rule-card">
          <div class="rule-num">${rule.number}</div>
          <h3 class="rule-title">${rule.title}</h3>
          <p class="rule-text">${rule.text}</p>
        </article>
      `
      )
      .join("");
  }

  function renderGlossary() {
    const list = document.getElementById("glossaryList");
    list.innerHTML = DATA.glossary
      .map(
        (g) => `
        <article class="glossary-item">
          <h3 class="glossary-term">${g.term}</h3>
          <p class="glossary-def">${g.definition}</p>
        </article>
      `
      )
      .join("");
  }

  // ==================== Render Recipes Grid ====================
  function renderRecipes() {
    const grid = document.getElementById("recipesGrid");
    const list = getFilteredRecipes();
    grid.classList.toggle("is-list", state.view === "list");

    const resultsCount = document.getElementById("resultsCount");
    const hasFilters = state.category !== "all" || state.tag || state.search || state.onlyFavs;
    document.getElementById("resetFiltersBtn").hidden = !hasFilters;

    if (state.onlyFavs) {
      resultsCount.innerHTML = `عرض المفضلة: <strong>${list.length}</strong> وصفة`;
    } else {
      resultsCount.innerHTML = `عرض <strong>${list.length}</strong> من أصل <strong>${DATA.recipes.length}</strong> وصفة ومقطع`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>لا توجد نتائج مطابقة</h3>
          <p>${state.onlyFavs ? "لم تقم بحفظ أي وصفة في المفضلة بعد. اضغط على أيقونة القلب لحفظ وصفاتك المفضلة." : "جرّب كلمة بحث أخرى أو امسح عوامل التصفية الحالية."}</p>
          <button type="button" class="btn btn-primary btn-sm" id="emptyResetBtn">عرض جميع الوصفات</button>
        </div>
      `;
      const btn = document.getElementById("emptyResetBtn");
      if (btn) btn.addEventListener("click", resetFilters);
      return;
    }

    grid.innerHTML = list
      .map((r) => {
        const cat = getCategory(r.category);
        const saved = state.favs.has(r.id);
        const thumb = getThumbUrl(r.youtube);
        const num = String(r.id).padStart(2, "0");
        return `
          <article class="recipe-card">
            <div class="recipe-thumb">
              <div class="recipe-thumb-fallback" aria-hidden="true">${cat.shortLabel}</div>
              ${thumb ? `<img src="${thumb}" alt="${r.title}" loading="lazy" onerror="this.remove()">` : ""}
              <span class="recipe-num-pill">#${num}</span>
              <button type="button" class="fav-toggle${saved ? " is-saved" : ""}" data-fav="${r.id}" aria-label="${saved ? "إزالة من المفضلة" : "حفظ في المفضلة"}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                </svg>
              </button>
            </div>
            <div class="recipe-body">
              <div class="recipe-main-info">
                <div class="recipe-meta-row">
                  <span class="${typeBadgeClass(r.type)}">${r.type}</span>
                  <span class="cat-label">${cat.shortLabel}</span>
                </div>
                <button type="button" class="recipe-title-btn" data-open="${r.id}">
                  <h3 class="recipe-title">${r.title}</h3>
                </button>
                <p class="recipe-serving">${r.serving || r.scale}</p>
              </div>
              <div class="recipe-footer">
                <span class="recipe-stats">${r.ingredients.length} ${r.ingredients.length === 1 ? "بند" : "بنود"}</span>
                <div class="recipe-card-actions">
                  <a href="${r.youtube}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" aria-label="مشاهدة ${r.title} على يوتيوب">فيديو</a>
                  <button type="button" class="btn btn-primary btn-sm" data-open="${r.id}">التفاصيل</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resetFilters() {
    state.category = "all";
    state.tag = null;
    state.search = "";
    state.onlyFavs = false;
    const input = document.getElementById("searchInput");
    input.value = "";
    document.getElementById("searchClear").hidden = true;
    renderCategoryIndex();
    renderCategoryTabs();
    renderQuickTags();
    renderRecipes();
    updateCounters();
  }

  function toggleFavorite(id) {
    const numId = Number(id);
    if (state.favs.has(numId)) {
      state.favs.delete(numId);
      showToast("تمت الإزالة من المفضلة");
    } else {
      state.favs.add(numId);
      showToast("تم الحفظ في المفضلة");
    }
    saveJson(STORAGE_KEYS.favs, Array.from(state.favs));
    updateCounters();
    renderRecipes();
    if (state.activeRecipeId === numId) syncModalFavBtn(numId);
  }

  // ==================== Recipe Modal ====================
  function syncModalFavBtn(id) {
    const btn = document.getElementById("modalFavBtn");
    if (!btn) return;
    const saved = state.favs.has(id);
    btn.textContent = saved ? "محفوظ في المفضلة" : "حفظ في المفضلة";
    btn.classList.toggle("btn-palm", saved);
    btn.classList.toggle("btn-primary", !saved);
  }

  function openRecipe(id) {
    const recipe = DATA.recipes.find((r) => r.id === Number(id));
    if (!recipe) return;
    state.activeRecipeId = recipe.id;

    const modal = document.getElementById("recipeModal");
    const cat = getCategory(recipe.category);
    const num = String(recipe.id).padStart(2, "0");

    document.getElementById("modalMeta").innerHTML = `
      <span class="${typeBadgeClass(recipe.type)}">${recipe.type} #${num}</span>
      <span class="cat-label">${cat.label}</span>
    `;
    document.getElementById("modalTitle").textContent = recipe.title;
    document.getElementById("modalServing").textContent = recipe.serving || recipe.scale;

    const thumb = getThumbUrl(recipe.youtube);
    const thumbEl = document.getElementById("modalThumb");
    thumbEl.style.display = "block";
    thumbEl.src = thumb;
    thumbEl.alt = recipe.title;
    thumbEl.onerror = () => {
      thumbEl.style.display = "none";
    };

    document.getElementById("modalYoutubeOverlay").href = recipe.youtube;
    document.getElementById("modalYoutubeBtn").href = recipe.youtube;

    const checkedMap = state.checks[recipe.id] || {};
    const ingList = document.getElementById("modalIngredients");
    ingList.innerHTML = recipe.ingredients
      .map((item, idx) => {
        const isDone = !!checkedMap[idx];
        return `
          <li>
            <label class="check-item${isDone ? " is-checked" : ""}">
              <input type="checkbox" data-ing-idx="${idx}" ${isDone ? "checked" : ""}>
              <span>${item}</span>
            </label>
          </li>
        `;
      })
      .join("");

    const notesEl = document.getElementById("modalNotes");
    if (recipe.notes) {
      notesEl.hidden = false;
      notesEl.innerHTML = `<strong>ملاحظات الشيف:</strong>${recipe.notes}`;
    } else {
      notesEl.hidden = true;
    }

    syncModalFavBtn(recipe.id);

    const idxInAll = DATA.recipes.findIndex((r) => r.id === recipe.id);
    document.getElementById("modalCounter").textContent = `${idxInAll + 1} / ${DATA.recipes.length}`;
    document.getElementById("modalPrevBtn").disabled = idxInAll <= 0;
    document.getElementById("modalNextBtn").disabled = idxInAll >= DATA.recipes.length - 1;

    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add("is-open"));
    document.body.style.overflow = "hidden";
  }

  function closeRecipe() {
    const modal = document.getElementById("recipeModal");
    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    state.activeRecipeId = null;
    setTimeout(() => {
      if (!modal.classList.contains("is-open")) modal.hidden = true;
    }, 220);
  }

  function formatRecipeForWhatsapp(recipe) {
    const lines = [
      `*${recipe.title}*`,
      recipe.serving ? `الكمية / التقديم: ${recipe.serving}` : "",
      "",
      "*المكونات والمقادير:*",
      ...recipe.ingredients.map((i) => `• ${i}`),
      recipe.notes ? `\n*ملاحظات الشيف:*\n${recipe.notes}` : "",
      `\nرابط المشاهدة على يوتيوب:\n${recipe.youtube}`,
      `\n— كُتيّب شيف الأحساء`
    ];
    return lines.filter((l) => l !== "").join("\n");
  }

  // ==================== Shopping List ====================
  function renderShoppingList() {
    const body = document.getElementById("shopListBody");
    if (state.shop.length === 0) {
      body.innerHTML = `
        <div class="empty-state" style="padding: 32px 16px;">
          <h3>القائمة فارغة</h3>
          <p>افتح أي وصفة واضغط «إضافة الكل لقائمة المشتريات» لتجميع مقاديرك هنا.</p>
        </div>
      `;
      return;
    }

    body.innerHTML = state.shop
      .map(
        (item, idx) => `
        <div class="shop-item${item.done ? " is-checked" : ""}">
          <label>
            <input type="checkbox" data-shop-toggle="${idx}" ${item.done ? "checked" : ""}>
            <span>
              ${item.text}
              <span class="shop-item-source">${item.source}</span>
            </span>
          </label>
          <button type="button" class="shop-del" data-shop-del="${idx}" aria-label="حذف العنصر">×</button>
        </div>
      `
      )
      .join("");
  }

  function openShopDrawer() {
    renderShoppingList();
    document.getElementById("shopBackdrop").classList.add("is-open");
    document.getElementById("shopDrawer").classList.add("is-open");
  }

  function closeShopDrawer() {
    document.getElementById("shopBackdrop").classList.remove("is-open");
    document.getElementById("shopDrawer").classList.remove("is-open");
  }

  function addRecipeToShop(recipe) {
    let added = 0;
    recipe.ingredients.forEach((text) => {
      const exists = state.shop.some((i) => i.text === text && i.source === recipe.title);
      if (!exists) {
        state.shop.push({ text, source: recipe.title, done: false });
        added++;
      }
    });
    saveJson(STORAGE_KEYS.shop, state.shop);
    updateCounters();
    renderShoppingList();
    showToast(added > 0 ? `تمت إضافة ${added} بنداً لقائمة المشتريات` : "مقادير هذه الوصفة مضافة مسبقاً");
  }

  // ==================== Interactive Calculators ====================
  function updateRiceCalc() {
    const mode = document.getElementById("riceMode").value;
    const amountRaw = Math.max(0.1, parseFloat(document.getElementById("riceAmount").value) || 0);
    const textureRatio = parseFloat(document.getElementById("riceTexture").value) || 1.5;
    const label = document.getElementById("riceAmountLabel");

    let kg = amountRaw;
    if (mode === "kg") {
      label.textContent = "كمية الرز (كيلو)";
      kg = amountRaw;
    } else if (mode === "guests") {
      label.textContent = "عدد الأشخاص التقريبي";
      kg = amountRaw / 5.5;
    } else {
      label.textContent = "عدد صواني التقديم";
      kg = amountRaw * 0.95;
    }

    const jilas = kg * 3;
    const cups = kg * 6;
    const biyalas = kg * 12;
    const waterLiters = kg * textureRatio;
    const fatGrams = kg * 150;
    const saltGrams = kg * 50;
    const saltTbsp = kg * 1.5;
    const saltMedSpoon = kg * 3;
    const trays = Math.max(1, Math.round(kg / 0.95));
    const guestsLow = Math.round(kg * 5);
    const guestsHigh = Math.round(kg * 6);

    document.getElementById("riceResults").innerHTML = `
      <div class="calc-stat is-highlight">
        <span class="calc-stat-label">كمية الرز المطلوبة</span>
        <span class="calc-stat-val">${formatNum(kg, 1)} كجم</span>
        <span class="calc-stat-note">${formatNum(jilas, 1)} جيلة • ${formatNum(cups, 0)} كأس سفري</span>
      </div>
      <div class="calc-stat is-highlight">
        <span class="calc-stat-label">مقدار الماء</span>
        <span class="calc-stat-val">${formatNum(waterLiters, 1)} لتر</span>
        <span class="calc-stat-note">${formatNum(waterLiters / 3.785, 1)} جالون تقريباً</span>
      </div>
      <div class="calc-stat is-highlight">
        <span class="calc-stat-label">الزبدة أو الزيت</span>
        <span class="calc-stat-val">${formatNum(fatGrams, 0)} جم/مل</span>
        <span class="calc-stat-note">${formatNum(kg * 3, 1)} بيالة شاي غير ممتلئة</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">الملح البحري الخشن</span>
        <span class="calc-stat-val">${formatNum(saltGrams, 0)} جم</span>
        <span class="calc-stat-note">${formatNum(saltTbsp, 1)} ملعقة طعام أو ${formatNum(saltMedSpoon, 0)} متوسطة/غطاء</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">عدد الصواني والضيوف</span>
        <span class="calc-stat-val">${guestsLow}–${guestsHigh} شخص</span>
        <span class="calc-stat-note">نحو ${trays} ${trays === 1 ? "صينية" : "صواني"} تقديم</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">القياس بالبيالات</span>
        <span class="calc-stat-val">${formatNum(biyalas, 0)} بيالة</span>
        <span class="calc-stat-note">1 كيلو = 3 جيلات = 12 بيالة</span>
      </div>
    `;

    const tip = document.getElementById("riceTip");
    if (kg <= 1.2) {
      tip.textContent = "للكميات الصغيرة (كيلو فأقل): يُغسل الرز جيداً ويُنقع 30–60 دقيقة، ونسبة التبخر أعلى لذلك يُنصح بكوبين ماء لكل كوب رز (أو جيلتان لكل جيلة).";
    } else {
      tip.textContent = "للكميات والولائم: يُسلق الرز على نار عالية من 6 إلى 7 دقائق حتى ظهور «جحور النمل»، ثم يُكتم على نار هادئة 20 إلى 40 دقيقة حسب حجم القدر.";
    }
  }

  function updateAseedaCalc() {
    const type = document.getElementById("aseedaType").value;
    const isDibs = type === "dibs";

    document.getElementById("dibsUnitField").hidden = !isDibs;
    document.getElementById("dibsScaleField").hidden = !isDibs;
    document.getElementById("dateWeightField").hidden = isDibs;
    document.getElementById("dateAgeField").hidden = isDibs;

    const results = document.getElementById("aseedaResults");
    const tip = document.getElementById("aseedaTip");

    if (isDibs) {
      const unit = document.getElementById("dibsUnit").value;
      const scale = Math.max(0.5, parseFloat(document.getElementById("dibsScale").value) || 1);
      const dibs = 2 * scale;
      const flour = 4 * scale;
      const waterStart = 5 * scale;
      const waterEnd = 1 * scale;
      const waterTotal = 6 * scale;

      results.innerHTML = `
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">دبس تمر الخلاص</span>
          <span class="calc-stat-val">${formatNum(dibs, 1)} ${unit}</span>
          <span class="calc-stat-note">نسبة 2 من قاعدة 2-4-6</span>
        </div>
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">طحين بر مرصوص</span>
          <span class="calc-stat-val">${formatNum(flour, 1)} ${unit}</span>
          <span class="calc-stat-note">نسبة 4 (يُرص جيداً أو يُوزن)</span>
        </div>
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">إجمالي الماء</span>
          <span class="calc-stat-val">${formatNum(waterTotal, 1)} ${unit}</span>
          <span class="calc-stat-note">${formatNum(waterStart, 1)} في البداية + ${formatNum(waterEnd, 1)} قبل الكتم</span>
        </div>
      `;
      tip.textContent = "يُخلط الطحين مع السوائل على البارد أولاً حتى تختفي التكتلات تماماً قبل إشعال النار. الفلفل الأسود والزبدة يُفضّل إضافتهما عند التقديم.";
    } else {
      const w = Math.max(100, parseFloat(document.getElementById("dateWeight").value) || 1000);
      const flourPerKg = parseFloat(document.getElementById("dateAge").value) || 800;
      const flourG = (w / 1000) * flourPerKg;
      const waterMl = (w / 1000) * 2040;
      const flourJilas = flourG / 246;

      results.innerHTML = `
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">التمر منزوع النوى</span>
          <span class="calc-stat-val">${formatNum(w, 0)} جم</span>
          <span class="calc-stat-note">خلاص حساوي منزوع النواة</span>
        </div>
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">طحين البر (فوم)</span>
          <span class="calc-stat-val">${formatNum(flourG, 0)} جم</span>
          <span class="calc-stat-note">≈ ${formatNum(flourJilas, 1)} جيلة مرصوصة</span>
        </div>
        <div class="calc-stat is-highlight">
          <span class="calc-stat-label">الماء الكلي</span>
          <span class="calc-stat-val">${formatNum(waterMl / 1000, 2)} لتر</span>
          <span class="calc-stat-note">(${formatNum(waterMl, 0)} مل تقريباً)</span>
        </div>
      `;
      tip.textContent = "عند استخدام التمر القديم (عمره سنتان) يجب تصفيته بمصفاة لإزالة القشور، ولا يُخلط الطحين بالماء الحار حتى لا يعقد. التقليب الهادئ يمنع احتراق القاع.";
    }
  }

  function updateConverter() {
    const val = Math.max(0.1, parseFloat(document.getElementById("convValue").value) || 1);
    const unit = document.getElementById("convUnit").value;

    const toKg = {
      kg: 1,
      jila: 1 / 3,
      cup: 1 / 6,
      biyala: 1 / 12,
      tray: 0.95
    };

    const kg = val * (toKg[unit] || 1);
    document.getElementById("convResults").innerHTML = `
      <div class="calc-stat is-highlight">
        <span class="calc-stat-label">الوزن بالكيلو</span>
        <span class="calc-stat-val">${formatNum(kg, 2)} كجم</span>
        <span class="calc-stat-note">${formatNum(kg * 1000, 0)} جرام تقريباً</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">الجيلة / الشيلة / الكيلة</span>
        <span class="calc-stat-val">${formatNum(kg * 3, 2)}</span>
        <span class="calc-stat-note">علبة زبدة بوكرسي</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">كأس ماء سفري</span>
        <span class="calc-stat-val">${formatNum(kg * 6, 1)}</span>
        <span class="calc-stat-note">كأسان لكل جيلة</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">بيالة شاي</span>
        <span class="calc-stat-val">${formatNum(kg * 12, 1)}</span>
        <span class="calc-stat-note">12 بيالة لكل كيلو</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">صواني تقديم</span>
        <span class="calc-stat-val">${formatNum(kg / 0.95, 1)}</span>
        <span class="calc-stat-note">2.5 إلى 3 جيلات للصينية</span>
      </div>
      <div class="calc-stat">
        <span class="calc-stat-label">عدد الأشخاص</span>
        <span class="calc-stat-val">${Math.round(kg * 5)}–${Math.round(kg * 6)}</span>
        <span class="calc-stat-note">تقدير المطاعم والولائم</span>
      </div>
    `;
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    // Category index cards
    document.getElementById("categoryIndexGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-cat]");
      if (!btn) return;
      state.category = btn.dataset.pickCat;
      state.onlyFavs = false;
      renderCategoryIndex();
      renderCategoryTabs();
      renderRecipes();
      updateCounters();
      document.getElementById("recipes").scrollIntoView({ behavior: "smooth" });
    });

    // Category tabs
    document.getElementById("categoryTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.category = btn.dataset.cat;
      state.onlyFavs = false;
      renderCategoryIndex();
      renderCategoryTabs();
      renderRecipes();
      updateCounters();
    });

    // Quick tags
    document.getElementById("quickTagsRow").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tag]");
      if (!btn) return;
      const t = btn.dataset.tag;
      state.tag = state.tag === t ? null : t;
      renderQuickTags();
      renderRecipes();
    });

    // Search
    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");
    searchInput.addEventListener("input", () => {
      state.search = searchInput.value;
      searchClear.hidden = !state.search;
      renderRecipes();
    });
    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      state.search = "";
      searchClear.hidden = true;
      searchInput.focus();
      renderRecipes();
    });

    // Keyboard shortcut "/" to focus search
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key === "Escape") {
        if (state.activeRecipeId !== null) closeRecipe();
        else closeShopDrawer();
      }
    });

    // View toggle
    document.getElementById("viewGridBtn").addEventListener("click", () => {
      state.view = "grid";
      document.getElementById("viewGridBtn").classList.add("is-active");
      document.getElementById("viewListBtn").classList.remove("is-active");
      renderRecipes();
    });
    document.getElementById("viewListBtn").addEventListener("click", () => {
      state.view = "list";
      document.getElementById("viewListBtn").classList.add("is-active");
      document.getElementById("viewGridBtn").classList.remove("is-active");
      renderRecipes();
    });

    // Reset filters
    document.getElementById("resetFiltersBtn").addEventListener("click", resetFilters);

    // Nav favorites filter
    document.getElementById("navFavBtn").addEventListener("click", () => {
      state.onlyFavs = !state.onlyFavs;
      renderCategoryTabs();
      renderRecipes();
      updateCounters();
      document.getElementById("recipes").scrollIntoView({ behavior: "smooth" });
    });

    // Recipes grid delegation
    document.getElementById("recipesGrid").addEventListener("click", (e) => {
      const favBtn = e.target.closest("[data-fav]");
      if (favBtn) {
        toggleFavorite(favBtn.dataset.fav);
        return;
      }
      const openBtn = e.target.closest("[data-open]");
      if (openBtn) {
        openRecipe(openBtn.dataset.open);
      }
    });

    // Modal controls
    document.getElementById("modalCloseBtn").addEventListener("click", closeRecipe);
    document.getElementById("recipeModal").addEventListener("click", (e) => {
      if (e.target.id === "recipeModal") closeRecipe();
    });
    document.getElementById("modalFavBtn").addEventListener("click", () => {
      if (state.activeRecipeId !== null) toggleFavorite(state.activeRecipeId);
    });
    document.getElementById("modalCopyBtn").addEventListener("click", () => {
      const recipe = DATA.recipes.find((r) => r.id === state.activeRecipeId);
      if (recipe) copyText(formatRecipeForWhatsapp(recipe), "تم نسخ الوصفة جاهزة للمشاركة على واتساب");
    });
    document.getElementById("modalPrintBtn").addEventListener("click", () => window.print());
    document.getElementById("addAllToShopBtn").addEventListener("click", () => {
      const recipe = DATA.recipes.find((r) => r.id === state.activeRecipeId);
      if (recipe) addRecipeToShop(recipe);
    });
    document.getElementById("modalPrevBtn").addEventListener("click", () => {
      const idx = DATA.recipes.findIndex((r) => r.id === state.activeRecipeId);
      if (idx > 0) openRecipe(DATA.recipes[idx - 1].id);
    });
    document.getElementById("modalNextBtn").addEventListener("click", () => {
      const idx = DATA.recipes.findIndex((r) => r.id === state.activeRecipeId);
      if (idx >= 0 && idx < DATA.recipes.length - 1) openRecipe(DATA.recipes[idx + 1].id);
    });

    // Ingredient checklist persistence
    document.getElementById("modalIngredients").addEventListener("change", (e) => {
      if (e.target.type !== "checkbox" || state.activeRecipeId === null) return;
      const idx = e.target.dataset.ingIdx;
      if (!state.checks[state.activeRecipeId]) state.checks[state.activeRecipeId] = {};
      state.checks[state.activeRecipeId][idx] = e.target.checked;
      saveJson(STORAGE_KEYS.checks, state.checks);
      e.target.closest(".check-item").classList.toggle("is-checked", e.target.checked);
    });

    // Shopping list drawer
    document.getElementById("openShopBtn").addEventListener("click", openShopDrawer);
    document.getElementById("closeShopBtn").addEventListener("click", closeShopDrawer);
    document.getElementById("shopBackdrop").addEventListener("click", closeShopDrawer);

    document.getElementById("shopListBody").addEventListener("click", (e) => {
      const del = e.target.closest("[data-shop-del]");
      if (del) {
        state.shop.splice(Number(del.dataset.shopDel), 1);
        saveJson(STORAGE_KEYS.shop, state.shop);
        updateCounters();
        renderShoppingList();
      }
    });
    document.getElementById("shopListBody").addEventListener("change", (e) => {
      if (e.target.dataset.shopToggle === undefined) return;
      const idx = Number(e.target.dataset.shopToggle);
      state.shop[idx].done = e.target.checked;
      saveJson(STORAGE_KEYS.shop, state.shop);
      updateCounters();
      renderShoppingList();
    });
    document.getElementById("copyShopBtn").addEventListener("click", () => {
      if (state.shop.length === 0) {
        showToast("قائمة المشتريات فارغة");
        return;
      }
      const text = [
        "*قائمة مشتريات — شيف الأحساء*",
        "",
        ...state.shop.map((i) => `${i.done ? "☑" : "☐"} ${i.text} (${i.source})`)
      ].join("\n");
      copyText(text, "تم نسخ قائمة المشتريات لواتساب");
    });
    document.getElementById("clearDoneShopBtn").addEventListener("click", () => {
      state.shop = state.shop.filter((i) => !i.done);
      saveJson(STORAGE_KEYS.shop, state.shop);
      updateCounters();
      renderShoppingList();
      showToast("تم مسح العناصر المنجزة");
    });
    document.getElementById("clearAllShopBtn").addEventListener("click", () => {
      state.shop = [];
      saveJson(STORAGE_KEYS.shop, state.shop);
      updateCounters();
      renderShoppingList();
      showToast("تم مسح قائمة المشتريات");
    });

    // Calculator tabs & inputs
    document.querySelectorAll(".calc-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".calc-tab").forEach((t) => {
          const active = t === tab;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", String(active));
        });
        const target = tab.dataset.calc;
        document.querySelectorAll(".calc-pane").forEach((pane) => {
          pane.hidden = pane.id !== `pane-${target}`;
        });
      });
    });

    ["riceMode", "riceAmount", "riceTexture"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateRiceCalc);
      document.getElementById(id).addEventListener("change", updateRiceCalc);
    });
    ["aseedaType", "dibsUnit", "dibsScale", "dateWeight", "dateAge"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateAseedaCalc);
      document.getElementById(id).addEventListener("change", updateAseedaCalc);
    });
    ["convValue", "convUnit"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateConverter);
      document.getElementById(id).addEventListener("change", updateConverter);
    });
  }

  // ==================== Init ====================
  renderDedication();
  renderCategoryIndex();
  renderCategoryTabs();
  renderQuickTags();
  renderRules();
  renderGlossary();
  renderRecipes();
  updateCounters();
  updateRiceCalc();
  updateAseedaCalc();
  updateConverter();
  bindEvents();
})();
