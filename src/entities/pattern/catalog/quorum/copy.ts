import type { NodeState, SceneId } from "@/entities/pattern/catalog/quorum/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the quorum scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "쿼럼 실행 기록",
    header: {
      overlap: "Cassandra 5.0, 노드 3개, replication_factor 3",
      stale: "같은 실행, c1과 c2를 멈추고 c3만 남김",
      levels: "Cassandra 5.0, RF 3, 멈춘 노드 수별 쓰기와 읽기",
      even: "etcd 3.6, 멤버 수별 put 결과",
      hinted: "Cassandra 5.0, RF 1, 키의 복제본은 c3 하나",
      serializable: "etcd 3.6 멤버 3개, e1을 나머지 둘에서 끊음",
    } satisfies Record<SceneId, string>,
    state: { up: "", down: "정지", cut: "분리됨" } satisfies Record<NodeState, string>,
    hint: (value: string) => `힌트 ${value}`,
    client: "클라이언트",
    gridCorner: { levels: "멈춘 노드", even: "멤버" } as Record<string, string>,
    column: {
      ONE: "ONE",
      QUORUM: "QUORUM",
      ALL: "ALL",
      stop1: "1대 정지",
      stop2: "2대 정지",
      split: "2|2 분할",
    } as Record<string, string>,
    rowLabel: {
      levels: (label: string) => `${label}대`,
      even: (label: string) => `${label}개`,
    } as Record<string, (label: string) => string>,
    outcome: {
      overlap: "읽기 쿼럼이 쓰기 쿼럼과 겹쳐 v2를 읽음",
      stale: "R=1 읽기가 옛 값 v1을 돌려줌",
      levels: "RF 3의 QUORUM은 1대 장애까지 견딤",
      even: "4개는 3개와 같은 1대만 견디고 2|2 분할에서 멈춤",
      hinted: "ANY는 성공했지만 c3가 돌아오기 전엔 읽을 수 없음",
      serializable: "끊긴 e1의 serializable 읽기가 옛 값을 줌",
    } satisfies Record<SceneId, string>,
  },
  en: {
    title: "Quorum runs",
    header: {
      overlap: "Cassandra 5.0, 3 nodes, replication_factor 3",
      stale: "Same run, c1 and c2 stopped, only c3 left",
      levels: "Cassandra 5.0, RF 3, writes and reads by nodes stopped",
      even: "etcd 3.6, put result by cluster size",
      hinted: "Cassandra 5.0, RF 1, the key's only replica is c3",
      serializable: "etcd 3.6, 3 members, e1 cut off from the other two",
    } satisfies Record<SceneId, string>,
    state: { up: "", down: "stopped", cut: "cut off" } satisfies Record<NodeState, string>,
    hint: (value: string) => `hint ${value}`,
    client: "client",
    gridCorner: { levels: "stopped", even: "members" } as Record<string, string>,
    column: {
      ONE: "ONE",
      QUORUM: "QUORUM",
      ALL: "ALL",
      stop1: "1 stopped",
      stop2: "2 stopped",
      split: "2|2 split",
    } as Record<string, string>,
    rowLabel: {
      levels: (label: string) => label,
      even: (label: string) => label,
    } as Record<string, (label: string) => string>,
    outcome: {
      overlap: "The read quorum meets the write quorum: v2",
      stale: "An R=1 read returns the old v1",
      levels: "QUORUM on RF 3 survives one node down",
      even: "4 tolerate one like 3; a 2|2 split stops both",
      hinted: "ANY acked; unreadable until c3 returns",
      serializable: "Cut-off e1 serves an old value (serializable)",
    } satisfies Record<SceneId, string>,
  },
} as const satisfies Record<Locale, unknown>;
