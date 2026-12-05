import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/heartbeat.tsv
// 실행 기록: research/verify/heartbeat (Go 1.26, Linux 6.8, tc netem; evidence/verify/heartbeat)
export const guide: PatternGuide = {
  origin:
    "Chandra와 Toueg가 1996년 논문에서 실패 감지기를 완전성과 정확성으로 정리했습니다. 하트비트 도착 간격의 분포로 의심 수준을 내는 φ accrual 실패 감지기는 Hayashibara 외가 2004년에 제안했습니다.",
  whenToUse: [
    "상대가 죽었을 때 대신 일을 넘겨받아야 할 때. 대기 서버 승격, 리더 재선출, 멤버 제외는 모두 장애를 알아채는 데서 시작합니다. Raft의 리더는 주기적으로 빈 AppendEntries를 하트비트로 보내고, 팔로워는 이것이 끊기면 선거를 시작합니다.",
    "감시받는 쪽이 스스로 살아 있다고 알릴 수 있을 때. Kubernetes의 kubelet은 기본적으로 10초마다 자기 Lease 객체를 갱신하고, 노드 컨트롤러는 node-monitor-grace-period(기본 50초) 동안 소식이 없는 노드의 Ready 조건을 Unknown으로 바꿉니다.",
    "감지 시간과 오탐 사이의 균형을 숫자로 고를 수 있을 때. 간격과 타임아웃, 또는 φ 기준이 그 균형을 정합니다. 이 항목의 기록에서 간격 100ms에 타임아웃 200ms는 0.23초에 감지하고 60초 동안 18번 오탐했고, 500ms는 0.53초에 감지하고 오탐이 없었습니다.",
  ],
  whenNotToUse: [
    "멈춘 프로세스와 죽은 프로세스를 구별해야 할 때. 받는 쪽에는 둘 다 하트비트가 끊긴 것으로만 보입니다. 이 항목의 기록에서 2초 동안 SIGSTOP된 프로세스는 0.30초에 의심받았고 2.01초에 다시 하트비트를 보냈습니다. 의심받은 쪽이 쓰기를 멈추게 하는 장치가 따로 필요합니다.",
    "노드 수백 대가 서로 모두 감시해야 할 때. 모두가 모두에게 하트비트를 보내면 네트워크 부하가 그룹 크기의 제곱으로 늘어납니다. SWIM과 가십 프로토콜이 이 부하를 줄입니다.",
    "하트비트가 도는데 요청은 실패하는 장애를 잡아야 할 때. 하트비트는 프로세스가 신호를 보낼 수 있다는 것만 알려 줍니다. 실제 요청 경로의 실패는 실제 응답으로 확인합니다(회색 장애).",
  ],
  cases: [
    {
      title: "Akka Cluster: φ accrual 실패 감지기",
      scenario:
        "멤버끼리 하트비트를 주고받고 φ accrual 감지기로 도달 불가를 판단합니다. 기본값은 heartbeat-interval 1초, threshold 8.0, acceptable-heartbeat-pause 3초, min-std-deviation 100ms이고, 각 멤버를 다른 멤버 9개가 감시합니다. 문서는 Amazon EC2 같은 클라우드에서 threshold를 12로 올릴 수 있다고 설명합니다.",
      sourceLabel: "Akka docs: Phi Accrual Failure Detector",
      sourceUrl: "https://doc.akka.io/libraries/akka-core/current/typed/failure-detector.html",
    },
    {
      title: "Apache Cassandra: phi_convict_threshold",
      scenario:
        "모든 노드가 φ accrual 실패 감지기의 변형을 돌립니다. 노드를 down으로 표시하는 φ 값인 phi_convict_threshold의 기본값은 8이고, 설정 파일은 대부분의 사용자가 이 값을 바꿀 필요가 없다고 설명합니다.",
      sourceLabel: "Apache Cassandra docs: Dynamo (Failure Detection)",
      sourceUrl: "https://cassandra.apache.org/doc/stable/cassandra/architecture/dynamo.html",
    },
    {
      title: "Kubernetes: 노드 하트비트",
      scenario:
        "kubelet이 기본 10초마다 kube-node-lease 네임스페이스의 Lease 객체를 갱신합니다. 노드 컨트롤러는 node-monitor-grace-period(기본 50초) 동안 소식이 없는 노드의 Ready 조건을 Unknown으로 바꿉니다.",
      sourceLabel: "Kubernetes docs: Node Status, Heartbeats",
      sourceUrl: "https://kubernetes.io/docs/reference/node/node-status/",
    },
    {
      title: "etcd: heartbeat-interval과 election-timeout",
      scenario:
        "Raft 리더의 하트비트 간격 기본값은 100ms, 선거 타임아웃 기본값은 1000ms입니다. 하트비트 간격은 멤버 사이 평균 왕복 시간의 0.5배에서 1.5배, 선거 타임아웃은 왕복 시간의 10배 이상으로 잡으라고 권합니다.",
      sourceLabel: "etcd docs: Tuning",
      sourceUrl: "https://etcd.io/docs/v3.6/tuning/",
    },
  ],
  alternatives: [
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "감시하는 쪽이 밖에서 상태를 물을 때 씁니다. 하트비트는 대상이 스스로 알리고, 헬스 체크는 밖에서 묻는다는 방향이 다릅니다.",
    },
    {
      name: "가십 프로토콜",
      slug: "gossip-protocol",
      reason:
        "노드가 많을 때 함께 씁니다. 모두가 모두에게 보내는 대신 임의의 멤버만 확인하고, 장애 소식은 이웃을 거쳐 퍼뜨립니다.",
    },
    {
      name: "래프트",
      slug: "raft",
      reason:
        "리더의 하트비트가 끊기면 새 리더를 뽑을 때 함께 씁니다. 팔로워는 선거 타임아웃 동안 하트비트를 받지 못하면 선거를 시작합니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason: "주 서버의 장애를 하트비트로 알아챈 뒤 대기 서버가 넘겨받게 할 때 함께 씁니다.",
    },
  ],
};
