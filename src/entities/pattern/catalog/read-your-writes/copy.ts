import type { SceneCase } from "@/entities/pattern/catalog/read-your-writes/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the read-your-writes scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "자기 쓰기 읽기 실행 기록",
    user: "사용자",
    lag: "1.5초 늦게 재생",
    read: (value: string) => `읽음 ${value}`,
    window: "창 1초",
    steps: {
      idle: "",
      write: "프라이머리에 v1 쓰기",
      check: "r2의 재생 위치 확인 중",
      read: (node: string) => `${node}에서 읽기`,
      after: "",
    },
    stale: (count: number, reads: number) => `옛 값 ${count}/${reads}`,
    outcome: { "saw-own-write": "자기 쓰기를 봄", "missed-own-write": "자기 쓰기를 놓침" },
    lanes: { replica: "r2 바로", "lsn-wait": "LSN 대기" } satisfies Partial<
      Record<SceneCase, string>
    >,
  },
  en: {
    title: "Recorded read-your-writes run",
    user: "User",
    lag: "replays 1.5s late",
    read: (value: string) => `read ${value}`,
    window: "1s window",
    steps: {
      idle: "",
      write: "Write v1 on the primary",
      check: "Checking r2's replay position",
      read: (node: string) => `Read on ${node}`,
      after: "",
    },
    stale: (count: number, reads: number) => `Stale ${count}/${reads}`,
    outcome: { "saw-own-write": "Saw own write", "missed-own-write": "Missed own write" },
    lanes: { replica: "r2 now", "lsn-wait": "LSN wait" } satisfies Partial<
      Record<SceneCase, string>
    >,
  },
} as const satisfies Record<Locale, unknown>;
