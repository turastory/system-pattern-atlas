import type { SceneId } from "@/entities/pattern/catalog/red-method/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the red-method scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "RED 방법 로컬 실행 기록",
    thumbTitle: "라우트별 p99와 프로세스 CPU, 장바구니 라우트만 느려짐",
    header: {
      cpu: "서비스 프로세스 CPU, 장애 셋을 차례로 주입",
      rate: "라우트별 초당 요청 수 (Rate)",
      errors: "라우트별 5xx 비율 (Errors)",
      duration: "라우트별 p99 (Duration)",
      queue: "checkout의 RED와 작업 큐 길이",
    } satisfies Record<SceneId, string>,
    phases: {
      baseline: "정상",
      search_errors: "search 5% 실패",
      cart_slow: "cart 3% 지연",
      workers_slow: "작업자 느려짐",
    },
    cpuLabel: "CPU",
    cpuOutcome: (lo: string, hi: string) => `CPU ${lo}에서 ${hi} 사이, 장애와 무관`,
    failed: (n: number) => `부하 생성기가 본 실패 ${n}건`,
    rateOutcome: "요청 수는 장애 내내 그대로",
    allRoutes: "전체",
    errorsOutcome: (route: string, all: string) => `search ${route}, 전체 합치면 ${all}`,
    durationOutcome: (cart: string, all: string) => `cart p99 ${cart}, 전체 p99 ${all}`,
    queueLabel: "큐 길이",
    queueOutcome: (n: number) => `큐 ${n}건, checkout RED는 그대로`,
    redLine: (rate: string, err: string, p99: string) => `R ${rate}/s  E ${err}  D ${p99}`,
    axisS: (s: number) => `${s}초`,
  },
  en: {
    title: "RED method local run",
    thumbTitle: "p99 per route and process CPU; only the cart route slows down",
    header: {
      cpu: "Service process CPU, three incidents injected in turn",
      rate: "Requests per second by route (Rate)",
      errors: "5xx share by route (Errors)",
      duration: "p99 by route (Duration)",
      queue: "checkout's RED and its job queue",
    } satisfies Record<SceneId, string>,
    phases: {
      baseline: "normal",
      search_errors: "search 5% fail",
      cart_slow: "cart 3% slow",
      workers_slow: "workers slow",
    },
    cpuLabel: "CPU",
    cpuOutcome: (lo: string, hi: string) => `CPU between ${lo} and ${hi}, unmoved by incidents`,
    failed: (n: number) => `${n} failures seen by the load generator`,
    rateOutcome: "request rates unchanged through every incident",
    allRoutes: "all",
    errorsOutcome: (route: string, all: string) => `search ${route}, all routes ${all}`,
    durationOutcome: (cart: string, all: string) => `cart p99 ${cart}, overall p99 ${all}`,
    queueLabel: "queue",
    queueOutcome: (n: number) => `${n} jobs queued, checkout RED unchanged`,
    redLine: (rate: string, err: string, p99: string) => `R ${rate}/s  E ${err}  D ${p99}`,
    axisS: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
