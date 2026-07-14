// lib/supabase-browser.ts
// 브라우저용 Supabase 클라이언트. **오직 실시간 '변경 신호'를 듣기 위해서만** 쓴다.
//
// ── 이 파일이 할 수 있는 일과 없는 일 ──────────────────────────
// ✅ dashboard_changes 구독 — "뭔가 바뀌었다"는 시각 하나를 받는다
// ❌ dashboard_metrics 조회 — RLS로 잠겨 있어 **0행**이 온다. 시도하지 마라
//
// 매출 데이터는 언제나 /api/dashboard 를 통해서만 받는다.
// 브라우저가 DB에서 숫자를 직접 읽기 시작하면 Mock ↔ Supabase 교체가 불가능해진다.
// (CLAUDE.md §4-1, §4-2)
//
// ── 여기 쓰이는 anon 키는 공개돼도 되는 값이다 ─────────────────
// service_role 과 헷갈리지 마라. anon 키로 할 수 있는 일은 RLS가 허용한 범위뿐이고,
// 우리는 '신호 테이블 읽기' 하나만 열어놨다. 매출은 못 읽는다.
// 🚨 service_role 키는 절대 이 파일에 오면 안 된다. (lib/supabase-server.ts 전용)

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** 한 번 만든 클라이언트를 재사용한다. 매번 만들면 WebSocket이 쌓인다 */
let cached: SupabaseClient | null = null;

/**
 * 신호 구독용 클라이언트.
 *
 * 키가 없으면 **에러를 던지지 않고 null을 준다.** Mock 모드(DATA_SOURCE=mock)에서는
 * Supabase가 아예 없는 게 정상이고, 그때 화면이 죽으면 안 되기 때문이다.
 * 부르는 쪽은 null이면 실시간 갱신을 조용히 끄면 된다.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  cached = createClient(url, anonKey, {
    auth: {
      // 로그인 기능이 없으므로 세션을 저장하거나 갱신할 이유가 없다
      persistSession: false,
      autoRefreshToken: false,
    },
    realtime: {
      // 신호는 1초에 한 번이면 충분하다. 기본값(10)은 채팅용이라 과하다
      params: { eventsPerSecond: 1 },
    },
  });

  return cached;
}
