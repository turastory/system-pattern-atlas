import type { SceneCase } from "@/entities/pattern/catalog/monotonic-reads/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the monotonic-reads scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "단조 읽기 실행 기록",
    writer: "작성자",
    reader: "읽는 쪽",
    lag: "1.5초 늦게 재생",
    down: "r1 중단",
    read: (value: number) => `읽음 ${value}`,
    reading: (replica: string, value: number) => `${replica}에서 읽음: ${value}`,
    waiting: "r2가 하한까지 오길 기다림",
    back: (count: number, reads: number) => `뒤로 감 ${count}/${reads}`,
    outcome: { "went-back": "뒤로 간 읽기 있음", monotonic: "뒤로 가지 않음" },
    lanes: { "round-robin": "번갈아", "lsn-floor-failover": "LSN 하한" } satisfies Partial<
      Record<SceneCase, string>
    >,
  },
  en: {
    title: "Recorded monotonic reads run",
    writer: "Writer",
    reader: "Reader",
    lag: "replays 1.5s late",
    down: "r1 down",
    read: (value: number) => `read ${value}`,
    reading: (replica: string, value: number) => `Read ${value} on ${replica}`,
    waiting: "Waiting for r2 to reach the floor",
    back: (count: number, reads: number) => `Went back ${count}/${reads}`,
    outcome: { "went-back": "Went back", monotonic: "Never went back" },
    lanes: { "round-robin": "rotate", "lsn-floor-failover": "LSN floor" } satisfies Partial<
      Record<SceneCase, string>
    >,
  },
} as const satisfies Record<Locale, unknown>;
