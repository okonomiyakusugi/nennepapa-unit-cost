let priceData = null;
let currentTab = "diapers";
let currentSize = "M";

const tabButtons = document.querySelectorAll(".tab-btn");
const presetPanel = document.getElementById("preset-panel");
const customPanel = document.getElementById("custom-panel");
const sizeGroup = document.getElementById("size-group");
const sizePills = document.getElementById("size-pills");
const dailyRange = document.getElementById("daily-range");
const dailyValue = document.getElementById("daily-value");
const dailyUnit = document.getElementById("daily-unit");
const monthlyNeed = document.getElementById("monthly-need");
const yearlyNeed = document.getElementById("yearly-need");
const resultsList = document.getElementById("results-list");

async function init() {
  try {
    const res = await fetch("prices.json", { cache: "no-store" });
    priceData = await res.json();
    document.getElementById("updated-at").textContent = priceData.updatedAt;
    document.getElementById("data-note").textContent = priceData.note;
    setupTabs();
    setupSizePills();
    setupRange();
    setupCustomCalc();
    applyTab("diapers");
  } catch (err) {
    resultsList.innerHTML = "<p>価格データの読み込みに失敗しました。</p>";
    console.error(err);
  }
}

function setupTabs() {
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabButtons.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      applyTab(btn.dataset.tab);
    });
  });
}

function setupSizePills() {
  sizePills.querySelectorAll(".pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      sizePills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      currentSize = pill.dataset.size;
      renderPreset();
    });
  });
}

function setupRange() {
  dailyRange.addEventListener("input", () => {
    dailyValue.textContent = dailyRange.value;
    if (currentTab !== "custom") {
      renderPreset();
    }
  });
}

function applyTab(tab) {
  currentTab = tab;
  if (tab === "custom") {
    presetPanel.classList.add("hidden");
    customPanel.classList.remove("hidden");
    updateCustomCalc();
    return;
  }

  presetPanel.classList.remove("hidden");
  customPanel.classList.add("hidden");

  const cat = priceData.categories[tab];
  sizeGroup.style.display = cat.sizes ? "block" : "none";
  dailyRange.min = cat.minDaily;
  dailyRange.max = cat.maxDaily;
  dailyRange.value = cat.defaultDaily;
  dailyValue.textContent = cat.defaultDaily;
  dailyUnit.textContent = cat.unit;
  renderPreset();
}

function renderPreset() {
  const cat = priceData.categories[currentTab];
  const daily = Number(dailyRange.value);
  const monthlyQty = daily * 30;
  const yearlyQty = daily * 365;

  monthlyNeed.textContent = `月間 約${monthlyQty.toLocaleString()}${cat.unit}`;
  yearlyNeed.textContent = `年間 約${yearlyQty.toLocaleString()}${cat.unit}`;

  const rows = [];
  cat.items.forEach((item) => {
    let baseCount = item.count;
    let offers = item.offers;
    let displayName = item.name;

    if (cat.sizes) {
      const variant = item.variants[currentSize];
      if (!variant) return;
      baseCount = variant.count;
      offers = variant.offers;
      displayName = `${item.name}（${currentSize}）`;
    }

    offers.forEach((offer) => {
      const count = offer.customCount || baseCount;
      const netPrice = Math.max(0, offer.price + offer.shipping - offer.points);
      const unitPrice = netPrice / count;
      rows.push({
        name: displayName,
        shop: offer.shop,
        mall: offer.mall,
        price: offer.price,
        shipping: offer.shipping,
        points: offer.points,
        count,
        netPrice,
        unitPrice,
        checkedAt: offer.checkedAt,
        url: offer.url
      });
    });
  });

  rows.sort((a, b) => a.unitPrice - b.unitPrice);

  if (rows.length === 0) {
    resultsList.innerHTML = "<p>該当するデータがありません。</p>";
    return;
  }

  const best = rows[0];
  document.getElementById("best-unit").textContent = `${best.unitPrice.toFixed(2)}円 / ${cat.unit}`;
  document.getElementById("best-monthly").textContent = `約${Math.round(best.unitPrice * monthlyQty).toLocaleString()}円`;
  document.getElementById("best-yearly").textContent = `約${Math.round(best.unitPrice * yearlyQty).toLocaleString()}円`;

  resultsList.innerHTML = rows
    .map((r, idx) => {
      const isBest = idx === 0;
      const monthlyCost = Math.round(r.unitPrice * monthlyQty);
      const daysPerPack = Math.max(1, Math.round(r.count / daily));
      const mallLabel =
        r.mall === "rakuten" ? "楽天で確認" :
        r.mall === "amazon" ? "Amazonで確認" :
        r.mall === "yahoo" ? "Yahoo!で確認" : "ショップで確認";

      return `
        <article class="result-row ${isBest ? "is-best" : ""}">
          <div class="result-main">
            <div>
              <span class="rank-badge">${isBest ? "最安 1位" : `${idx + 1}位`}</span>
              <span class="product-name">${escapeHtml(r.name)}</span>
            </div>
            <div class="shop-meta">
              ${escapeHtml(r.shop)} ｜ ${r.count.toLocaleString()}${cat.unit}（約${daysPerPack}日分）<br />
              価格 ¥${r.price.toLocaleString()} / 送料 ¥${r.shipping.toLocaleString()} / 還元 ${r.points.toLocaleString()}pt → 実質 <strong>¥${r.netPrice.toLocaleString()}</strong>（${r.checkedAt}確認）
            </div>
          </div>
          <div class="result-metrics">
            <div class="unit-price">${r.unitPrice.toFixed(2)}円<span style="font-size:0.8rem;font-weight:500;">/${cat.unit}</span></div>
            <div class="monthly-est">月額目安: 約¥${monthlyCost.toLocaleString()}</div>
          </div>
          <div>
            <a class="shop-btn ${r.mall}" href="${r.url}" target="_blank" rel="noopener noreferrer nofollow">${mallLabel}</a>
          </div>
        </article>
      `;
    })
    .join("");
}

function setupCustomCalc() {
  ["c-price", "c-shipping", "c-points", "c-count", "c-daily"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateCustomCalc);
  });
}

function updateCustomCalc() {
  const price = Math.max(0, Number(document.getElementById("c-price").value) || 0);
  const shipping = Math.max(0, Number(document.getElementById("c-shipping").value) || 0);
  const points = Math.max(0, Number(document.getElementById("c-points").value) || 0);
  const count = Math.max(1, Number(document.getElementById("c-count").value) || 1);
  const daily = Math.max(1, Number(document.getElementById("c-daily").value) || 1);

  const net = Math.max(0, price + shipping - points);
  const unit = net / count;
  const monthly = Math.round(unit * daily * 30);

  document.getElementById("c-net").textContent = `¥${net.toLocaleString()}`;
  document.getElementById("c-unit").textContent = `${unit.toFixed(2)}円`;
  document.getElementById("c-monthly").textContent = `約¥${monthly.toLocaleString()}`;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

init();
