let priceData = null;
let historyData = null;
let affiliateData = null;
let currentTab = "diapers";
let currentSize = "M";

const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
const sideNavButtons = Array.from(document.querySelectorAll("[data-sync-tab]"));
const presetPanel = document.getElementById("panel-preset");
const customPanel = document.getElementById("panel-custom");
const sizeGroup = document.getElementById("size-group");
const sizeSlider = document.getElementById("size-slider");
const sizeButtons = Array.from(document.querySelectorAll(".seg-btn"));
const dailyRange = document.getElementById("daily-range");
const dailyValue = document.getElementById("daily-value");
const dailyUnit = document.getElementById("daily-unit");
const monthlyNeed = document.getElementById("monthly-need");
const yearlyNeed = document.getElementById("yearly-need");
const resultsTbody = document.getElementById("results-tbody");
const priceBars = document.getElementById("price-bars");
const sidebar = document.getElementById("workspace-sidebar");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");

async function init() {
  try {
    const cacheBust = Date.now();
    const [pRes, hRes, aRes] = await Promise.all([
      fetch(`../prices.json?t=${cacheBust}`, { cache: "no-store" }),
      fetch(`../history.json?t=${cacheBust}`, { cache: "no-store" }),
      fetch(`../affiliate.json?t=${cacheBust}`, { cache: "no-store" }).catch(() => null)
    ]);
    priceData = await pRes.json();
    historyData = await hRes.json();
    if (aRes && aRes.ok) {
      affiliateData = await aRes.json().catch(() => null);
    }

    document.getElementById("updated-at").textContent = priceData.updatedAt;
    document.getElementById("data-note").textContent = priceData.note;
    updateSidebarCounts();
    setupTabs();
    setupSidebar();
    setupSizeSegmented();
    setupRange();
    setupCustomCalc();

    const params = new URLSearchParams(window.location.search);
    const reqCat = params.get("cat");
    const initialCat = reqCat && (reqCat === "custom" || priceData.categories[reqCat]) ? reqCat : "diapers";
    const initialTabBtn = document.getElementById(`tab-${initialCat}`);
    if (initialTabBtn) {
      selectTab(initialTabBtn);
    } else {
      applyTab("diapers", "tab-diapers");
    }
  } catch (err) {
    resultsTbody.innerHTML = '<tr><td colspan="7">価格データの読み込みに失敗しました。</td></tr>';
    console.error(err);
  }
}

function updateSidebarCounts() {
  const cats = priceData.categories;
  const countDiaperM = cats.diapers.items.reduce((acc, it) => acc + ((it.variants.M && it.variants.M.offers.length) || 0), 0);
  const countWipes = cats.wipes.items.reduce((acc, it) => acc + it.offers.length, 0);
  const countTissues = cats.tissues.items.reduce((acc, it) => acc + it.offers.length, 0);
  const countDaily = cats.daily ? cats.daily.items.reduce((acc, it) => acc + it.offers.length, 0) : 0;

  document.getElementById("badge-diapers").textContent = countDiaperM;
  document.getElementById("badge-wipes").textContent = countWipes;
  document.getElementById("badge-tissues").textContent = countTissues;
  const dailyBadge = document.getElementById("badge-daily");
  if (dailyBadge) dailyBadge.textContent = countDaily;
}

function setupSidebar() {
  const openBtn = document.getElementById("open-sidebar-btn");
  const closeBtn = document.getElementById("close-sidebar-btn");
  if (openBtn) openBtn.addEventListener("click", () => toggleSidebar(true));
  if (closeBtn) closeBtn.addEventListener("click", () => toggleSidebar(false));
  if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", () => toggleSidebar(false));

  sideNavButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetBtn = document.getElementById(`tab-${btn.dataset.syncTab}`);
      if (targetBtn) selectTab(targetBtn);
      toggleSidebar(false);
    });
  });

  const quickCustomBtn = document.getElementById("quick-custom-btn");
  if (quickCustomBtn) {
    quickCustomBtn.addEventListener("click", () => {
      selectTab(document.getElementById("tab-custom"));
    });
  }
}

function toggleSidebar(open) {
  if (!sidebar || !sidebarBackdrop) return;
  sidebar.classList.toggle("open", open);
  sidebarBackdrop.classList.toggle("open", open);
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
  sideNavButtons.forEach((sb) => {
    sb.classList.toggle("active", sb.dataset.syncTab === selectedBtn.dataset.tab);
  });
  selectedBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
  applyTab(selectedBtn.dataset.tab, selectedBtn.id);
}

function setupSizeSegmented() {
  sizeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      sizeButtons.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
      currentSize = btn.dataset.size;
      const idx = Number(btn.dataset.idx) || 0;
      if (sizeSlider) {
        sizeSlider.style.transform = `translateX(${idx * 100}%)`;
      }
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
  const pageTitle = document.getElementById("page-title");

  if (tab === "custom") {
    pageTitle.textContent = "手入力で単価計算";
    sizeGroup.style.display = "none";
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
  pageTitle.textContent = `${cat.label}の実質単価`;
  sizeGroup.style.display = cat.sizes ? "grid" : "none";
  dailyRange.min = cat.minDaily;
  dailyRange.max = cat.maxDaily;
  dailyRange.value = cat.defaultDaily;
  dailyValue.textContent = cat.defaultDaily;
  dailyUnit.textContent = cat.unit;
  syncRangeProgress();
  renderPreset();
}

function isAffiliateEnabled(mall) {
  const cfg = affiliateData && affiliateData.malls && affiliateData.malls[mall];
  return Boolean(cfg && cfg.enabled && cfg.a_id);
}

function buildOutboundUrl(url, mall) {
  if (!isAffiliateEnabled(mall)) return url;
  const cfg = affiliateData.malls[mall];
  return `https://af.moshimo.com/af/c/click?a_id=${encodeURIComponent(cfg.a_id)}&p_id=${encodeURIComponent(cfg.p_id)}&pc_id=${encodeURIComponent(cfg.pc_id)}&pl_id=${encodeURIComponent(cfg.pl_id)}&url=${encodeURIComponent(url)}`;
}

function getMallActionLabel(mall) {
  if (mall === "rakuten") return "楽天で最新価格を見る →";
  if (mall === "amazon") return "Amazonで最新価格を見る →";
  if (mall === "yahoo") return "Yahoo!で最新価格を見る →";
  return "販売店で最新価格を見る →";
}

function getMallShortLabel(mall) {
  if (mall === "rakuten") return "楽天で確認";
  if (mall === "amazon") return "Amazonで確認";
  if (mall === "yahoo") return "Yahoo!で確認";
  return "販売店で確認";
}

function getShortItemLabel(name) {
  if (name.includes("Genki!") && name.includes("3個")) return "Genki! 3個";
  if (name.includes("Genki!") && name.includes("大容量")) return "Genki! 大容量";
  if (name.includes("マミーポコ")) return "マミーポコ 3個";
  if (name.includes("あんしんGenki")) return "あんしんGenki!";
  if (name.includes("水99.9")) return "水99.9 20個";
  if (name.includes("スマートエール")) return "スマートエール 90";
  if (name.includes("ハロー") && name.includes("4個")) return "ハロー 4個";
  if (name.includes("ハロー") && name.includes("100個")) return "ハロー 100個";
  if (name.includes("シャンプー")) return "シャンプー 235ml";
  if (name.includes("ボディウォッシュ")) return "ウォッシュ 235ml";
  if (name.includes("オイル")) return "オイル 120ml";
  return name.replace(/（[^）]+）/g, "").slice(0, 12);
}

function getShortShopName(shop) {
  if (shop.startsWith("楽天市場")) return "楽天";
  if (shop.startsWith("Amazon")) return "Amazon";
  if (shop.startsWith("Yahoo!")) return "Yahoo!";
  if (shop.startsWith("ヨドバシ")) return "ヨドバシ";
  return shop;
}

function renderHistoryPanel(currentBestUnit) {
  const histKey = currentTab === "diapers" ? `diapers-${currentSize}` : currentTab;
  const track = historyData && historyData.tracks && historyData.tracks[histKey];
  const panel = document.getElementById("history-panel");
  const signalEl = document.getElementById("buy-signal");
  const statsEl = document.getElementById("history-stats");
  const titleEl = document.getElementById("history-title");
  const sparkWrap = document.getElementById("sparkline-wrap");

  if (!track || !track.series || track.series.length === 0) {
    panel.style.display = "none";
    return;
  }

  panel.style.display = "flex";
  titleEl.textContent = track.label;

  const prices = track.series.map((p) => p.unitPrice);
  const histMin = Math.min(...prices);
  const histMax = Math.max(...prices);
  const histAvg = prices.reduce((a, b) => a + b, 0) / prices.length;

  signalEl.classList.remove("buy-signal-best", "buy-signal-ok", "buy-signal-wait");
  if (currentBestUnit <= histMin * 1.02) {
    signalEl.textContent = "◎ 過去最安圏（いま買い時）";
    signalEl.classList.add("buy-signal-best");
  } else if (currentBestUnit <= histAvg) {
    signalEl.textContent = "○ 平均以下";
    signalEl.classList.add("buy-signal-ok");
  } else {
    signalEl.textContent = "△ やや高め（セール待ち）";
    signalEl.classList.add("buy-signal-wait");
  }

  const fmt = (n) => (n < 1 ? n.toFixed(3) : n.toFixed(2));
  statsEl.textContent = `記録最安 ${fmt(histMin)}${track.unit} / 平均 ${fmt(histAvg)}${track.unit} / 最高 ${fmt(histMax)}${track.unit}（${track.series.length}時点）`;

  const w = 220;
  const h = 52;
  const padX = 12;
  const padY = 10;
  const spanY = Math.max(0.001, histMax - histMin);
  const n = track.series.length;

  const pts = track.series.map((pt, i) => {
    const x = n === 1 ? w / 2 : padX + (i / (n - 1)) * (w - padX * 2);
    const y = histMax === histMin ? h / 2 : padY + (1 - (pt.unitPrice - histMin) / spanY) * (h - padY * 2);
    return { x, y, ...pt };
  });

  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = pts[0];
  const last = pts[pts.length - 1];

  sparkWrap.innerHTML = `
    <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(track.label)}の推移グラフ">
      <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#DCE2E9" stroke-width="1" stroke-dasharray="2 2" />
      <polyline fill="none" stroke="#1C1E21" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />
      ${pts.map((p, idx) => {
        const isMin = p.unitPrice === histMin;
        const fill = isMin ? "#C7F267" : "#FFFFFF";
        const stroke = "#1C1E21";
        return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${idx === pts.length - 1 ? 4 : 3}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"><title>${p.date}: ${fmt(p.unitPrice)}${track.unit} (${escapeHtml(p.note)})</title></circle>`;
      }).join("")}
    </svg>
    <div class="history-stats" style="display:flex;flex-direction:column;gap:2px;font-size:0.6875rem;">
      <span>開始 ${first.date}: ${fmt(first.unitPrice)}</span>
      <span>最新 ${last.date}: ${fmt(last.unitPrice)}</span>
    </div>
  `;
}

function renderPreset() {
  const cat = priceData.categories[currentTab];
  const daily = Number(dailyRange.value);
  const monthlyQty = daily * 30;
  const yearlyQty = daily * 365;

  monthlyNeed.textContent = `月 約${monthlyQty.toLocaleString()}${cat.unit}`;
  yearlyNeed.textContent = `年 約${yearlyQty.toLocaleString()}${cat.unit}`;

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
    priceBars.innerHTML = "";
    return;
  }

  const best = rows[0];
  const worst = rows[rows.length - 1];
  const bestDays = Math.max(1, Math.round(best.count / daily));
  const condLabel = cat.sizes
    ? `${currentSize}サイズ · 1日${daily}${cat.unit}`
    : `1日${daily}${cat.unit}`;

  document.getElementById("best-condition").textContent = condLabel;
  document.getElementById("best-unit-num").textContent = best.unitPrice.toFixed(2);
  document.getElementById("best-unit-suffix").textContent = `円/${cat.unit}`;
  document.getElementById("best-monthly").textContent = `約¥${Math.round(best.unitPrice * monthlyQty).toLocaleString()}`;
  document.getElementById("best-yearly").textContent = `約¥${Math.round(best.unitPrice * yearlyQty).toLocaleString()}`;
  document.getElementById("best-days").textContent = `約${bestDays}日分（${best.count.toLocaleString()}${cat.unit}）`;
  document.getElementById("best-product").textContent = `${best.name} · ${best.shop}`;
  document.getElementById("row-count-label").textContent = `${rows.length}件を比較中`;

  if (rows.length > 1 && worst.unitPrice > best.unitPrice) {
    const pctSave = Math.round(((worst.unitPrice - best.unitPrice) / worst.unitPrice) * 100);
    const monthlyDiff = Math.round((worst.unitPrice - best.unitPrice) * monthlyQty);
    const yearlyDiff = Math.round((worst.unitPrice - best.unitPrice) * yearlyQty);
    document.getElementById("savings-pct").textContent = `最安 -${pctSave}%`;
    document.getElementById("savings-diff").textContent = `最高値と月¥${monthlyDiff.toLocaleString()}差`;
    document.getElementById("insight-text").textContent =
      `最安（${best.unitPrice.toFixed(2)}円）と最高値（${worst.unitPrice.toFixed(2)}円）で年間 約¥${yearlyDiff.toLocaleString()} の差。送料・還元込みの実質価格で比較しています。`;
  } else {
    document.getElementById("savings-pct").textContent = "最安モデル";
    document.getElementById("savings-diff").textContent = "単一データ";
    document.getElementById("insight-text").textContent =
      "送料込み・ポイント還元後の実質単価で比較しています。";
  }

  const bestCta = document.getElementById("best-cta");
  bestCta.href = buildOutboundUrl(best.url, best.mall);
  bestCta.rel = isAffiliateEnabled(best.mall) ? "sponsored noopener noreferrer" : "noopener noreferrer nofollow";
  bestCta.textContent = getMallActionLabel(best.mall);

  renderHistoryPanel(best.unitPrice);

  const maxUnit = Math.max(...rows.map((r) => r.unitPrice), 0.01);
  priceBars.innerHTML = rows
    .map((r, idx) => {
      const pct = Math.max(22, Math.round((r.unitPrice / maxUnit) * 100));
      const cls = idx === 0 ? "is-best" : idx === 1 ? "is-second" : "";
      const shortBrand = getShortItemLabel(r.name);
      const shortShop = getShortShopName(r.shop);
      return `
        <div class="bar-item ${cls}" data-bar-idx="${idx}" role="button" tabindex="0" title="${escapeHtml(r.name)} (${escapeHtml(r.shop)})">
          <span class="bar-label">
            <span class="mall-dot ${r.mall}"></span>
            <span class="bar-label-text">${escapeHtml(shortBrand)} · ${escapeHtml(shortShop)}</span>
          </span>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%;"></div>
          </div>
          <span class="bar-val">${r.unitPrice.toFixed(2)}円</span>
        </div>
      `;
    })
    .join("");

  resultsTbody.innerHTML = rows
    .map((r, idx) => {
      const isBest = idx === 0;
      const monthlyCost = Math.round(r.unitPrice * monthlyQty);
      const daysPerPack = Math.max(1, Math.round(r.count / daily));
      const mallLabel = getMallShortLabel(r.mall);
      const outUrl = buildOutboundUrl(r.url, r.mall);
      const outRel = isAffiliateEnabled(r.mall) ? "sponsored noopener noreferrer" : "noopener noreferrer nofollow";

      return `
        <tr class="${isBest ? "is-best" : ""}" data-row-idx="${idx}">
          <th scope="row">
            ${isBest ? '<span class="lime-pill" style="margin-bottom:0.25rem;">最安 1位</span>' : ""}
            <span class="product-title">${escapeHtml(r.name)}</span>
          </th>
          <td>
            <div class="cell-val">
              <span class="mall-dot ${r.mall}" style="margin-right:0.35rem;"></span>${escapeHtml(r.shop)}
              <span class="sub-meta">${r.checkedAt}確認</span>
            </div>
          </td>
          <td class="num"><div class="cell-val">${r.count.toLocaleString()}${cat.unit}<span class="sub-meta">約${daysPerPack}日分</span></div></td>
          <td class="num"><div class="cell-val">¥${r.netPrice.toLocaleString()}<span class="sub-meta">本体¥${r.price.toLocaleString()} / 送料¥${r.shipping.toLocaleString()} / 還元${r.points}pt</span></div></td>
          <td class="num"><span class="unit-strong">${r.unitPrice.toFixed(2)}円</span></td>
          <td class="num">約¥${monthlyCost.toLocaleString()}</td>
          <td><a class="row-link-btn" href="${outUrl}" target="_blank" rel="${outRel}">${mallLabel}</a></td>
        </tr>
      `;
    })
    .join("");

  priceBars.querySelectorAll(".bar-item").forEach((bar) => {
    const jump = () => {
      const row = resultsTbody.querySelector(`tr[data-row-idx="${bar.dataset.barIdx}"]`);
      if (!row) return;
      row.scrollIntoView({ behavior: "smooth", block: "nearest" });
      row.classList.add("is-flash");
      setTimeout(() => row.classList.remove("is-flash"), 900);
    };
    bar.addEventListener("click", jump);
    bar.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        jump();
      }
    });
  });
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
