import type { Locale } from "@/shared/i18n/locale";

/** Words on the conways-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "같은 기능 요청 300개를 서로 다른 조직이 만든 시스템 (모델)",
    thumbTitle: "팀 경계를 층에서 도메인으로 바꾸면 공개 인터페이스도 따라 옮겨 가는 모습",
    teams: "팀과 소통 경로",
    chat: "채팅",
    kind: {
      internal: "팀 안",
      interface: "인터페이스",
      detour: "우회",
      mismatch: "개편 전 의존",
      violation: "경로 없음",
    },
    stats: (published: number, detours: number, handoffs: number) =>
      `인터페이스 ${published}, 우회 ${detours}, 기능당 넘김 ${handoffs}`,
    summary: {
      layer: "단일 팀 기능 0%, 위반 0",
      domain: "단일 팀 기능 84%",
      detour: "payment가 catalog로 가는 호출이 order를 거침",
      chat: "채팅 경로가 생기자 우회 0",
      reorg: (features: number, total: number) => `개편 뒤 기능 ${total}개 중 ${features}개가 걸림`,
    },
  },
  en: {
    title: "The same 300 feature requests built by different organizations (model)",
    thumbTitle:
      "When team boundaries move from layers to domains, the published interfaces move with them",
    teams: "teams and channels",
    chat: "chat",
    kind: {
      internal: "in a team",
      interface: "interface",
      detour: "detour",
      mismatch: "pre-reorg",
      violation: "no channel",
    },
    stats: (published: number, detours: number, handoffs: number) =>
      `interfaces ${published}, detours ${detours}, handoffs ${handoffs}/feature`,
    summary: {
      layer: "single-team features 0%, violations 0",
      domain: "single-team features 84%",
      detour: "payment's calls to catalog go through order",
      chat: "with a chat channel, detours 0",
      reorg: (features: number, total: number) => `${features} of ${total} later features hit one`,
    },
  },
} as const satisfies Record<Locale, unknown>;
