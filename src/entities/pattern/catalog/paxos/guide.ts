import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/paxos.tsv
// 수락자 동작은 research/verify/paxos의 실제 실행 결과입니다
// (site/src/snippets/paxos 수락자 3개, debian:trixie-slim, Go 1.26; cassandra:5.0의 Cassandra 5.0.9).
export const guide: PatternGuide = {
  origin:
    "Lamport는 이 알고리즘을 고대 그리스 섬의 의회 이야기로 설명했고, 섬 이름 Paxos는 Leo Guibas가 제안했습니다. 1990년에 처음 투고한 The Part-Time Parliament는 1998년에 실렸습니다. Lamport는 독자들이 비유에 정신이 팔려 알고리즘을 이해하지 못했다고 회고하고, Paxos Made Simple(2001)에서 같은 알고리즘을 평이한 말로 다시 썼습니다.",
  whenToUse: [
    "여러 노드가 값 하나에 합의해야 하고 일부는 멈출 수 있을 때. Paxos는 수락자 과반이 같은 제안을 받아들이면 값을 선택합니다. 기록한 실행에서 수락자 3개 중 하나를 멈춰도 값이 선택됐고, 둘을 멈추자 1단계를 넘지 못했습니다.",
    "compare-and-set을 복제본 사이에서 안전하게 해야 할 때. Cassandra의 IF NOT EXISTS와 IF 조건은 Paxos로 실행됩니다. 기록한 Cassandra 5.0.9 실행에서 같은 이름을 두 번 등록하자 첫 번째만 적용됐고, UPDATE ... IF를 추적하자 ballot 약속, 제안 수락, 커밋 단계가 차례로 남았습니다.",
    "리더 선출이 실패해도 안전성은 지켜야 할 때. Lamport는 리더가 없거나 여럿이면 진행이 멈출 수 있지만 서로 다른 값이 선택되지는 않는다고 설명합니다.",
  ],
  whenNotToUse: [
    "복제 로그 전체를 처음부터 직접 구현할 때. Paxos Made Live는 알고리즘 설명과 실제 시스템의 요구 사이에 큰 간극이 있다고 설명합니다. Raft 논문은 Multi-Paxos에 널리 합의된 알고리즘이 없다고 지적합니다.",
    "노드가 거짓 메시지를 보낼 수 있을 때. Paxos Made Simple은 비동기, 비잔틴이 아닌 모델을 가정합니다. 프로세스는 멈추거나 다시 시작할 수 있고, 메시지는 늦거나 사라질 수 있지만 변조되지는 않습니다.",
    "조건부 쓰기가 잦고 지연이 중요한 경로일 때. Cassandra 문서는 IF 조건이 Paxos를 쓰기 때문에 무시할 수 없는 성능 비용이 들어 아껴 써야 한다고 설명합니다.",
  ],
  cases: [
    {
      title: "Google Chubby",
      scenario:
        "Google은 Paxos로 장애에 견디는 로그를 만들고 그 위에 Chubby의 데이터베이스를 올렸습니다. 리더(master)를 오래 유지해 인스턴스마다 propose 메시지를 생략했고, master lease로 읽기를 로컬에서 처리했습니다. 디스크 손상, 뒤처진 복제본 따라잡기, 스냅숏 같은 문제는 알고리즘 설명에 없는 장치를 더해 풀었습니다.",
      sourceLabel: "Chandra, Griesemer, Redstone, Paxos Made Live (PODC 2007)",
      sourceUrl:
        "https://static.googleusercontent.com/media/research.google.com/en//archive/paxos_made_live.pdf",
    },
    {
      title: "Google Spanner",
      scenario:
        "Spanner의 각 spanserver는 tablet마다 Paxos 상태 기계 하나를 둡니다. Paxos 구현은 시간 기반 리더 리스로 오래 사는 리더를 지원하고, 리스 길이의 기본값은 10초입니다. 쓰기는 리더에서 Paxos를 시작해야 하고, 읽기는 충분히 최신인 복제본에서 할 수 있습니다.",
      sourceLabel: "Corbett et al., Spanner: Google's Globally-Distributed Database (OSDI 2012)",
      sourceUrl:
        "https://static.googleusercontent.com/media/research.google.com/en//archive/spanner-osdi2012.pdf",
    },
    {
      title: "Apache Cassandra lightweight transaction",
      scenario:
        "Cassandra는 INSERT ... IF NOT EXISTS와 UPDATE ... IF 같은 조건부 쓰기를 Paxos로 실행합니다. 문서는 이 조건이 무시할 수 없는 성능 비용을 낸다며 아껴 쓰라고 합니다.",
      sourceLabel: "Apache Cassandra Documentation: Data Manipulation",
      sourceUrl: "https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html",
    },
  ],
  alternatives: [
    {
      name: "래프트",
      slug: "raft",
      reason:
        "같은 과반 합의 문제를 푸는 알고리즘입니다. Raft는 (multi-)Paxos와 같은 결과를 내면서, 리더 선출과 로그 복제를 알고리즘 안에 넣어 이해하기 쉽게 다시 설계했습니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "Paxos가 기대는 성질입니다. 어떤 두 과반도 수락자 하나를 함께 가지므로, 새 제안자는 이미 선택된 값을 받아들인 수락자를 반드시 만납니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "트랜잭션의 커밋 여부를 정하는 프로토콜입니다. Gray와 Lamport는 2PC가 코디네이터 장애에 막히는 반면, Paxos Commit은 코디네이터 2F+1개 중 F+1개만 살아 있으면 진행한다고 설명합니다.",
    },
    {
      name: "리더 선출",
      slug: "leader-election",
      reason:
        "Multi-Paxos의 진행을 보장하는 장치입니다. Lamport는 진행에는 제안자 하나를 뽑아야 하고, 그 선출에는 무작위성이나 타임아웃이 필요하다고 설명합니다.",
    },
  ],
};
