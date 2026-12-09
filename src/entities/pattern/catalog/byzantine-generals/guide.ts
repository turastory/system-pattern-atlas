import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/byzantine-generals.tsv
// 실행 기록: research/verify/byzantine-generals (go test 안의 OM(m), SM(1) 전수 검사와
// CometBFT v0.38.17 genesis 검증, Go 1.26.0, Apple M4 Pro 한 대; evidence/verify/byzantine-generals)
export const guide: PatternGuide = {
  origin:
    "Lamport, Shostak, Pease가 1982년 7월 ACM TOPLAS 4권 3호에 실은 논문의 이름입니다. Lamport는 처음 제목이 The Albanian Generals Problem이었고, Jack Goldberg가 다른 이름을 권해 비잔틴 장군으로 바꿨다고 적습니다. 장군 이야기는 메시지가 안 닿을 수 있는 두 장군의 합의 문제에서 빌려 왔습니다.",
  whenToUse: [
    "고장 난 구성 요소가 받는 쪽마다 다른 값을 줄 수 있을 때. 논문은 고장 난 구성 요소가 시스템의 여러 부분에 서로 모순된 정보를 보내는 것을 흔히 놓치는 장애로 듭니다. 고장 난 입력 장치가 어떤 프로세서에는 0, 다른 프로세서에는 1로 읽히는 신호를 보내면, 프로세서끼리 이 문제를 풀지 않고는 같은 값을 쓴다고 보장할 수 없습니다.",
    "다수결 복제의 입력을 맞춰야 할 때. 논문은 다수결로 신뢰성을 얻으려면 정상 프로세서가 모두 같은 입력을 쓰고, 입력 장치가 정상이면 그 값을 써야 한다고 씁니다. 이것이 IC1과 IC2입니다.",
    "참여자가 서로를 믿지 않을 때. CometBFT는 기계의 1/3 미만이 해킹이나 악의적 공격을 포함해 임의로 장애를 일으켜도 동작합니다. Cloudflare는 요즘 BFT 연구가 신뢰 경계를 넘는 응용, 즉 악의적인 구성원까지 막아야 하는 곳에 집중한다고 씁니다.",
  ],
  whenNotToUse: [
    "노드가 멈추기만 한다고 가정할 수 있을 때. Raft는 서버가 멈추는 방식으로만 장애가 난다고 가정하고, 서버 5대로 2대의 장애를 견딥니다. 논문은 비용을 줄이는 유일한 길이 장애 유형을 가정하는 것이라고 씁니다. 이 시뮬레이션에서 장군 3명의 규칙 쌍 262,144개 가운데 멈추는 장군을 모두 견딘 쌍은 32개, 거짓말하는 장군을 견딘 쌍은 0개였습니다.",
    "단순함과 성능이 위험보다 중요할 때. Cloudflare는 대부분의 범용 클러스터 관리 시스템이 BFT를 쓰지 않고 Paxos나 Raft를 쓴다고 씁니다. 드문 장애에 취약하다고 알려진 단순한 프로토콜이 구현과 디버깅이 어려운 복잡한 프로토콜보다 안전한 경우가 많다고 봅니다. 논문도 해법이 시간과 메시지 수 모두에서 비싸다고 씁니다.",
    "메시지가 오지 않은 것을 알아챌 수 없을 때. 구두 메시지 알고리즘은 메시지 부재를 감지할 수 있다고 가정하고, 논문은 이를 타임아웃으로 구현하려면 메시지 전달 시간의 상한과 오차가 정해진 동기화된 시계가 필요하다고 씁니다. 지연 상한이 없는 비동기 시스템은 FLP 불가능성이 다룹니다.",
  ],
  cases: [
    {
      title: "Cloudflare 2020: 일부만 고장 난 스위치와 etcd",
      scenario:
        "일부만 동작하는 스위치 때문에 etcd 노드 1과 리더 노드 3 사이가 끊겼습니다. 스위치는 일부 프로토콜만 동작하는 상태였고, 이 스위치를 지나는 트래픽만 제대로 전달되지 않았습니다. 노드 1은 계속 선거를 시작하고 노드 2는 여전히 닿는 노드 3에 투표해, 스위치가 회복될 때까지 클러스터가 읽기 전용이 됐습니다. 글은 이를 비잔틴 장애로 불렀고, 글 끝에서는 누락 장애로 보는 편이 더 정확하다는 지적을 소개합니다.",
      sourceLabel: "Cloudflare Blog: A Byzantine failure in the real world (2020)",
      sourceUrl: "https://blog.cloudflare.com/a-byzantine-failure-in-the-real-world/",
    },
    {
      title: "CometBFT: 투표력 2/3 초과로 블록 확정",
      scenario:
        "검증자 2/3 초과가 같은 라운드에서 같은 블록에 precommit하면 블록이 확정됩니다. 비잔틴 검증자가 1/3 미만이면 같은 높이에 서로 다른 블록을 확정하지 않습니다. 검증자마다 투표력이 다르면 비율은 검증자 수가 아니라 전체 투표력으로 셉니다.",
      sourceLabel: "CometBFT v0.38 docs: What is CometBFT",
      sourceUrl: "https://github.com/cometbft/cometbft/blob/v0.38.x/docs/introduction/README.md",
    },
    {
      title: "PBFT: 복제본 3f+1개로 비잔틴 장애 f개",
      scenario:
        "Castro와 Liskov의 알고리즘은 복제본 3f+1개로 장애 f개를 견딥니다. 장애가 f개 이하면 안전성과 활동성을 모두 줍니다. f개가 응답하지 않을 수 있어 n-f개만 듣고 진행해야 하고, 응답한 쪽에도 장애 복제본이 f개 있을 수 있어 정상 응답이 더 많아야 하기 때문입니다.",
      sourceLabel: "Castro and Liskov, Practical Byzantine Fault Tolerance (OSDI 1999)",
      sourceUrl: "https://css.csail.mit.edu/6.824/2014/papers/castro-practicalbft.pdf",
    },
    {
      title: "논문 6절: 다수결 복제 컴퓨터의 입력",
      scenario:
        "여러 프로세서가 같은 계산을 하고 다수결로 출력을 고르는 시스템입니다. 중복 회로로 칩 고장을 막는 컴퓨터나, 여러 계산 거점을 둔 미사일 방어 시스템이 그렇습니다. 입력은 결국 레이더 같은 장치 하나에서 오므로, 비잔틴 장군 해법이 있어야 모든 정상 프로세서가 같은 입력을 씁니다.",
      sourceLabel: "Lamport, Shostak and Pease, The Byzantine Generals Problem (1982), section 6",
      sourceUrl: "https://lamport.azurewebsites.net/pubs/byz.pdf",
    },
  ],
  alternatives: [
    {
      name: "래프트",
      slug: "raft",
      reason:
        "멈춤 장애만 견디는 합의입니다. 서버는 멈추는 방식으로만 장애가 난다고 가정하고 과반이 살아 있으면 동작해, 서버 2f+1대로 f대의 장애를 견딥니다. 거짓 메시지를 보내는 노드는 견디지 못합니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "비잔틴 장애를 견디는 쿼럼은 과반보다 커야 합니다. Dwork, Lynch, Stockmeyer의 표에서 부분 동기일 때 필요한 프로세서 수는 멈춤 장애 t개에 2t+1, 비잔틴 장애 t개에 3t+1입니다.",
    },
    {
      name: "FLP 불가능성",
      slug: "flp-impossibility",
      reason:
        "합의의 다른 한계입니다. 비잔틴 장군 문제는 동기 시스템에서 거짓 메시지를 다루고, FLP는 비동기 시스템에서 멈춤 장애 하나만으로도 항상 끝나는 합의가 없음을 보입니다.",
    },
    {
      name: "팍소스",
      slug: "paxos",
      reason:
        "비잔틴이 아닌 모델의 합의입니다. Paxos Made Simple은 프로세스가 멈추거나 다시 시작할 수 있고 메시지가 늦거나 사라질 수 있지만 변조되지는 않는다고 가정합니다.",
    },
  ],
};
