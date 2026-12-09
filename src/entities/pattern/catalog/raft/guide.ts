import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/raft.tsv
// 멤버 동작은 research/verify/raft의 실제 실행 결과입니다
// (quay.io/coreos/etcd:v3.6.6 멤버 3개와 learner 1개, iptables로 연결 끊기).
export const guide: PatternGuide = {
  origin:
    "Stanford의 Diego Ongaro와 John Ousterhout가 USENIX ATC 2014에 발표했습니다. 두 사람은 Paxos가 이해하기도, 실제 시스템으로 만들기도 어렵다고 보고 이해하기 쉬움을 첫 목표로 삼았습니다. 리더 선출, 로그 복제, 안전성으로 문제를 나누고 상태 공간을 줄였습니다. 두 대학 학생 43명을 대상으로 한 사용자 연구에서 33명이 Paxos보다 Raft 문제를 더 잘 풀었습니다.",
  whenToUse: [
    "작지만 틀리면 안 되는 상태를 여러 서버에 복제할 때. 설정, 메타데이터, 잠금이 그런 상태입니다. 모든 쓰기를 리더가 받아 과반에 저장한 뒤 커밋하므로, 멤버 5개는 둘이 멈춰도 계속 씁니다. 기록한 etcd 실행에서 팔로워 하나를 끊어도 put이 6.7ms 만에 커밋됐습니다.",
    "리더가 죽으면 사람 손 없이 다음 리더를 뽑아야 할 때. 하트비트가 끊기면 팔로워가 무작위 선거 타임아웃 뒤 선거를 시작합니다. 기록한 실행에서 election 1000ms 설정의 리더 교체는 kill부터 1,009~1,812ms 걸렸습니다.",
    "검증된 구현을 가져다 쓸 수 있을 때. etcd와 CockroachDB가 Raft를 쓰고, 논문은 알고리즘 전체를 구현에 필요한 수준까지 기술합니다.",
  ],
  whenNotToUse: [
    "노드가 거짓 메시지를 보낼 수 있을 때. Raft는 비잔틴이 아닌 조건에서만 안전성을 보장하고, 서버는 멈추는 방식으로만 장애가 난다고 가정합니다.",
    "리더가 멈춘 동안 쓰기가 끊기면 안 될 때. Raft 논문은 리더가 멈추면 대략 선거 타임아웃 동안 쓸 수 없다고 설명합니다. 기록한 실행에서 election 3000ms 설정은 새 리더까지 최대 5,620ms가 걸렸습니다.",
    "멤버 사이 왕복 시간이 긴 여러 리전에 걸쳐 둘 때. etcd 문서는 선거 타임아웃을 왕복 시간의 10배 이상으로 잡으라고 하므로, 왕복 시간이 길수록 리더 교체도 느려집니다. 모든 쓰기도 리더를 거쳐 과반 왕복을 기다립니다.",
  ],
  cases: [
    {
      title: "etcd",
      scenario:
        "etcd는 Raft로 키-값 데이터를 복제합니다. 합의가 필요한 요청은 모두 리더가 처리하고, 전원이 꺼져도 디스크에 저장한 Raft 로그를 다시 재생해 복구합니다. heartbeat 100ms, election 1000ms가 기본값이고, 새 멤버를 learner로 붙였다가 따라잡은 뒤 승격하는 기능이 있습니다.",
      sourceLabel: "etcd Documentation: FAQ",
      sourceUrl: "https://etcd.io/docs/v3.6/faq/",
    },
    {
      title: "CockroachDB",
      scenario:
        "CockroachDB는 데이터를 range로 나누고, range마다 복제본들이 Raft 그룹 하나를 이룹니다. 오래 사는 리더가 그 그룹의 쓰기를 조율하고, 하트비트가 끊기면 무작위 선거 타임아웃 뒤 새 선거를 합니다. 선거에 끼지 않는 non-voting 복제본으로 다른 리전의 읽기 지연을 줄입니다.",
      sourceLabel: "CockroachDB Docs: Replication Layer",
      sourceUrl: "https://docs.cockroachlabs.com/docs/stable/architecture/replication-layer",
    },
    {
      title: "Apache Kafka KRaft",
      scenario:
        "Kafka는 ZooKeeper를 빼면서 메타데이터 쿼럼을 Raft 방식으로 바꿨습니다. KIP-595는 Kafka의 로그 복제에 Raft 리더 선출을 더한 Raft 방언이고, 용어도 index/term 대신 offset/epoch을 씁니다. 로그 복제는 Kafka의 핵심이라 직접 소유해야 한다며 기존 Raft 라이브러리를 쓰는 안은 기각했습니다.",
      sourceLabel: "KIP-595: A Raft Protocol for the Metadata Quorum",
      sourceUrl:
        "https://cwiki.apache.org/confluence/spaces/KAFKA/pages/148647470/KIP-595+A+Raft+Protocol+for+the+Metadata+Quorum",
    },
  ],
  alternatives: [
    {
      name: "팍소스",
      slug: "paxos",
      reason:
        "같은 과반 합의 문제를 푸는 먼저 나온 알고리즘입니다. Raft 논문은 Raft가 (multi-)Paxos와 같은 결과를 내고 효율도 비슷하지만, Multi-Paxos에는 널리 합의된 알고리즘이 없다고 설명합니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "Raft가 기대는 성질입니다. 커밋과 선거 모두 과반이 필요하고, 두 과반이 멤버 하나를 함께 가지므로 새 리더는 커밋된 항목을 가진 멤버의 표를 거칩니다.",
    },
    {
      name: "리더 선출",
      slug: "leader-election",
      reason:
        "Raft 안의 선거와 달리 애플리케이션 인스턴스 가운데 하나를 고르는 일입니다. 리더 선출 항목은 etcd 같은 조정 서비스의 키와 리스로 고르는 방법을 다룹니다.",
    },
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "Raft가 리더 장애를 알아채는 수단입니다. 리더는 빈 AppendEntries를 하트비트로 보내고, 팔로워는 선거 타임아웃 동안 받지 못하면 선거를 시작합니다.",
    },
    {
      name: "비잔틴 장군 문제",
      slug: "byzantine-generals",
      reason:
        "Raft가 다루지 않는 장애입니다. Raft 논문은 서버가 멈추는 방식으로만 장애가 난다고 가정하고, 비잔틴이 아닌 조건에서의 안전성만 보장합니다.",
    },
  ],
};
