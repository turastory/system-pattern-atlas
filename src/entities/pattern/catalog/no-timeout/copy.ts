import type { SceneId } from "@/entities/pattern/catalog/no-timeout/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the no-timeout scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "응답하지 않는 의존성을 부르는 호출",
    header: {
      open: "호출자 100개, Client.Timeout 0(기본값)",
      pool: "작업자 10개, 요청 200개, 타임아웃 없음",
      timeout: "작업자 10개, 요청 200개, Client.Timeout 100ms",
      grpc: "응답하지 않는 gRPC 서버 호출",
    } satisfies Record<SceneId, string>,
    legend: "회색: 응답, 주황: 대기, 빨강: 타임아웃",
    worker: (n: number) => `작업자 ${n}`,
    open: (inFlight: number, conns: number, goroutines: number) =>
      `진행 중 ${inFlight}, 서버 연결 ${conns}, 고루틴 +${goroutines}`,
    pool: (ok: number, waiting: number, notStarted: number) =>
      `응답 ${ok}, 대기 ${waiting}, 시작 못 함 ${notStarted}`,
    timedOutPool: (ok: number, timedOut: number) =>
      `응답 ${ok}, 타임아웃 ${timedOut}, 시작 못 함 0`,
    withConfig: "timeout 0.5s 설정",
    withoutConfig: "설정 없음",
    deadline: "DeadlineExceeded",
    waiting: "응답 대기 중",
    tick: "0.5s",
    thumbTally: (ok: number, waiting: number) => `응답 ${ok}, 대기 ${waiting}`,
  },
  en: {
    title: "Calls to a dependency that never answers",
    header: {
      open: "100 callers, Client.Timeout 0 (the default)",
      pool: "10 workers, 200 requests, no timeout",
      timeout: "10 workers, 200 requests, Client.Timeout 100 ms",
      grpc: "Calls to a gRPC server that never answers",
    } satisfies Record<SceneId, string>,
    legend: "grey: answered, amber: waiting, red: timed out",
    worker: (n: number) => `worker ${n}`,
    open: (inFlight: number, conns: number, goroutines: number) =>
      `in flight ${inFlight}, server conns ${conns}, goroutines +${goroutines}`,
    pool: (ok: number, waiting: number, notStarted: number) =>
      `answered ${ok}, waiting ${waiting}, never started ${notStarted}`,
    timedOutPool: (ok: number, timedOut: number) =>
      `answered ${ok}, timed out ${timedOut}, never started 0`,
    withConfig: "timeout 0.5s",
    withoutConfig: "no config",
    deadline: "DeadlineExceeded",
    waiting: "still waiting",
    tick: "0.5s",
    thumbTally: (ok: number, waiting: number) => `answered ${ok}, waiting ${waiting}`,
  },
} as const satisfies Record<Locale, unknown>;
