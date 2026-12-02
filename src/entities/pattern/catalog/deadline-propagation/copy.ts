import type { Locale } from "@/shared/i18n/locale";

/** Words on the deadline propagation stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "데드라인 전파 시뮬레이션",
    client: "클라이언트",
    hop: (name: string) => `서비스 ${name}`,
    steps: {
      drop: "만료 요청 버림",
      stop: "기한에 작업 중단",
    },
    success: (count: number) => `성공 ${count}`,
    timedOut: (count: number) => `시간 초과 ${count}`,
    late: (count: number) => `늦은 응답 ${count}`,
    queued: (count: number) => `대기 ${count}`,
    status: {
      slow: (factor: number) => `C ${factor}배 느림`,
      wasting: "C가 포기된 요청 처리 중",
    },
    story: {
      sends: {
        none: "데드라인 안 보냄",
        absolute: "마감 시각을 보냄",
        "grpc-timeout": "grpc-timeout(남은 시간)을 보냄",
      },
      clock: (ms: number) => `시계 ${ms > 0 ? "+" : ""}${ms}ms`,
      workers: "워커",
      wastedShort: "포기된 요청에 쓴 C 워커 시간",
      seconds: (ms: number) => `${(ms / 1000).toFixed(1)}s`,
      healthy: "정상",
    },
  },
  en: {
    title: "Deadline propagation simulation",
    client: "Client",
    hop: (name: string) => `Service ${name}`,
    steps: {
      drop: "drop expired",
      stop: "stop at deadline",
    },
    success: (count: number) => `ok ${count}`,
    timedOut: (count: number) => `timed out ${count}`,
    late: (count: number) => `late replies ${count}`,
    queued: (count: number) => `queued ${count}`,
    status: {
      slow: (factor: number) => `C ${factor}x slower`,
      wasting: "C works on abandoned requests",
    },
    story: {
      sends: {
        none: "no deadline sent",
        absolute: "sends the due time",
        "grpc-timeout": "sends grpc-timeout (time left)",
      },
      clock: (ms: number) => `clock ${ms > 0 ? "+" : ""}${ms}ms`,
      workers: "workers",
      wastedShort: "C worker time on abandoned requests",
      seconds: (ms: number) => `${(ms / 1000).toFixed(1)}s`,
      healthy: "healthy",
    },
  },
} as const satisfies Record<Locale, unknown>;
