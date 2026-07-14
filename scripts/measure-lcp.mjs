/*
  LCP 측정 — 첫 화면에서 "가장 큰 것"이 언제 보이는지 잰다.

  LCP(Largest Contentful Paint)는 사용자가 "아, 페이지가 떴다"고 느끼는 시점이다.
  화면에서 가장 큰 요소(보통 제목이나 큰 숫자)가 그려진 순간을 잰다.

  실행:
    npm run build && npx next start -p 3100   # 반드시 프로덕션 빌드로!
    npm run lcp

  ⚠️ 개발 서버(next dev)로 재면 안 된다.
     개발 모드는 압축을 안 하고 소스맵·HMR을 얹어서 실제보다 몇 배 느리게 나온다.

  기준 (Google Core Web Vitals):
    좋음 2.5초 이하 · 개선 필요 4초 이하 · 나쁨 4초 초과
*/

import { chromium } from "playwright";

const urlArg = process.argv.indexOf("--url");
const BASE = urlArg === -1 ? "http://localhost:3100" : process.argv[urlArg + 1];

const runsArg = process.argv.indexOf("--runs");
const RUNS = runsArg === -1 ? 5 : Number(process.argv[runsArg + 1]);

/** 네트워크를 실제 사용자 환경처럼 느리게 만든다 (CDP가 요구하는 이름 그대로) */
const NETWORK = {
  // 빠른 3G 정도 — 사무실 와이파이만 재면 실제 사용자 경험을 놓친다
  slow: {
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
    latency: 150,
  },
  // 제한 없음 (같은 컴퓨터 기준. 가장 좋은 조건)
  fast: { downloadThroughput: -1, uploadThroughput: -1, latency: 0 },
};

async function measure(browser, throttle) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 캐시 없이 처음 들어온 사람 기준으로 잰다
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    ...NETWORK[throttle],
  });

  await page.goto(BASE, { waitUntil: "load" });

  // 브라우저가 직접 알려주는 LCP를 받아온다 (추측하지 않는다)
  const result = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = null;
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          last = entries[entries.length - 1];
        }).observe({ type: "largest-contentful-paint", buffered: true });

        // LCP는 사용자가 상호작용하기 전까지 계속 갱신될 수 있다.
        // 잠시 기다렸다가 마지막 값을 확정한다
        setTimeout(() => {
          const nav = performance.getEntriesByType("navigation")[0];
          const fcp = performance
            .getEntriesByName("first-contentful-paint")[0];

          resolve({
            lcp: last ? Math.round(last.startTime) : null,
            // LCP로 뽑힌 게 정확히 무엇인지 — 이걸 알아야 무엇을 고칠지 안다
            element: last?.element
              ? `${last.element.tagName.toLowerCase()}${last.element.className ? "." + String(last.element.className).split(" ")[0] : ""} "${(last.element.textContent ?? "").trim().slice(0, 28)}"`
              : "(없음)",
            fcp: fcp ? Math.round(fcp.startTime) : null,
            ttfb: nav ? Math.round(nav.responseStart) : null,
            domReady: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
          });
        }, 2500);
      }),
  );

  await context.close();
  return result;
}

/* ── 실행 ── */

const browser = await chromium.launch();
const rows = [];

try {
  for (const throttle of ["fast", "slow"]) {
    const runs = [];
    for (let i = 0; i < RUNS; i += 1) {
      runs.push(await measure(browser, throttle));
    }

    const lcps = runs.map((r) => r.lcp).filter((v) => v !== null).sort((a, b) => a - b);
    const median = lcps[Math.floor(lcps.length / 2)] ?? null;

    rows.push({
      throttle,
      median,
      min: lcps[0] ?? null,
      max: lcps[lcps.length - 1] ?? null,
      ttfb: runs[0].ttfb,
      fcp: runs[0].fcp,
      element: runs[0].element,
    });
  }
} finally {
  await browser.close();
}

/* ── 결과 ── */

const verdict = (ms) =>
  ms === null ? "측정 실패" : ms <= 2500 ? "✅ 좋음" : ms <= 4000 ? "⚠️ 개선 필요" : "❌ 나쁨";

const name = { fast: "제한 없음", slow: "느린 3G (1.6Mbps · 150ms)" };

console.log(`\n대상: ${BASE} · ${RUNS}회 측정 후 중앙값 (캐시 없음)\n`);
console.log("| 네트워크 | LCP (중앙값) | 판정 | 범위 | TTFB | FCP |");
console.log("| --- | --- | --- | --- | --- | --- |");
for (const r of rows) {
  console.log(
    `| ${name[r.throttle]} | ${r.median}ms | ${verdict(r.median)} | ${r.min}~${r.max}ms | ${r.ttfb}ms | ${r.fcp}ms |`,
  );
}
console.log(`\nLCP로 뽑힌 요소: ${rows[0].element}`);
console.log("기준: 2.5초 이하 좋음 · 4초 이하 개선 필요 · 그 이상 나쁨 (Core Web Vitals)");

const worst = rows[rows.length - 1].median;
process.exit(worst !== null && worst > 4000 ? 1 : 0);
