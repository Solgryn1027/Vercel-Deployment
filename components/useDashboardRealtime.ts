"use client";

/*
  useDashboardRealtime — DB가 바뀌면 알려준다.

  듣는 대상은 매출 테이블이 아니라 **신호 테이블(dashboard_changes)** 이다.
  거기엔 '바뀐 시각' 하나만 들어 있다. 숫자는 없다. (supabase/migrations/0003_*.sql)

  KPI는 3/6/12개월을 합친 값이라, "행 하나가 이렇게 바뀌었다"는 정보만으로는
  브라우저가 새 KPI를 계산할 수 없다 (집계는 server-only 코드에 있다).
  그래서 신호를 받으면 **다시 계산하지 않고 /api/dashboard 를 다시 부른다.**

  ── 구독 해제(cleanup) ─────────────────────────────────────────
  useEffect가 돌려주는 함수에서 반드시 removeChannel 한다.
  안 하면 화면을 옮길 때마다 WebSocket이 하나씩 쌓이고, 신호 한 번에
  fetch가 여러 번 나간다. React 개발 모드는 effect를 일부러 두 번 돌려서
  이 실수를 드러낸다 — 해제가 제대로 되면 구독은 언제나 1개다.
*/

import { useEffect, useRef } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

/** 신호 테이블 (0003 마이그레이션). 매출 테이블이 아니다 */
const SIGNAL_TABLE = "dashboard_changes";

export function useDashboardRealtime(onChange: () => void): void {
  /*
    최신 onChange를 상자에 담아둔다.

    onChange는 기간(period)이 바뀔 때마다 새 함수가 된다. 그걸 그대로
    useEffect의 의존성에 넣으면 **기간을 바꿀 때마다 구독을 끊고 다시 맺는다.**
    상자에 담아두면 구독은 한 번만 맺고, 안에 든 함수만 갈아끼운다.
  */
  const latest = useRef(onChange);

  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    // 키가 없는 환경(Mock 모드)에서는 실시간 갱신을 조용히 끈다. 화면은 그대로 돈다
    if (supabase === null) {
      return;
    }

    const channel = supabase
      .channel("dashboard-metrics-changed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: SIGNAL_TABLE },
        () => {
          latest.current();
        },
      )
      .subscribe((status) => {
        // 구독이 실패해도 화면은 계속 돌아야 한다. 조용히 죽지만 않게 로그만 남긴다
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(
            `[realtime] ${SIGNAL_TABLE} 구독 실패(${status}). 새로고침 버튼으로 갱신하세요.`,
          );
        }
      });

    // ⚠️ 반드시 해제한다. 이 줄이 없으면 구독이 쌓인다
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []); // 구독은 화면이 살아 있는 동안 딱 한 번만 맺는다
}
