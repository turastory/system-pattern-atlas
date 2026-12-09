import type { SceneId } from "@/entities/pattern/catalog/improper-instantiation/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the improper-instantiation scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "HTTP 클라이언트를 만드는 방식과 연결",
    header: {
      perRequest: "요청 1,000개, 요청마다 새 http.Client와 Transport",
      closed: "요청마다 새 클라이언트, 요청 뒤 유휴 연결 닫기",
      tls: "요청 하나의 비용(go test -bench, 중앙값)",
      shared: "요청 1,000개, 공유 클라이언트 하나",
      concurrent: "고루틴 50개 x 요청 20개, 공유 클라이언트, 5번 실행",
    } satisfies Record<SceneId, string>,
    newConns: (n: string) => `새 연결 ${n}`,
    open: (n: string) => `열린 연결 ${n}`,
    goroutines: (n: string) => `고루틴 +${n}`,
    timeWait: (n: string) => `TIME_WAIT ${n}`,
    legend: "칸 하나 = 요청 10개. 주황 새 연결, 파랑 재사용, 회색 닫힘",
    bench: {
      httpPerRequest: "HTTP, 요청마다",
      httpShared: "HTTP, 공유",
      tlsPerRequest: "TLS, 요청마다",
      tlsShared: "TLS, 공유",
    },
    idle: { default: "MaxIdleConnsPerHost 2(기본값)", tuned: "MaxIdleConnsPerHost 64" },
    range: (lo: string, hi: string) => `새 연결 ${lo}~${hi}`,
    thumb: { perRequest: "요청마다", shared: "공유", conns: (n: string) => `연결 ${n}` },
  },
  en: {
    title: "How the HTTP client is built, and its connections",
    header: {
      perRequest: "1,000 requests, a new http.Client and Transport each",
      closed: "A new client per request, idle connection closed after",
      tls: "Cost of one request (go test -bench, median)",
      shared: "1,000 requests, one shared client",
      concurrent: "50 goroutines x 20 requests, shared client, 5 runs",
    } satisfies Record<SceneId, string>,
    newConns: (n: string) => `new conns ${n}`,
    open: (n: string) => `open conns ${n}`,
    goroutines: (n: string) => `goroutines +${n}`,
    timeWait: (n: string) => `TIME_WAIT ${n}`,
    legend: "1 cell = 10 requests. amber new, blue reused, grey closed",
    bench: {
      httpPerRequest: "HTTP, per request",
      httpShared: "HTTP, shared",
      tlsPerRequest: "TLS, per request",
      tlsShared: "TLS, shared",
    },
    idle: { default: "MaxIdleConnsPerHost 2 (default)", tuned: "MaxIdleConnsPerHost 64" },
    range: (lo: string, hi: string) => `new conns ${lo} to ${hi}`,
    thumb: { perRequest: "per request", shared: "shared", conns: (n: string) => `conns ${n}` },
  },
} as const satisfies Record<Locale, unknown>;
