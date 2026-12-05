import type { SceneId } from "@/entities/pattern/catalog/fencing-token/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the fencing-token scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "펜싱 토큰 실행 기록",
    header: {
      plain: "etcd 2초 리스 잠금, PostgreSQL 17 UPDATE (토큰 없음)",
      tokens: "두 클라이언트가 차례로 받은 토큰",
      fenced: "같은 잠금, PostgreSQL 17 fenced_write()",
      file: "같은 잠금, 파일 저장소, 클라이언트가 fence 파일 확인",
      txn: "같은 잠금, etcd txn이 잠금 키의 revision 비교",
    } satisfies Record<SceneId, string>,
    lease: "리스",
    stopped: "멈춤",
    token: (token: string) => `토큰 ${token}`,
    final: (body: string, fence?: string) =>
      fence === undefined ? `최종 값 ${body}` : `최종 값 ${body}, fence ${fence}`,
    source: { etcd: "etcd revision", pg: "PG 시퀀스", zk: "ZooKeeper czxid" },
    refused: "거절",
    span: (seconds: string) => `${seconds}초`,
    outcome: {
      plain: "멈췄던 A가 B의 쓰기를 덮어씀",
      tokens: "나중에 받은 토큰이 항상 더 큼",
      fenced: "옛 토큰의 쓰기를 저장소가 거절",
      file: "검사를 통과한 A가 B를 덮어씀",
      txn: "잠금 키가 사라져 A의 txn이 실패",
    } satisfies Record<SceneId, string>,
    thumb: { refused: "옛 토큰 거절" },
  },
  en: {
    title: "Fencing token runs",
    header: {
      plain: "etcd 2 s lease lock, PostgreSQL 17 UPDATE (no token)",
      tokens: "Tokens two clients got one after the other",
      fenced: "Same lock, PostgreSQL 17 fenced_write()",
      file: "Same lock, file store, the client checks a fence file",
      txn: "Same lock, an etcd txn checks the lock key",
    } satisfies Record<SceneId, string>,
    lease: "lease",
    stopped: "stopped",
    token: (token: string) => `token ${token}`,
    final: (body: string, fence?: string) =>
      fence === undefined ? `final value ${body}` : `final value ${body}, fence ${fence}`,
    source: { etcd: "etcd revision", pg: "PG sequence", zk: "ZooKeeper czxid" },
    refused: "refused",
    span: (seconds: string) => `${seconds} s`,
    outcome: {
      plain: "Stopped A overwrites B's write",
      tokens: "A later grant always has a larger token",
      fenced: "The store refuses the old token",
      file: "A passed its check and overwrote B",
      txn: "The lock key is gone, so A's txn fails",
    } satisfies Record<SceneId, string>,
    thumb: { refused: "old token refused" },
  },
} as const satisfies Record<Locale, unknown>;
