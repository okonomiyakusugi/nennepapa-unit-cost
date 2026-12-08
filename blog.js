let blogData = null;
let activeCategory = "all";
let activeTag = "";
let searchQuery = "";

const tablistEl = document.getElementById("blog-tablist");
const featuredSlot = document.getElementById("featured-slot");
const feedEl = document.getElementById("article-feed");
const tagCloudEl = document.getElementById("tag-cloud");
const searchInput = document.getElementById("article-search");
const activeFilterBar = document.getElementById("active-filter-bar");
const activeFilterLabel = document.getElementById("active-filter-label");
const clearFilterBtn = document.getElementById("clear-filter-btn");

async function initBlog() {
  try {
    const params = new URLSearchParams(window.location.search);
    activeCategory = params.get("cat") || "all";
    activeTag = params.get("tag") || "";

    const cacheBust = Date.now();
    const [articlesRes, pricesRes] = await Promise.all([
      fetch(`articles.json?t=${cacheBust}`, { cache: "no-store" }),
      fetch(`prices.json?t=${cacheBust}`, { cache: "no-store" })
    ]);

    blogData = await articlesRes.json();
    const pricesData = await pricesRes.json();

    document.getElementById("blog-updated-at").textContent = blogData.updatedAt;
    document.getElementById("total-article-count").textContent = `${blogData.articles.length} ARTICLES`;

    renderTabs();
    renderTagCloud();
    renderToolLivePreview(pricesData);
    setupSearchAndClear();
    renderArticles();
  } catch (err) {
    feedEl.innerHTML = '<p class="post-summary">記事一覧の読み込みに失敗しました。</p>';
    console.error(err);
  }
}

function renderTabs() {
  tablistEl.innerHTML = blogData.categories
    .map((cat) => {
      const selected = cat.id === activeCategory;
      return `<button type="button" class="tab-btn" id="blog-tab-${cat.id}" role="tab" aria-selected="${selected}" data-cat="${cat.id}">${escapeHtml(cat.label)}</button>`;
    })
    .join("");

  const tabs = Array.from(tablistEl.querySelectorAll('[role="tab"]'));
  tabs.forEach((btn, idx) => {
    btn.addEventListener("click", () => selectCategory(btn.dataset.cat));
    btn.addEventListener("keydown", (e) => {
      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        tabs[nextIdx].focus();
        selectCategory(tabs[nextIdx].dataset.cat);
      }
    });
  });
}

function selectCategory(catId) {
  activeCategory = catId;
  const tabs = Array.from(tablistEl.querySelectorAll('[role="tab"]'));
  tabs.forEach((btn) => {
    const isSel = btn.dataset.cat === catId;
    btn.setAttribute("aria-selected", isSel ? "true" : "false");
    if (isSel) {
      btn.scrollIntoView({ block: "nearest", inline: "nearest" });
      document.getElementById("blog-feed-region").setAttribute("aria-labelledby", btn.id);
    }
  });
  renderArticles();
}

function renderTagCloud() {
  const counts = new Map();
  blogData.articles.forEach((art) => {
    art.tags.forEach((t) => {
      counts.set(t, (counts.get(t) || 0) + 1);
    });
  });

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  tagCloudEl.innerHTML = sorted
    .map(([tag, count]) => {
      const isActive = tag === activeTag;
      return `<button type="button" class="tag-chip ${isActive ? "active" : ""}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)} (${count})</button>`;
    })
    .join("");

  tagCloudEl.querySelectorAll(".tag-chip").forEach((btn) => {
    btn.addEventListener("click", () => toggleTag(btn.dataset.tag));
  });
}

function toggleTag(tag) {
  activeTag = activeTag === tag ? "" : tag;
  renderTagCloud();
  renderArticles();
}

function setupSearchAndClear() {
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderArticles();
  });

  clearFilterBtn.addEventListener("click", () => {
    activeTag = "";
    searchQuery = "";
    searchInput.value = "";
    activeCategory = "all";
    renderTagCloud();
    selectCategory("all");
  });
}

function updateActiveFilterBar(filteredCount) {
  const parts = [];
  if (activeTag) parts.push(`タグ: #${activeTag}`);
  if (searchQuery) parts.push(`検索: "${searchQuery}"`);

  if (parts.length > 0) {
    activeFilterLabel.textContent = `${parts.join(" / ")}（${filteredCount}件）`;
    activeFilterBar.classList.add("visible");
  } else {
    activeFilterBar.classList.remove("visible");
  }
}

function renderArticles() {
  const filtered = blogData.articles.filter((art) => {
    if (activeCategory !== "all" && art.category !== activeCategory) return false;
    if (activeTag && !art.tags.includes(activeTag)) return false;
    if (searchQuery) {
      const haystack = `${art.title} ${art.summary} ${art.categoryLabel} ${art.sourceBadge} ${art.tags.join(" ")}`.toLowerCase();
      if (!haystack.includes(searchQuery)) return false;
    }
    return true;
  });

  updateActiveFilterBar(filtered.length);

  if (filtered.length === 0) {
    featuredSlot.innerHTML = "";
    feedEl.innerHTML = '<div class="surface-card"><p class="post-summary">条件に一致する記事がありません。「解除」からすべての記事へ戻れます。</p></div>';
    return;
  }

  const showFeatured = activeCategory === "all" && !activeTag && !searchQuery;
  const featured = showFeatured ? filtered.find((a) => a.featured) : null;
  const rest = featured ? filtered.filter((a) => a.id !== featured.id) : filtered;

  if (featured) {
    const featuredThumb = featured.image
      ? `<a class="featured-thumb" href="${featured.url}"><img src="${featured.image}" alt="${escapeHtml(featured.imageAlt || featured.title)}" width="1200" height="675" fetchpriority="high" decoding="async" /></a>`
      : "";
    featuredSlot.innerHTML = `
      <article class="featured-card${featured.image ? " has-thumb" : ""}">
        ${featuredThumb}
        <div class="featured-body">
          <div class="card-badges-row">
            <span class="lime-pill">注目研究</span>
            <span class="source-badge">${escapeHtml(featured.sourceBadge)}</span>
            <span class="source-badge">${escapeHtml(featured.categoryLabel)}</span>
          </div>
          <h2 class="featured-title"><a href="${featured.url}">${escapeHtml(featured.title)}</a></h2>
          <p class="post-summary">${escapeHtml(featured.summary)}</p>
          <div class="tag-row">
            ${featured.tags.map((t) => `<button type="button" class="tag-chip ${t === activeTag ? "active" : ""}" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join("")}
          </div>
          <div class="post-meta-line" style="margin-top:0.25rem;">
            <span>${featured.date} · 約${featured.readMinutes}分</span>
            <a class="obsidian-cta" href="${featured.url}">記事を読む →</a>
          </div>
        </div>
      </article>
    `;
  } else {
    featuredSlot.innerHTML = "";
  }

  feedEl.innerHTML = rest
    .map((art) => {
      const cardThumb = art.image
        ? `<a class="card-thumb" href="${art.url}"><img src="${art.image}" alt="${escapeHtml(art.imageAlt || art.title)}" width="1200" height="675" loading="lazy" decoding="async" /></a>`
        : "";
      return `
      <article class="post-card">
        <div class="post-card-top">
          ${cardThumb}
          <div class="card-badges-row">
            <span class="source-badge">${escapeHtml(art.categoryLabel)}</span>
            <span class="source-badge">${escapeHtml(art.sourceBadge)}</span>
          </div>
          <h3 class="post-title"><a href="${art.url}">${escapeHtml(art.title)}</a></h3>
          <p class="post-summary">${escapeHtml(art.summary)}</p>
        </div>
        <div class="post-foot">
          <div class="tag-row">
            ${art.tags.map((t) => `<button type="button" class="tag-chip ${t === activeTag ? "active" : ""}" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join("")}
          </div>
          <div class="post-meta-line">
            <span>${art.date} · 約${art.readMinutes}分</span>
            <a class="row-link-btn" href="${art.url}">読む →</a>
          </div>
        </div>
      </article>
    `;
    })
    .join("");

  [featuredSlot, feedEl].forEach((container) => {
    container.querySelectorAll(".tag-chip").forEach((btn) => {
      btn.addEventListener("click", () => toggleTag(btn.dataset.tag));
    });
  });
}

function getCategoryBestUnit(pricesData, catKey, sizeKey) {
  const cat = pricesData.categories[catKey];
  if (!cat) return null;
  let minUnit = Infinity;
  cat.items.forEach((item) => {
    const offers = cat.sizes ? (item.variants[sizeKey] && item.variants[sizeKey].offers) || [] : item.offers;
    const baseCount = cat.sizes ? (item.variants[sizeKey] && item.variants[sizeKey].count) || 1 : item.count;
    offers.forEach((offer) => {
      const count = offer.customCount || baseCount;
      const net = Math.max(0, offer.price + offer.shipping - offer.points);
      const u = net / count;
      if (u < minUnit) minUnit = u;
    });
  });
  return minUnit === Infinity ? null : minUnit;
}

function renderToolLivePreview(pricesData) {
  const el = document.getElementById("tool-live-preview");
  const diaperM = getCategoryBestUnit(pricesData, "diapers", "M");
  const wipes = getCategoryBestUnit(pricesData, "wipes");
  const daily = getCategoryBestUnit(pricesData, "daily");

  const rows = [
    { label: "おむつ（M最安）", val: diaperM !== null ? `${diaperM.toFixed(2)}円/枚` : "-" },
    { label: "おしり・手口ふき", val: wipes !== null ? `${wipes.toFixed(2)}円/枚` : "-" },
    { label: "ベビーソープ最安", val: daily !== null ? `${daily.toFixed(2)}円/ml` : "-" }
  ];

  el.innerHTML = rows
    .map((r) => `<div class="tool-preview-row"><span>${r.label}</span><span class="tool-preview-val">${r.val}</span></div>`)
    .join("");
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

initBlog();
