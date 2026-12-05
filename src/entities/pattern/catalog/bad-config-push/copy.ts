import type { Locale } from "@/shared/i18n/locale";

/** Words on the bad config push scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "잘못된 설정 배포 시뮬레이션",
    thumbTitle: "같은 잘못된 설정을 전체 동시 배포와 단계적 배포로 보냈을 때",
    store: "설정",
    allAtOnce: "전체",
    thumbGlobal: "전체 동시",
    thumbStaged: "단계적, 자동 중단",
    wave: (n: number, size: number) => `${n}단계 ${size}대`,
    chart: "실패한 서버 수",
    failed: (count: number, total: number) => `실패 ${count}/${total}`,
    phase: {
      idle: "배포 전",
      pushing: (n: number) => `${n}단계 배포 중`,
      pushingAll: "전체 배포 중",
      baking: (n: number) => `${n}단계 지켜보는 중`,
      halted: "헬스 체크 실패, 배포 중단",
      rolledBack: "중단하고 이전 설정으로 되돌림",
      done: "배포 끝",
    },
    outcome: {
      updated: (count: number, total: number) => `새 설정 ${count}/${total}대, 실패 0`,
      rejected: (count: number) => `${count}대가 거부하고 이전 설정 유지`,
      failed: (count: number, total: number) => `${count}/${total}대 실패`,
      contained: (max: number) => `최대 ${max}대 실패 뒤 모두 정상`,
    },
  },
  en: {
    title: "Bad configuration push simulation",
    thumbTitle: "The same bad config pushed to every server at once and in waves",
    store: "Config",
    allAtOnce: "all",
    thumbGlobal: "all at once",
    thumbStaged: "staged, auto halt",
    wave: (n: number, size: number) => `wave ${n}: ${size}`,
    chart: "servers failed",
    failed: (count: number, total: number) => `failed ${count}/${total}`,
    phase: {
      idle: "before the push",
      pushing: (n: number) => `pushing wave ${n}`,
      pushingAll: "pushing to all",
      baking: (n: number) => `watching wave ${n}`,
      halted: "health check failed, push stopped",
      rolledBack: "stopped and rolled back",
      done: "push done",
    },
    outcome: {
      updated: (count: number, total: number) => `${count}/${total} on the new config, 0 failed`,
      rejected: (count: number) => `${count} rejected it and kept the old config`,
      failed: (count: number, total: number) => `${count}/${total} failed`,
      contained: (max: number) => `${max} failed at most, all healthy again`,
    },
  },
} as const satisfies Record<Locale, unknown>;
