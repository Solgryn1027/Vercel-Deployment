"use client";

/*
  DashboardView — 화면의 상태를 들고 있는 곳.

  위에서 아래로:
    헤더 (제목 + 기간 필터 + 새로고침)
    KPI 카드 4장     — 모바일 1열 / 태블릿 2열 / 데스크톱 4열
    라인 차트        — 언제나 가로 전체 폭
    바 + 파이 차트   — 데스크톱 2열 / 그 아래는 1열

  기간(period) 하나가 화면 전체를 지배한다.
  필터를 바꾸면 KPI 4장과 차트 3개가 **동시에** 다시 그려진다.

  데이터는 /api/dashboard 에서만 받는다.
  이 파일은 데이터가 Mock에서 오는지 Supabase에서 오는지 모른다 — 알 필요도 없다.
  (lib/data-source.ts 는 "server-only"라 여기서 import하면 빌드가 실패한다)
*/

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CategoryPieChart from "@/components/CategoryPieChart";
import DashboardCard from "@/components/DashboardCard";
import DashboardHeader from "@/components/DashboardHeader";
import DepartmentBarChart from "@/components/DepartmentBarChart";
import InsightPanel from "@/components/InsightPanel";
import KpiCard from "@/components/KpiCard";
import RevenueLineChart from "@/components/RevenueLineChart";
import { buildInsights } from "@/lib/insights";
import type {
  DashboardError,
  DashboardPayload,
  DashboardResponse,
  KpiId,
  Period,
} from "@/lib/types";

/** KPI 종류별 아이콘. 지표가 늘면 여기만 고친다 */
const KPI_ICON: Record<KpiId, React.ReactNode> = {
  revenue: <CoinIcon />,
  signups: <UserIcon />,
  activeUsers: <PulseIcon />,
  conversionRate: <TargetIcon />,
};

/** 네트워크 자체가 끊겼을 때 (서버 응답을 못 받은 경우) */
const NETWORK_ERROR: DashboardError = {
  code: "FETCH_FAILED",
  message: "데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

type DashboardViewProps = {
  /** 서버가 미리 채워 내려준 첫 데이터 */
  initialPeriod: Period;
  initialPayload: DashboardPayload | null;
  initialError: DashboardError | null;
};

export default function DashboardView({
  initialPeriod,
  initialPayload,
  initialError,
}: DashboardViewProps) {
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [payload, setPayload] = useState<DashboardPayload | null>(
    initialPayload,
  );
  const [error, setError] = useState<DashboardError | null>(initialError);
  const [isLoading, setIsLoading] = useState(false);
  // 서버에서 시각을 만들면 화면과 어긋나므로(hydration), 브라우저에서만 채운다
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  /*
    해설 문장. 데이터가 바뀔 때만 다시 만든다.

    ⚠️ AI로 바꿀 때는 이 계산이 서버로 옮겨가야 한다 (API 키가 브라우저로
    나가면 안 되므로). 그때 insights는 /api/dashboard 응답에 실려 오고,
    이 useMemo는 사라진다. 자세한 내용은 lib/insights.ts 머리말 참고.
  */
  const insights = useMemo(
    () => (payload === null ? [] : buildInsights(payload)),
    [payload],
  );

  const loadData = useCallback(async (target: Period) => {
    setIsLoading(true);

    try {
      const res = await fetch(`/api/dashboard?period=${target}`, {
        cache: "no-store",
      });

      /*
        res.ok를 보지 않는다.
        서버는 실패해도 같은 모양(DashboardResponse)으로 응답하므로,
        상태 코드가 아니라 **본문의 error 필드로 분기**한다 (부록 A-4).
      */
      const body: DashboardResponse = await res.json();

      setPayload(body.data);
      setError(body.error);
    } catch {
      // 여기까지 오는 건 서버에 닿지도 못한 경우다 (인터넷 끊김 등)
      setPayload(null);
      setError(NETWORK_ERROR);
    } finally {
      setLastUpdated(new Date());
      setIsLoading(false);
    }
  }, []);

  /*
    첫 데이터는 서버가 이미 채워줬으므로 다시 부르지 않는다.
    기간이 '바뀌었을 때'만 부른다.
  */
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void loadData(period);
  }, [period, loadData]);

  return (
    <main className="mx-auto max-w-6xl px-base py-xl">
      <DashboardHeader
        title="사내 데이터 시각화 대시보드"
        period={period}
        onPeriodChange={setPeriod}
        onRefresh={() => void loadData(period)}
        isLoading={isLoading}
        lastUpdated={lastUpdated}
      />

      {/*
        로딩·에러는 전역이다 (기간 필터가 전역이므로).
        카드 4장과 차트 3개가 동시에 나타나고 동시에 사라진다.

        검사 순서가 중요하다: error를 먼저 본다.
        데이터가 비었는지를 먼저 보면, 에러 상황이 "데이터 없음"으로 잘못 표시된다.
      */}
      {error !== null ? (
        <ErrorNotice
          message={error.message}
          onRetry={() => void loadData(period)}
        />
      ) : payload === null ? (
        // TODO(F-007): 회색 뼈대(SkeletonCard/SkeletonChart)로 교체한다
        <p className="mt-xl text-sm text-text-muted">불러오는 중…</p>
      ) : (
        <div aria-busy={isLoading}>
          {/* KPI 카드 4장 */}
          <section className="mt-xl" aria-labelledby="kpi-heading">
            {/*
              화면에는 안 보이지만 낭독기는 읽는 제목.
              이게 없으면 h1 다음에 카드의 h3가 바로 나와 단계를 건너뛴다.
            */}
            <h2 id="kpi-heading" className="sr-only">
              핵심 지표
            </h2>

            <div className="grid grid-cols-1 gap-base sm:grid-cols-2 lg:grid-cols-4">
              {payload.kpis.map((kpi) => (
                <KpiCard
                  key={kpi.id}
                  label={kpi.label}
                  value={kpi.value}
                  change={kpi.changeRate}
                  unit={kpi.unit}
                  icon={KPI_ICON[kpi.id]}
                />
              ))}
            </div>
          </section>

          {/* 라인 차트 + 인사이트 — 데스크톱에서 나란히, 좁아지면 위아래로 */}
          <div className="mt-base grid grid-cols-1 gap-base lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DashboardCard title="매출 추이" headingLevel={2}>
                <RevenueLineChart data={payload.monthly} />
              </DashboardCard>
            </div>

            <InsightPanel insights={insights} />
          </div>

          {/* 바 + 파이 — 데스크톱에서만 2열, 그 아래는 1열 */}
          <div className="mt-base grid grid-cols-1 gap-base lg:grid-cols-2">
            <DashboardCard title="부서별 실적" headingLevel={2}>
              <DepartmentBarChart data={payload.departments} />
            </DashboardCard>

            <DashboardCard title="카테고리별 비중" headingLevel={2}>
              <CategoryPieChart data={payload.categories} />
            </DashboardCard>
          </div>
        </div>
      )}

      <p className="mt-section text-sm text-text-muted-soft">
        다음 작업: 로딩 스켈레톤(F-007) · 표 보기(F-009)
      </p>
    </main>
  );
}

/** TODO(F-008): EmptyState 컴포넌트로 교체한다 */
function ErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-xl rounded-md border border-border-hairline bg-surface-soft p-lg text-center"
    >
      <p className="text-sm text-text-error">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-md rounded-sm border border-border-strong px-md py-sm text-sm font-semibold text-text-body hover:bg-surface-strong"
      >
        다시 시도
      </button>
    </div>
  );
}

/* 아이콘 — 선으로만 그린 단순한 모양. 색은 부모가 정한다(currentColor) */
const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function CoinIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8M9.5 10h5M9.5 14h5" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function PulseIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 12h4l2.5-6 5 12L17 12h4" />
    </svg>
  );
}

function TargetIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 4v2M12 18v2M4 12h2M18 12h2" />
    </svg>
  );
}
