import type { SceneId } from "@/entities/pattern/catalog/chatty-io/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the chatty-io scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "잦은 I/O 실행 기록",
    header: {
      properties: "사용자 한 명의 속성 3개, 왕복 2ms(시뮬레이션)",
      loop: "항목마다 요청 하나, 왕복 2ms(시뮬레이션)",
      concurrent: "항목 100개, 동시에 최대 10개(시뮬레이션)",
      batched: "항목 100개를 묶음으로(시뮬레이션)",
      summary: "하나씩 / 한 번에, 걸린 시간의 비(로컬 실행)",
    } satisfies Record<SceneId, string>,
    lanes: { oneByOne: "하나씩", together: "한 번에" },
    property: ["이름", "성별", "생년월일"],
    all: "사용자 전체",
    items: (n: number) => `항목 ${n.toLocaleString("en-US")}개`,
    requests: (n: number) => `요청 ${n}`,
    ms: (value: string) => `${value}ms`,
    peak: (n: number) => `동시 ${n}`,
    batch: (n: number) => `묶음 ${n}`,
    recorded: "로컬 실행, 사용자 100명",
    recordedRow: { noDelay: "loopback", delay1ms: "응답마다 1ms" },
    summaryRow: {
      noDelay: "HTTP loopback",
      delay1ms: "HTTP, 응답마다 1ms",
      sql100: "SQLite 같은 프로세스, 100개",
      sql1000: "SQLite 같은 프로세스, 1,000개",
    },
    times: (ratio: string) => `${ratio}배`,
  },
  en: {
    title: "Chatty I/O runs",
    header: {
      properties: "3 properties of one user, 2 ms round trip (simulation)",
      loop: "One request per item, 2 ms round trip (simulation)",
      concurrent: "100 items, at most 10 at once (simulation)",
      batched: "100 items in batches (simulation)",
      summary: "One by one over together, time ratio (local run)",
    } satisfies Record<SceneId, string>,
    lanes: { oneByOne: "one by one", together: "together" },
    property: ["name", "gender", "birth date"],
    all: "whole user",
    items: (n: number) => `${n.toLocaleString("en-US")} items`,
    requests: (n: number) => `${n} req`,
    ms: (value: string) => `${value} ms`,
    peak: (n: number) => `${n} at once`,
    batch: (n: number) => `batch ${n}`,
    recorded: "Local run, 100 users",
    recordedRow: { noDelay: "loopback", delay1ms: "1 ms per answer" },
    summaryRow: {
      noDelay: "HTTP loopback",
      delay1ms: "HTTP, 1 ms per answer",
      sql100: "SQLite in process, 100",
      sql1000: "SQLite in process, 1,000",
    },
    times: (ratio: string) => `${ratio}x`,
  },
} as const satisfies Record<Locale, unknown>;
