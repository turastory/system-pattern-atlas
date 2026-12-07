import type { Incident, SceneId } from "@/entities/pattern/catalog/error-budget/simulation";
import type { Change } from "@/snippets/error-budget/errorBudget";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the error-budget scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "오류 예산 로컬 실행 기록",
    thumbTitle: "실패한 요청이 쌓여 오류 예산 선을 넘는 실행",
    header: {
      budget: "SLO가 허용하는 실패량",
      spend: "99% SLO, 300초 실행을 창으로, 실패 요청 누적",
      count: "같은 장애를 요청으로 셀 때와 1초 창으로 셀 때",
      policy: "변경 요청마다 남은 예산으로 판정",
    } satisfies Record<SceneId, string>,
    perMonth: "30일 동안",
    minutesUnit: (m: string) => `${m}분`,
    runBudget: (total: string, budget: string) => `이 실행 요청 ${total}건의 1%: ${budget}건`,
    incident: {
      quiet: "한산할 때 1초",
      peak: "붐빌 때 1초",
      partial: "20초 동안 2%",
    } satisfies Record<Incident, string>,
    traffic: "초당 요청",
    badSoFar: "실패 누적",
    budgetLine: (b: string) => `예산 ${b}건`,
    exhaustedAt: (s: number) => `${s}초에 소진`,
    axisS: (s: number) => `${s}초`,
    byRequests: "요청 기준",
    byWindows: "1초 창 기준",
    requestsCell: (n: number, share: string) => `${n}건 ${share}`,
    windowsCell: (n: number, share: string) => `${n}개 ${share}`,
    budgets: (r: string, w: number) => `예산: 요청 ${r}건, 창 ${w}개`,
    change: { feature: "기능", "p0-fix": "P0", "security-fix": "보안" } satisfies Record<
      Change,
      string
    >,
    shipped: "배포",
    held: "보류",
    postmortem: "포스트모템",
    freeze: "예산 소진 뒤 기능 배포 동결",
    freezeShort: "배포 동결",
  },
  en: {
    title: "Error budget local run",
    thumbTitle: "Bad requests pile up past the error budget line in a recorded run",
    header: {
      budget: "Failures an SLO allows",
      spend: "99% SLO over the 300 s run, bad so far",
      count: "Same incidents in requests and in 1 s windows",
      policy: "Each change decided on the budget left",
    } satisfies Record<SceneId, string>,
    perMonth: "over 30 days",
    minutesUnit: (m: string) => `${m} min`,
    runBudget: (total: string, budget: string) => `1% of this run's ${total} requests: ${budget}`,
    incident: { quiet: "1 s, quiet", peak: "1 s, busy", partial: "2% for 20 s" } satisfies Record<
      Incident,
      string
    >,
    traffic: "req/s",
    badSoFar: "bad so far",
    budgetLine: (b: string) => `budget ${b}`,
    exhaustedAt: (s: number) => `spent at ${s} s`,
    axisS: (s: number) => `${s} s`,
    byRequests: "by requests",
    byWindows: "by 1 s windows",
    requestsCell: (n: number, share: string) => `${n} ${share}`,
    windowsCell: (n: number, share: string) => `${n} ${share}`,
    budgets: (r: string, w: number) => `budget: ${r} requests, ${w} windows`,
    change: { feature: "feat", "p0-fix": "P0", "security-fix": "sec" } satisfies Record<
      Change,
      string
    >,
    shipped: "ship",
    held: "hold",
    postmortem: "postmortem",
    freeze: "features frozen once the budget is spent",
    freezeShort: "release freeze",
  },
} as const satisfies Record<Locale, unknown>;
