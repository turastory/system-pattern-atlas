import type { Locale } from "@/shared/i18n/locale";

import type { Mistake, SceneId } from "@/entities/pattern/catalog/postels-law/simulation";

/** Words on the postels-law scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "견고성 원칙 모델 실행 기록",
    header: {
      corpus: "메시지 1,000개, 실수마다 10%",
      decay: "실수를 안고 배포된 송신자 수",
      tighten: "30세대 뒤 엄격한 수신자 하나를 배포",
      split: "Content-Length가 두 번 온 메시지",
      "strict-share": "처음 수신자 3개 중 엄격한 수",
    } satisfies Record<SceneId, string>,
    strict: "엄격",
    lenient: "너그러움",
    strictRow: (ok: number, rejected: number) => `${ok} 수락, ${rejected} 거절`,
    lenientRow: (ok: number, tolerated: number) => `${ok} 수락, 실수 ${tolerated}개 그대로`,
    mistake: {
      "space-before-colon": "이름 뒤 공백",
      "obs-fold": "줄 접기",
      "bare-lf": "LF 줄 끝",
      "conflicting-content-length": "길이 충돌",
    } satisfies Record<Mistake, string>,
    generation: "세대",
    ofSenders: (n: number, total: number) => `${n}/${total}`,
    lenientWorld: "모두 너그럽게 시작",
    strictWorld: "모두 엄격하게 시작",
    mustTolerate: (lenient: number, strict: number) =>
      `새 수신자가 받아 줘야 하는 실수 ${lenient}가지, ${strict}가지`,
    rejected: (n: number, total: number, share: string) => `거절 ${n}/${total} (${share}%)`,
    accepted: "수락",
    rejectedShort: "거절",
    proxy: "프록시",
    backend: "백엔드",
    firstValue: "처음 값",
    lastValue: "마지막 값",
    bytes: (n: number) => `본문 ${n}바이트`,
    splitCount: (n: number, total: number) => `${total}개 중 ${n}개에서 길이가 갈림`,
    strictSplit: (n: number) => `엄격한 수신자는 ${n}개 모두 거절`,
    worldLegend: (strict: number, end: number, mean: string) =>
      `엄격 ${strict}개: ${end}/320, 시드 20개 평균 ${mean}%`,
  },
  en: {
    title: "Robustness principle model runs",
    header: {
      corpus: "1,000 messages, each mistake at 10%",
      decay: "Senders that shipped with a mistake",
      tighten: "A strict receiver deployed after 30 generations",
      split: "A message with Content-Length twice",
      "strict-share": "Strict receivers among the first 3",
    } satisfies Record<SceneId, string>,
    strict: "strict",
    lenient: "lenient",
    strictRow: (ok: number, rejected: number) => `${ok} accepted, ${rejected} rejected`,
    lenientRow: (ok: number, tolerated: number) => `${ok} accepted, ${tolerated} mistakes kept`,
    mistake: {
      "space-before-colon": "space before colon",
      "obs-fold": "line folding",
      "bare-lf": "bare LF",
      "conflicting-content-length": "length conflict",
    } satisfies Record<Mistake, string>,
    generation: "generation",
    ofSenders: (n: number, total: number) => `${n}/${total}`,
    lenientWorld: "all lenient at start",
    strictWorld: "all strict at start",
    mustTolerate: (lenient: number, strict: number) =>
      `mistakes a new receiver must accept: ${lenient}, ${strict}`,
    rejected: (n: number, total: number, share: string) => `rejects ${n}/${total} (${share}%)`,
    accepted: "accepted",
    rejectedShort: "rejected",
    proxy: "proxy",
    backend: "backend",
    firstValue: "first value",
    lastValue: "last value",
    bytes: (n: number) => `body ${n} bytes`,
    splitCount: (n: number, total: number) => `lengths differ in ${n} of ${total}`,
    strictSplit: (n: number) => `a strict receiver rejects all ${n}`,
    worldLegend: (strict: number, end: number, mean: string) =>
      `${strict} strict: ${end}/320, mean of 20 seeds ${mean}%`,
  },
} as const satisfies Record<Locale, unknown>;
