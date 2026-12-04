import type { Mode } from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the hybrid logical clock scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "하이브리드 논리 시계 시뮬레이션",
    mode: { physical: "물리 시계 값", lamport: "램포트 카운터", hlc: "HLC (l,c)" } satisfies Record<
      Mode,
      string
    >,
    maxOffset: (value: number) => `maxOffset ${value}`,
    clock: (offset: number) => (offset === 0 ? "시계 0" : `시계 ${offset > 0 ? "+" : ""}${offset}`),
    pt: (value: number) => `시계 ${value}`,
    refused: "거부",
    time: (value: number) => `실제 ${value}`,
    caption: {
      local: (node: string, stamp: string) => `${node} 사건: ${stamp}`,
      send: (node: string, id: string, stamp: string) => `${node}가 ${id} 보냄: ${stamp}`,
      receive: (node: string, id: string, stamp: string) => `${node}가 ${id} 받음: ${stamp}`,
      refused: (node: string, id: string) => `${node}가 ${id} 거부`,
    },
    outcome: {
      violation: "받은 쪽 값이 보낸 쪽보다 작음",
      lamport: "인과 순서는 지킴, 값은 시각과 무관",
      hlc: (ahead: number) => `인과 순서 지킴, l은 시계보다 최대 ${ahead} 앞섬`,
      dragged: (ahead: number) => `l이 시계보다 ${ahead} 앞섬`,
      refused: "너무 앞선 메시지를 거부",
    },
    crdb: {
      title: "CockroachDB HLC 타임스탬프 실행 기록",
      header: (version: string) => `CockroachDB ${version}, 노드 1개`,
      outcome: "벽시계 값은 같고 논리 카운터가 0과 1로 순서를 가름",
    },
  },
  en: {
    title: "Hybrid logical clock simulation",
    mode: {
      physical: "physical clock",
      lamport: "Lamport counter",
      hlc: "HLC (l,c)",
    } satisfies Record<Mode, string>,
    maxOffset: (value: number) => `maxOffset ${value}`,
    clock: (offset: number) =>
      offset === 0 ? "clock 0" : `clock ${offset > 0 ? "+" : ""}${offset}`,
    pt: (value: number) => `clock ${value}`,
    refused: "refused",
    time: (value: number) => `true ${value}`,
    caption: {
      local: (node: string, stamp: string) => `${node} event: ${stamp}`,
      send: (node: string, id: string, stamp: string) => `${node} sends ${id}: ${stamp}`,
      receive: (node: string, id: string, stamp: string) => `${node} receives ${id}: ${stamp}`,
      refused: (node: string, id: string) => `${node} refuses ${id}`,
    },
    outcome: {
      violation: "Receive stamped below its send",
      lamport: "Causal order kept, values unrelated to time",
      hlc: (ahead: number) => `Causal order kept, l at most ${ahead} ahead of the clock`,
      dragged: (ahead: number) => `l runs ${ahead} ahead of the clock`,
      refused: "Message too far ahead is refused",
    },
    crdb: {
      title: "CockroachDB HLC timestamp run",
      header: (version: string) => `CockroachDB ${version}, one node`,
      outcome: "Same wall time; logical 0 and 1 set the order",
    },
  },
} as const satisfies Record<Locale, unknown>;
