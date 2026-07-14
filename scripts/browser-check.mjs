/*
  브라우저 점검 — 대시보드가 실제로 도는지 눈이 아니라 측정으로 확인한다.

  실행:  npm run check          (개발 서버가 떠 있어야 한다)
         npm run check -- --url http://localhost:3002

  점검 5가지:
    1. KPI 정확도   — 화면의 숫자가 API가 준 값과 같은가
    2. 차트 렌더    — 라인·바·파이가 실제로 그려졌는가 (빈 껍데기가 아닌가)
    3. 필터 반응    — 기간을 바꾸면 7개 요소가 전부 바뀌는가
    4. 모바일 1열   — 좁은 화면에서 카드가 1열로 접히는가
    5. 다크모드 대비 — 어두운 배경에서 색이 묻히지 않는가
*/

import { chromium } from "playwright";

const urlArg = process.argv.indexOf("--url");
const BASE = urlArg === -1 ? "http://localhost:3000" : process.argv[urlArg + 1];

const results = [];

function record(id, name, pass, condition, observed) {
  results.push({ id, name, pass, condition, observed });
}

/* ── 색 대비 계산 (WCAG) ───────────────────────────── */

function toRgb(color) {
  const m = color.match(/\d+(\.\d+)?/g);
  return m ? m.slice(0, 3).map(Number) : null;
}

function luminance([r, g, b]) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/* ── 화면에서 값 읽기 ──────────────────────────────── */

/** KPI 카드 4장의 (이름, 큰 숫자, 증감) 을 화면에서 그대로 긁어온다 */
async function readKpiCards(page) {
  return page.$$eval("section[aria-labelledby='kpi-heading'] article, section[aria-labelledby='kpi-heading'] section", (cards) =>
    cards.map((card) => {
      const ps = card.querySelectorAll("p");
      return {
        label: card.querySelector("h3")?.textContent?.trim() ?? "",
        value: ps[0]?.textContent?.trim() ?? "",
        change: ps[1]?.textContent?.trim().replace(/\s+/g, " ") ?? "",
      };
    }),
  );
}

/** 화면에 그려진 차트의 실제 도형 개수를 센다 */
async function readChartShapes(page) {
  return page.evaluate(() => {
    const q = (sel) => document.querySelectorAll(sel).length;
    return {
      linePaths: q(".recharts-line-curve"),
      lineDots: q(".recharts-line-dot"),
      bars: q(".recharts-bar-rectangle"),
      pieSlices: q(".recharts-pie-sector"),
      containers: q(".recharts-responsive-container"),
      svgs: q(".recharts-surface"),
    };
  });
}

/* ── 본 점검 ──────────────────────────────────────── */

const browser = await chromium.launch();

try {
  /* ============ 1. KPI 정확도 ============ */
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: "networkidle" });

    // API가 준 '정답'을 따로 가져온다
    const api = await page.evaluate(async (base) => {
      const res = await fetch(`${base}/api/dashboard?period=weekly`);
      return res.json();
    }, BASE);

    const expected = api.data.kpis.map((k) => {
      const value =
        k.unit === "KRW"
          ? `₩${Math.round(k.value).toLocaleString("ko-KR")}`
          : k.unit === "percent"
            ? `${k.value.toFixed(1)}%`
            : compactCount(k.value);
      return { label: k.label, value, change: Math.abs(k.changeRate).toFixed(1) };
    });

    const shown = await readKpiCards(page);

    const mismatches = expected.filter((e, i) => {
      const got = shown[i];
      if (!got) return true;
      return (
        got.label !== e.label ||
        !got.value.includes(e.value) ||
        !got.change.includes(e.change)
      );
    });

    record(
      1,
      "KPI 정확도",
      shown.length === 4 && mismatches.length === 0,
      "카드 4장의 이름·숫자·증감률이 /api/dashboard 응답과 100% 일치",
      shown.length === 0
        ? "카드를 못 찾음"
        : mismatches.length === 0
          ? `4/4 일치 — ${expected.map((e) => `${e.label} ${e.value}`).join(", ")}`
          : `불일치 ${mismatches.length}건: ${mismatches.map((m) => m.label).join(", ")}`,
    );

    await page.close();
  }

  /* ============ 2. 차트 렌더 ============ */
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector(".recharts-line-curve", { timeout: 5000 }).catch(() => {});

    const s = await readChartShapes(page);
    const pass = s.linePaths >= 1 && s.bars === 4 && s.pieSlices === 4;

    record(
      2,
      "차트 렌더",
      pass,
      "라인 선 1개 이상 + 막대 정확히 4개(부서) + 파이 조각 정확히 4개(카테고리)",
      `선 ${s.linePaths} · 점 ${s.lineDots} · 막대 ${s.bars} · 조각 ${s.pieSlices} (SVG ${s.svgs}개)`,
    );

    await page.close();
  }

  /* ============ 3. 필터 반응 ============ */
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector(".recharts-line-curve", { timeout: 5000 }).catch(() => {});

    const before = {
      kpis: await readKpiCards(page),
      dots: (await readChartShapes(page)).lineDots,
      insight: await page.locator("text=/전체 매출의/").first().textContent(),
    };

    // 실제로 클릭한다
    await page.getByRole("radio", { name: "분기" }).click();
    await page.waitForFunction(
      (n) => document.querySelectorAll(".recharts-line-dot").length !== n,
      before.dots,
      { timeout: 5000 },
    ).catch(() => {});
    await page.waitForTimeout(400);

    const after = {
      kpis: await readKpiCards(page),
      dots: (await readChartShapes(page)).lineDots,
      insight: await page.locator("text=/전체 매출의/").first().textContent(),
      checked: await page.getByRole("radio", { name: "분기" }).getAttribute("aria-checked"),
    };

    const kpiChanged = before.kpis.filter((b, i) => b.value !== after.kpis[i]?.value).length;
    const dotsChanged = before.dots !== after.dots;
    const insightChanged = before.insight !== after.insight;
    const pass = kpiChanged === 4 && dotsChanged && insightChanged && after.checked === "true";

    record(
      3,
      "필터 반응",
      pass,
      "'분기' 클릭 → KPI 4장 전부 · 라인 점 개수 · 인사이트가 모두 바뀌고, 선택 상태가 반영됨",
      `KPI ${kpiChanged}/4장 변경 · 라인 점 ${before.dots}→${after.dots} · 인사이트 ${insightChanged ? "변경" : "그대로"} · aria-checked=${after.checked}`,
    );

    await page.close();
  }

  /* ============ 4. 모바일 1열 ============ */
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    const cols = await page.evaluate(() => {
      const count = (el) =>
        window.getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;

      // main 안의 모든 그리드를 찾는다 (KPI 그리드 + 차트 행들)
      const grids = [...document.querySelectorAll("main div.grid")];

      return {
        counts: grids.map(count),
        total: grids.length,
        scrollX:
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    // 그리드를 못 찾았으면 검사가 성립하지 않는다 — 빈 배열에 every()는 무조건 참이라 통과처럼 보인다
    const found = cols.total >= 3; // KPI 1 + 라인·인사이트 1 + 바·파이 1
    const allOne = found && cols.counts.every((c) => c === 1);
    const pass = allOne && !cols.scrollX;

    record(
      4,
      "모바일 1열",
      pass,
      "390px 폭에서 그리드 3개(KPI·라인/인사이트·바/파이)가 모두 1열, 가로 스크롤 없음",
      !found
        ? `그리드를 ${cols.total}개만 찾음 — 검사 불가`
        : `그리드 ${cols.total}개 [${cols.counts.join(", ")}]열 · 가로스크롤 ${cols.scrollX ? "있음" : "없음"}`,
    );

    await page.close();
  }

  /* ============ 5. 다크모드 색 대비 ============ */
  {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector(".recharts-line-curve", { timeout: 5000 }).catch(() => {});

    const colors = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const pick = (name) => root.getPropertyValue(name).trim();

      /*
        차트는 body가 아니라 **카드 면 위에** 그려진다.
        그러니 대비도 카드 배경과 재야 한다 — body와 재면 엉뚱한 곳을 검사하게 된다.
        (실제 카드에서 배경색을 읽어온다. 토큰이 바뀌어도 검사는 따라온다)
      */
      const card = document.querySelector("main section.rounded-md");
      const surface = card
        ? getComputedStyle(card).backgroundColor
        : getComputedStyle(document.body).backgroundColor;

      // CSS 변수를 실제 rgb로 바꾸기 위해 임시 요소에 칠해본다
      const probe = document.createElement("div");
      document.body.appendChild(probe);
      const resolve = (v) => {
        probe.style.color = v;
        return getComputedStyle(probe).color;
      };
      const out = {
        canvas: surface,
        page: getComputedStyle(document.body).backgroundColor,
        ink: resolve(pick("--text-ink")),
        muted: resolve(pick("--text-muted")),
        chart1: resolve(pick("--chart-1")),
        chart2: resolve(pick("--chart-2")),
        chart3: resolve(pick("--chart-3")),
        chart4: resolve(pick("--chart-4")),
      };
      probe.remove();
      return out;
    });

    const bg = toRgb(colors.canvas);
    const ratios = {};
    for (const key of ["ink", "muted", "chart1", "chart2", "chart3", "chart4"]) {
      ratios[key] = Number(contrast(toRgb(colors[key]), bg).toFixed(2));
    }

    const isDark = luminance(bg) < 0.2;
    const chartsOk = ["chart1", "chart2", "chart3", "chart4"].every((k) => ratios[k] >= 3);
    const textOk = ratios.ink >= 4.5 && ratios.muted >= 4.5;
    const pass = isDark && chartsOk && textOk;

    // 카드는 바탕보다 밝아야 '떠 있는' 것으로 읽힌다 (라이트/다크 모두)
    const cardLighter = luminance(bg) > luminance(toRgb(colors.page));

    record(
      5,
      "다크모드 색 대비",
      pass && cardLighter,
      "다크에서 카드 면 기준 차트 4색 ≥3:1, 글자 ≥4.5:1 (WCAG) · 카드가 바탕보다 밝음",
      `카드 ${colors.canvas} / 바탕 ${colors.page} (카드가 ${cardLighter ? "더 밝음 ✓" : "더 어두움 ✗"}) · 차트 ${ratios.chart1}/${ratios.chart2}/${ratios.chart3}/${ratios.chart4} · 글자 ${ratios.ink}/${ratios.muted}`,
    );

    await page.close();
  }
} finally {
  await browser.close();
}

/* ── 결과 표 ──────────────────────────────────────── */

function compactCount(v) {
  const a = Math.abs(v);
  const t = (n) => String(Math.round(n * 10) / 10);
  if (a >= 1_000_000) return `${t(v / 1_000_000)}M`;
  if (a >= 1_000) return `${t(v / 1_000)}K`;
  return Math.round(v).toLocaleString("ko-KR");
}

// 한글은 글자 폭이 제각각이라 자리를 맞춰 그리면 표가 어긋난다.
// 마크다운 표로 내보내면 어디에 붙여도 깨지지 않는다.
console.log("\n| # | 항목 | 결과 | PASS 조건 | 실제 측정값 |");
console.log("| --- | --- | --- | --- | --- |");
for (const r of results) {
  console.log(
    `| ${r.id} | ${r.name} | ${r.pass ? "✅ PASS" : "❌ FAIL"} | ${r.condition} | ${r.observed} |`,
  );
}

const failed = results.filter((r) => !r.pass);
console.log(
  `\n${results.length - failed.length}/${results.length} 통과` +
    (failed.length > 0 ? ` — 실패: ${failed.map((f) => f.name).join(", ")}` : " — 전부 통과"),
);

process.exit(failed.length > 0 ? 1 : 0);
