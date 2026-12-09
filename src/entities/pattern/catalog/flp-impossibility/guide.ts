import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/flp-impossibility.tsv
// 실행 기록: research/verify/flp-impossibility (go test 안의 3 프로세스 모델과 etcd v3.6.6
// 설정 검증, Go 1.26.0, Apple M4 Pro 한 대; evidence/verify/flp-impossibility)
export const guide: PatternGuide = {
  origin:
    "Michael Fischer, Nancy Lynch, Michael Paterson 세 저자의 머리글자입니다. 1983년 3월 제2회 ACM PODS에서 처음 발표했고, 1985년 4월 JACM 32권 2호에 Impossibility of Distributed Consensus with One Faulty Process로 실렸습니다.",
  whenToUse: [
    "합의 프로토콜이 언제나 끝난다는 주장을 검토할 때. FLP는 완전히 비동기인 시스템에서 프로세스 하나만 예고 없이 멈출 수 있어도, 모든 합의 프로토콜에 끝나지 않을 가능성이 있음을 보였습니다. 이 시뮬레이션에서 스케줄러는 아무도 멈추게 하지 않고 120단계, 20라운드 동안 결정을 막았습니다.",
    "타임아웃이 정확성에 영향을 주는지 따질 때. Raft 논문은 안전성이 타이밍에 의존하면 안 되고, 가용성은 타이밍에 의존할 수밖에 없다고 씁니다. Dwork, Lynch, Stockmeyer는 합의의 조건을 비동기에서도 지킬 안전성과, 지연 상한이 결국 성립할 때만 요구하는 종료로 나눕니다.",
    "커밋 프로토콜이 멈추는 구간을 설명할 때. FLP 논문은 쓰이는 비동기 커밋 프로토콜마다 프로세스 하나가 늦거나 닿지 않으면 전체가 무한정 기다리는 취약 구간이 있는 것 같다고 적고, 그런 구간이 모든 커밋 프로토콜에 있다는 것이 이 결과에서 따라 나온다고 씁니다.",
  ],
  whenNotToUse: [
    "메시지 지연이나 처리 속도에 상한이 있는 모델일 때. FLP는 프로세스의 상대 속도와 메시지 지연에 아무 가정을 두지 않고, 동기화된 시계가 없어 타임아웃을 쓸 수 없으며, 프로세스가 죽었는지 느린지 알 수 없다고 가정합니다. 논문은 동기 시스템에서는 해법이 알려져 있다고 적습니다.",
    "실무에서 합의가 불가능하다는 근거로 쓸 때. 논문 결론은 이 결과가 실무에서 문제를 풀 수 없다는 뜻이 아니라, 타이밍을 더 현실적으로 반영한 모델과 덜 엄격한 요구가 필요하다는 뜻이라고 씁니다. 예로 확률 1로만 끝나기를 요구하는 방법을 듭니다.",
    "거짓 메시지를 보내는 노드를 다룰 때. FLP는 비잔틴 장애를 다루지 않고 메시지 시스템이 모든 메시지를 정확히 한 번 전달한다고 가정합니다. 거짓 메시지는 비잔틴 장군 문제가 다룹니다.",
  ],
  cases: [
    {
      title: "Paxos Made Simple: 제안자 선출에는 무작위성이나 실제 시간이 필요",
      scenario:
        "두 제안자가 번호를 번갈아 올리면 어떤 제안도 선택되지 않을 수 있습니다. 그래서 진행을 보장하려면 제안자 하나를 뽑아야 합니다. Lamport는 FLP 결과에 따라 믿을 만한 선출 알고리즘은 무작위성이나 타임아웃 같은 실제 시간을 써야 하고, 안전성은 선출의 성패와 상관없이 지켜진다고 씁니다.",
      sourceLabel: "Lamport, Paxos Made Simple (2001), 2.4절",
      sourceUrl: "https://lamport.azurewebsites.net/pubs/paxos-simple.pdf",
    },
    {
      title: "Raft: broadcastTime ≪ electionTimeout ≪ MTBF",
      scenario:
        "Raft는 시스템이 이 타이밍 조건을 만족하는 동안 안정된 리더를 뽑고 유지합니다. 메시지 교환이 서버 장애 사이의 시간보다 길면 후보가 선거에서 이길 만큼 살아 있지 못하고, 리더가 없으면 Raft는 진행하지 못합니다.",
      sourceLabel:
        "Ongaro and Ousterhout, In Search of an Understandable Consensus Algorithm (2014), 5.6절",
      sourceUrl: "https://raft.github.io/raft.pdf",
    },
    {
      title: "etcd: heartbeat-interval과 election-timeout 조정",
      scenario:
        "etcd는 하트비트 주기와 선거 타임아웃을 설정으로 둡니다. 앞의 것은 리더가 팔로워에게 리더임을 알리는 주기이고, 뒤의 것은 팔로워가 하트비트를 못 듣고 스스로 리더가 되려 하기까지의 시간입니다. 기본값은 100ms와 1000ms이고, 선거 타임아웃은 왕복 시간의 10배 이상, 최대 50000ms로 권합니다.",
      sourceLabel: "etcd docs v3.6: Tuning",
      sourceUrl: "https://etcd.io/docs/v3.6/tuning/",
    },
    {
      title: "CometBFT: 제안을 기다리는 타임아웃만 동기 가정",
      scenario:
        "검증자는 제안자의 블록을 잠깐 기다린 뒤 다음 라운드로 넘어갈지 투표합니다. 문서는 이 타임아웃 의존 때문에 Tendermint 합의가 비동기가 아니라 약한 동기 알고리즘이고, 나머지는 비동기로 동작한다고 설명합니다.",
      sourceLabel: "CometBFT v0.38 docs: What is CometBFT",
      sourceUrl: "https://github.com/cometbft/cometbft/blob/v0.38.x/docs/introduction/README.md",
    },
    {
      title: "PBFT: 안전성은 동기 없이, 활동성은 약한 동기 가정으로",
      scenario:
        "PBFT는 안전성에 동기를 쓰지 않으므로 활동성에는 동기를 써야 합니다. Castro와 Liskov는 그렇지 않으면 비동기 시스템에서 합의를 구현할 수 있게 되는데, 그것은 FLP에 따라 불가능하다고 씁니다. 메시지 지연이 시간보다 무한정 빨리 커지지는 않는다는 약한 가정을 둡니다.",
      sourceLabel: "Castro and Liskov, Practical Byzantine Fault Tolerance (OSDI 1999)",
      sourceUrl: "https://css.csail.mit.edu/6.824/2014/papers/castro-practicalbft.pdf",
    },
  ],
  alternatives: [
    {
      name: "팍소스",
      slug: "paxos",
      reason:
        "FLP를 받아들인 합의 알고리즘입니다. 안전성은 타이밍과 상관없이 지키고, 진행은 제안자 하나를 뽑는 데 맡깁니다. 그 선출에는 무작위성이나 타임아웃이 필요합니다.",
    },
    {
      name: "래프트",
      slug: "raft",
      reason:
        "선거 타임아웃이라는 타이밍 가정으로 진행을 얻습니다. 논문은 안전성이 타이밍에 의존하지 않고, 가용성만 broadcastTime ≪ electionTimeout ≪ MTBF 조건에 의존한다고 씁니다.",
    },
    {
      name: "하트비트",
      slug: "heartbeat",
      reason:
        "FLP 모델에서 없앤 장애 감지를 타임아웃으로 되살립니다. FLP는 프로세스가 죽었는지 느린지 구분할 수 없다고 가정하고, etcd는 하트비트를 election-timeout 동안 못 들으면 선거를 시작합니다.",
    },
    {
      name: "비잔틴 장군 문제",
      slug: "byzantine-generals",
      reason:
        "합의의 다른 한계입니다. FLP는 멈춤 장애 하나와 비동기성을 다루고, 비잔틴 장군 문제는 거짓 메시지를 다룹니다. FLP 논문은 동기인 경우, 곧 비잔틴 장군 문제에는 해법이 알려져 있다고 대비합니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "커밋 프로토콜이 멈추는 구간의 예입니다. FLP 논문은 모든 커밋 프로토콜에 프로세스 하나의 지연이나 단절로 전체가 무한정 기다리는 취약 구간이 있음이 이 결과에서 따라 나온다고 씁니다. Gray와 Lamport는 고전적인 2단계 커밋이 코디네이터가 죽으면 고칠 때까지 막힌다고 씁니다.",
    },
    {
      name: "CAP 정리",
      slug: "cap-theorem",
      reason:
        "분할을 다루는 불가능성 결과입니다. Gilbert와 Lynch는 합의가 원자적 읽기/쓰기 레지스터보다 어려우므로, CAP 정리에서 분할이 나는 시스템은 합의를 이룰 수 없다는 결론도 나온다고 씁니다. FLP는 분할이 없고 프로세스 하나만 멈출 수 있는 더 가벼운 장애 모델에서 합의가 불가능함을 보였습니다.",
    },
  ],
};
