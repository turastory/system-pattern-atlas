import type { SceneId } from "@/entities/pattern/catalog/dark-launch/simulation";
import type { Mark } from "@/entities/pattern/catalog/dark-launch/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the dark-launch scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "다크 런치 실행 기록",
    header: {
      cutover: "1.5초부터 v2로 전환 (v2 120ms)",
      shadowRaw: "v1이 답하고 v2에 사본, 전체 비교",
      shadow: "같은 사본, at 필드를 빼고 비교",
      sync: "v1 다음 v2를 같은 요청 안에서",
      mirror: "keep-alive 연결 하나, v2 300ms",
      writes: "결제 POST 50개, nginx mirror",
    } satisfies Record<SceneId, string>,
    lane: { users: "사용자", v2: "v2 사본", v2Serve: "v2" },
    legend: {
      v1: "v1 응답",
      v2: "v2 응답",
      wrong: "틀린 가격",
      match: "일치",
      mismatch: "불일치",
    } satisfies Record<Mark, string>,
    axis: { ms: "ms" },
    unit: { s: "초" },
    counter: {
      wrong: (n: number) => `틀린 가격 ${n}`,
      mismatches: (n: number, of: number) => `불일치 ${n}/${of}`,
      answered: (n: number) => `응답 ${n}`,
      rows: (n: number) => `원장 행 ${n}`,
    },
    proxy: { nginx: "nginx", envoy: "Envoy" },
    writes: { unsafe: "모든 메서드 미러링", safe: "GET, HEAD만 미러링", byV1: "v1", byV2: "v2" },
    outcome: {
      cutover: (v1: string, v2: string, wrong: number) =>
        `중앙값 ${v1}에서 ${v2}, 틀린 가격 ${wrong}`,
      shadow: (mismatches: number, of: number, median: string) =>
        `불일치 ${mismatches}/${of}, 사용자 중앙값 ${median}`,
      sync: (median: string) => `사용자 중앙값 ${median}`,
      mirror: (nginx: number, envoy: number) => `3초에 nginx ${nginx}개, Envoy ${envoy}개`,
      writes: (unsafe: number, safe: number) => `원장 행 ${unsafe}개와 ${safe}개`,
    },
  },
  en: {
    title: "Dark launch runs",
    header: {
      cutover: "Switch to v2 at 1.5 s (v2 120 ms)",
      shadowRaw: "v1 answers, v2 gets a copy, all compared",
      shadow: "The same copies, compared without at",
      sync: "v1, then v2, in the same request",
      mirror: "One keep-alive connection, v2 300 ms",
      writes: "50 payment POSTs, nginx mirror",
    } satisfies Record<SceneId, string>,
    lane: { users: "users", v2: "v2 copy", v2Serve: "v2" },
    legend: {
      v1: "v1 answer",
      v2: "v2 answer",
      wrong: "wrong price",
      match: "match",
      mismatch: "mismatch",
    } satisfies Record<Mark, string>,
    axis: { ms: "ms" },
    unit: { s: " s" },
    counter: {
      wrong: (n: number) => `wrong prices ${n}`,
      mismatches: (n: number, of: number) => `mismatches ${n}/${of}`,
      answered: (n: number) => `answered ${n}`,
      rows: (n: number) => `ledger rows ${n}`,
    },
    proxy: { nginx: "nginx", envoy: "Envoy" },
    writes: { unsafe: "every method mirrored", safe: "GET and HEAD only", byV1: "v1", byV2: "v2" },
    outcome: {
      cutover: (v1: string, v2: string, wrong: number) => `median ${v1} to ${v2}, ${wrong} wrong`,
      shadow: (mismatches: number, of: number, median: string) =>
        `${mismatches}/${of} mismatched, users ${median}`,
      sync: (median: string) => `median user answer ${median}`,
      mirror: (nginx: number, envoy: number) => `in 3 s: nginx ${nginx}, Envoy ${envoy}`,
      writes: (unsafe: number, safe: number) => `${unsafe} and ${safe} ledger rows`,
    },
  },
} as const satisfies Record<Locale, unknown>;
