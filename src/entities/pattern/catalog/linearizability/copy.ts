import type { HistoryId } from "@/entities/pattern/catalog/linearizability/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the linearizability scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "선형화 가능성 실행 기록",
    header: {
      model: "모델: 레지스터 하나, 처음 값 0",
      replica: "PostgreSQL 17.12, 비동기 스트리밍 복제",
      remoteApply: "PostgreSQL 17.12, synchronous_commit = remote_apply",
      etcdLinearizable: "etcd 3.6.6, e3 분리, 기본(선형화) 읽기",
      etcdSerializable: "etcd 3.6.6, e3 분리, --consistency=s",
      serializable: "PostgreSQL 17.12 primary, SERIALIZABLE",
    } satisfies Record<HistoryId, string>,
    read: (label: string, value: number | null) =>
      value === null ? `${label}: 실패` : `${label}: ${value}`,
    cutOff: "분리됨",
    span: (ms: string) => `${ms} ms`,
    stale: (count: number, of: number) => `옛 값 ${count}/${of}`,
    outcome: {
      model: "선형화 가능",
      replica: "선형화 불가, 커밋 뒤 옛 값",
      remoteApply: "선형화 가능, 새 값 1",
      etcdLinearizable: "e3 읽기, 3초 제한에서 시간 초과",
      etcdSerializable: "선형화 불가, e3가 옛 값",
      serializable: "직렬화 가능, 선형화 불가",
    } satisfies Record<HistoryId, string>,
    thumb: { stale: "옛 값", primary: "primary", replica: "replica" },
  },
  en: {
    title: "Linearizability runs",
    header: {
      model: "Model: one register, starting at 0",
      replica: "PostgreSQL 17.12, async streaming replication",
      remoteApply: "PostgreSQL 17.12, synchronous_commit = remote_apply",
      etcdLinearizable: "etcd 3.6.6, e3 cut off, default (linearizable) read",
      etcdSerializable: "etcd 3.6.6, e3 cut off, --consistency=s",
      serializable: "PostgreSQL 17.12 primary, SERIALIZABLE",
    } satisfies Record<HistoryId, string>,
    read: (label: string, value: number | null) =>
      value === null ? `${label}: failed` : `${label}: ${value}`,
    cutOff: "cut off",
    span: (ms: string) => `${ms} ms`,
    stale: (count: number, of: number) => `stale ${count}/${of}`,
    outcome: {
      model: "Linearizable",
      replica: "Not linearizable: stale after commit",
      remoteApply: "Linearizable: new value 1",
      etcdLinearizable: "e3 read hit the 3 s timeout",
      etcdSerializable: "Not linearizable: e3 stale",
      serializable: "Serializable, not linearizable",
    } satisfies Record<HistoryId, string>,
    thumb: { stale: "stale", primary: "primary", replica: "replica" },
  },
} as const satisfies Record<Locale, unknown>;
