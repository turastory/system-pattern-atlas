import type {
  Caption,
  Outcome,
  SceneId,
} from "@/entities/pattern/catalog/event-sourcing/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the event sourcing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "이벤트 소싱 시뮬레이션",
    setup: {
      overwrite: "잔액 행 하나, A는 70, B는 50 출금",
      replay: "계좌 스트림에 이벤트를 추가하고 재생",
      temporal: "기록 시각이 있는 이벤트 4개",
      snapshot: "이벤트 10개, 4개마다 스냅숏",
      conflict: "A는 70, B는 50 출금, 예상 버전 확인",
      upcast: "스키마 s1 3개, s2 2개, 모두 +10",
    } satisfies Record<SceneId, string>,
    start: {
      overwrite: "accounts 행의 잔액은 100",
      replay: "빈 스트림",
      temporal: "11:30의 상태를 묻는 조회",
      snapshot: "스트림에 이벤트 10개",
      conflict: "스트림은 v1, 잔액 100",
      upcast: "같은 이벤트를 두 번 재생",
    } satisfies Record<SceneId, string>,
    row: "accounts 행",
    stream: "이벤트 스트림",
    state: "재생한 상태",
    balance: (n: number) => `잔액 ${n}`,
    version: (n: number) => `v${n}`,
    read: (n: number, total: number) => `읽은 이벤트 ${n}/${total}`,
    snapshotMark: "S",
    writer: (name: string) => `쓰기 ${name}`,
    status: { idle: "대기", read: "읽음", ok: "성공", rejected: "거절" },
    caption: (c: Caption): string => {
      switch (c.kind) {
        case "start":
          return "";
        case "read-row":
          return `${c.who} 읽음, 잔액 ${c.balance}`;
        case "write-row":
          return `${c.who}가 덮어씀, 잔액 ${c.balance}`;
        case "append":
          return `v${c.version} ${c.label} 추가`;
        case "apply":
          return `v${c.version} 적용, 잔액 ${c.balance}`;
        case "cutoff":
          return `${c.at} 이전 이벤트만 재생, v${c.version}까지`;
        case "snapshot":
          return `v${c.version} 스냅숏에서 시작, 잔액 ${c.balance}`;
        case "load":
          return `${c.who}가 v${c.version}까지 읽음, 잔액 ${c.balance}`;
        case "appended":
          return `${c.who}의 출금이 v${c.version}에 추가됨`;
        case "conflict":
          return `${c.who} 거절: 예상 v${c.expected}, 실제 v${c.actual}`;
        case "insufficient":
          return `${c.who}가 다시 읽음, 잔액 ${c.balance}, 출금 거절`;
        case "v1-as-zero":
          return `v${c.version}: s1 형식, 금액을 0으로 읽음`;
        case "upcast":
          return `v${c.version}: s2 형식으로 올려 읽음`;
      }
    },
    outcome: {
      "lost-update": "A의 출금이 덮여 사라짐",
      rebuilt: "이벤트 4개로 잔액 75",
      "as-of": "11:30 기준 잔액 70",
      "short-replay": "10개 중 2개만 읽음",
      rejected: "B 출금 거절, 잔액 30",
      upcast: "업캐스팅 후 잔액 50",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Event sourcing simulation",
    setup: {
      overwrite: "one balance row, A withdraws 70, B 50",
      replay: "append to an account stream, then replay",
      temporal: "four events with recorded times",
      snapshot: "10 events, a snapshot every 4",
      conflict: "A withdraws 70, B 50, expected version",
      upcast: "3 in schema s1, 2 in s2, all +10",
    } satisfies Record<SceneId, string>,
    start: {
      overwrite: "the accounts row holds 100",
      replay: "an empty stream",
      temporal: "a query for the state at 11:30",
      snapshot: "10 events in the stream",
      conflict: "the stream is at v1, balance 100",
      upcast: "the same events replayed twice",
    } satisfies Record<SceneId, string>,
    row: "accounts row",
    stream: "event stream",
    state: "replayed state",
    balance: (n: number) => `balance ${n}`,
    version: (n: number) => `v${n}`,
    read: (n: number, total: number) => `events read ${n}/${total}`,
    snapshotMark: "S",
    writer: (name: string) => `writer ${name}`,
    status: { idle: "waiting", read: "read", ok: "done", rejected: "rejected" },
    caption: (c: Caption): string => {
      switch (c.kind) {
        case "start":
          return "";
        case "read-row":
          return `${c.who} reads balance ${c.balance}`;
        case "write-row":
          return `${c.who} overwrites, balance ${c.balance}`;
        case "append":
          return `v${c.version} ${c.label} appended`;
        case "apply":
          return `v${c.version} applied, balance ${c.balance}`;
        case "cutoff":
          return `only events up to ${c.at}: through v${c.version}`;
        case "snapshot":
          return `start from the v${c.version} snapshot, balance ${c.balance}`;
        case "load":
          return `${c.who} loads through v${c.version}, balance ${c.balance}`;
        case "appended":
          return `${c.who}'s withdrawal appended as v${c.version}`;
        case "conflict":
          return `${c.who} rejected: expected v${c.expected}, found v${c.actual}`;
        case "insufficient":
          return `${c.who} reloads: balance ${c.balance}, withdrawal refused`;
        case "v1-as-zero":
          return `v${c.version}: s1 payload, read as 0`;
        case "upcast":
          return `v${c.version} upcast to the s2 shape`;
      }
    },
    outcome: {
      "lost-update": "A's withdrawal was overwritten",
      rebuilt: "balance 75 from 4 events",
      "as-of": "balance 70 as of 11:30",
      "short-replay": "read 2 of 10 events",
      rejected: "B refused, balance 30",
      upcast: "balance 50 with the upcaster",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
