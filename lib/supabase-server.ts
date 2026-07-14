// lib/supabase-server.ts
// Supabase 접속 창구. **서버에서만** 쓴다.
//
// ── 이 파일이 위험한 이유 ─────────────────────────────────────
// 여기 쓰이는 service_role 키는 RLS(행 수준 보안)를 **통째로 우회한다.**
// dashboard_metrics 는 RLS가 켜져 있고 정책이 하나도 없어서, 이 키가 아니면
// 아무도 못 읽는다. 바꿔 말하면 **이 키가 브라우저로 새면 사내 매출이 전부 털린다.**
//
// ── 그래서 컴파일러가 막는다 ──────────────────────────────────
// 맨 아래 import "server-only" 때문에, 이 파일을 클라이언트 컴포넌트("use client")에서
// 가져다 쓰면 **빌드가 실패한다.** 부탁하는 주석이 아니라 빌드가 거부한다.
//
// 짝이 되는 브라우저용 파일은 **일부러 만들지 않았다.** 브라우저는 Supabase를 모른다.
// 화면은 오직 /api/dashboard 만 부른다. (CLAUDE.md §4-1)

import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * 환경변수를 읽는다. 없으면 **빈 문자열로 넘어가지 않고 즉시 멈춘다.**
 *
 * 키가 없는 채로 Supabase 클라이언트를 만들면, 나중에 조회할 때
 * "0행"처럼 보이는 응답이 온다 — 데이터가 없는 건지 키가 없는 건지 구별이 안 된다.
 * 그런 조용한 실패가 제일 찾기 어렵다. 시작할 때 크게 터뜨리는 게 낫다.
 */
function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `환경변수 ${name} 가 없습니다. .env.local 을 확인하세요. (안내: SUPABASE_SETUP.md)`,
    );
  }

  return value;
}

/** 만든 클라이언트를 재사용한다. 요청마다 새로 만들면 접속이 쌓인다 */
let cached: SupabaseClient | null = null;

/**
 * service_role 키로 붙는 Supabase 클라이언트.
 *
 * ⚠️ 부르는 곳은 두 군데뿐이어야 한다: lib/data-source.ts, app/api/**
 *    화면 컴포넌트에서 부르면 빌드가 실패한다 (server-only).
 */
export function getSupabaseServerClient(): SupabaseClient {
  if (cached) return cached;

  cached = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: {
        // 서버에는 '로그인한 사람'이 없다. 토큰을 저장하거나 갱신할 이유가 없다
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );

  return cached;
}
