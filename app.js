let priceData = null;
let currentTab = "diapers";
let currentSize = "M";

const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
const presetPanel = document.getElementById("panel-preset");
const customPanel = document.getElementById("panel-custom");
const sizeGroup = document.getElementById("size-group");
const sizePills = document.getElementById("size-pills");
const dailyRange = document.getElementById("daily-range");
const dailyValue = document.getElementById("daily-value");
const dailyUnit = document.getElementById("daily-unit");
const monthlyNeed = document.getElementById("monthly-need");
const yearlyNeed = document.getElementById("yearly-need");
const resultsTbody = document.getElementById("results-tbody");

async function init() {
  try {
    const res = await fetch("prices.json?v=20261207-3", { cache: "no-store" });
    priceData = await res.json();
    document.getElementById("updated-at").textContent = priceData.updatedAt;
    document.getElementById("data-note").textContent = priceData.note;
    setupTabs();
    setupSizePills();
    setupRange();
    setupCustomCalc();
    applyTab("diapers");
  } catch (err) {
    resultsTbody.innerHTML = '<tr><td colspan="7">価格データの読み込みに失敗しました。</td></tr>';
    console.error(err);
  }
}

function setupTabs() {
  tabButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => selectTab(btn));
    btn.addEventListener("keydown", (e) => {
      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabButtons.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabButtons.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        tabButtons[nextIdx].focus();
        selectTab(tabButtons[nextIdx]);
      }
    });
  });

  [presetPanel, customPanel].forEach((panel) => {
    panel.addEventListener("beforematch", () => {
      const targetTab = panel === customPanel ? "custom" : currentTab === "custom" ? "diapers" : currentTab;
      const btn = tabButtons.find((b) => b.dataset.tab === targetTab);
      if (btn) selectTab(btn);
    });
  });
}

function selectTab(selectedBtn) {
  tabButtons.forEach((b) => {
    b.setAttribute("aria-selected", b === selectedBtn ? "true" : "false");
  });
  selectedBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
  applyTab(selectedBtn.dataset.tab, selectedBtn.id);
}

function setupSizePills() {
  sizePills.querySelectorAll(".seg-btn").forEach((pill) => {
    pill.addEventListener("click", () => {
      sizePills.querySelectorAll(".seg-btn").forEach((p) => {
        p.classList.remove("active");
        p.setAttribute("aria-pressed", "false");
      });
      pill.classList.add("active");
      pill.setAttribute("aria-pressed", "true");
      currentSize = pill.dataset.size;
      renderPreset();
    });
  });
}

function syncRangeProgress() {
  if (!CSS.supports("accent-color", "auto")) {
    const min = Number(dailyRange.min);
    const max = Number(dailyRange.max);
    const pct = ((Number(dailyRange.value) - min) / (max - min)) * 100;
    dailyRange.style.setProperty("--progress", `${pct}%`);
  }
}

function setupRange() {
  dailyRange.addEventListener("input", () => {
    dailyValue.textContent = dailyRange.value;
    syncRangeProgress();
    if (currentTab !== "custom") {
      renderPreset();
    }
  });
  syncRangeProgress();
}

function applyTab(tab, tabId = "tab-diapers") {
  currentTab = tab;
  if (tab === "custom") {
    presetPanel.hidden = "until-found";
    presetPanel.removeAttribute("tabindex");
    customPanel.hidden = false;
    customPanel.setAttribute("tabindex", "0");
    updateCustomCalc();
    return;
  }

  customPanel.hidden = "until-found";
  customPanel.removeAttribute("tabindex");
  presetPanel.hidden = false;
  presetPanel.setAttribute("tabindex", "0");
  presetPanel.setAttribute("aria-labelledby", tabId);

  const cat = priceData.categories[tab];
  sizeGroup.style.display = cat.sizes ? "block" : "none";
  dailyRange.min = cat.minDaily;
  dailyRange.max = cat.maxDaily;
  dailyRange.value = cat.defaultDaily;
  dailyValue.textContent = cat.defaultDaily;
  dailyUnit.textContent = cat.unit;
  syncRangeProgress();
  renderPreset();
}

function getMallActionLabel(mall) {
  if (mall === "rakuten") return "楽天で最新価格を見る";
  if (mall === "amazon") return "Amazonで最新価格を見る";
  if (mall === "yahoo") return "Yahoo!で最新価格を見る";
  return "販売店で最新価格を見る";
}

function getMallShortLabel(mall) {
  if (mall === "rakuten") return "楽天で確認";
  if (mall === "amazon") return "Amazonで確認";
  if (mall === "yahoo") return "Yahoo!で確認";
  return "販売店で確認";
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
    resultsTbody.innerHTML = '<tr><td colspan="7">該当するデータがありません。</td></tr>';
    return;
  }

  const best = rows[0];
  const condLabel = cat.sizes
    ? `いまの最安（${currentSize}サイズ・1日${daily}${cat.unit}）`
    : `いまの最安（1日${daily}${cat.unit}）`;
  document.getElementById("best-condition").textContent = condLabel;
  document.getElementById("best-unit-num").textContent = best.unitPrice.toFixed(2);
  document.getElementById("best-unit-suffix").textContent = `円/${cat.unit}`;
  document.getElementById("best-monthly").textContent = `約¥${Math.round(best.unitPrice * monthlyQty).toLocaleString()}`;
  document.getElementById("best-yearly").textContent = `約¥${Math.round(best.unitPrice * yearlyQty).toLocaleString()}`;
  document.getElementById("best-product").textContent = `${best.name} ・ ${best.shop}`;

  const bestCta = document.getElementById("best-cta");
  bestCta.href = best.url;
  bestCta.textContent = getMallActionLabel(best.mall);

  resultsTbody.innerHTML = rows
    .map((r, idx) => {
      const isBest = idx === 0;
      const monthlyCost = Math.round(r.unitPrice * monthlyQty);
      const daysPerPack = Math.max(1, Math.round(r.count / daily));
      const mallLabel = getMallShortLabel(r.mall);

      return `
        <tr class="${isBest ? "is-best" : ""}">
          <th scope="row">
            ${isBest ? '<span class="best-mark">最安</span>' : ""}
            <span class="product-title">${escapeHtml(r.name)}</span>
          </th>
          <td>
            <div class="cell-val">
              ${escapeHtml(r.shop)}
              <span class="sub-meta">${r.checkedAt}確認</span>
            </div>
          </td>
          <td class="num"><div class="cell-val">${r.count.toLocaleString()}${cat.unit}<span class="sub-meta">約${daysPerPack}日分</span></div></td>
          <td class="num"><div class="cell-val">¥${r.netPrice.toLocaleString()}<span class="sub-meta">本体¥${r.price.toLocaleString()} / 還元${r.points}pt</span></div></td>
          <td class="num"><span class="unit-strong">${r.unitPrice.toFixed(2)}円</span></td>
          <td class="num">約¥${monthlyCost.toLocaleString()}</td>
          <td><a class="ext-link" href="${r.url}" target="_blank" rel="noopener noreferrer nofollow">${mallLabel}</a></td>
        </tr>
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
