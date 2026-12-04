import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/monotonic-reads.tsv
// 실행 기록: research/verify/monotonic-reads (PostgreSQL 17.12, evidence/verify/monotonic-reads)
export const guide: PatternGuide = {
  origin:
    "Douglas Terry와 동료들이 1994년 Xerox PARC의 Bayou 프로젝트에서 쓴 「Session Guarantees for Weakly Consistent Replicated Data」에서 이름이 나왔습니다. 네 가지 세션 보장 중 하나로, 세션의 읽기 R1 뒤의 읽기 R2는 R1이 본 쓰기를 모두 가진 서버에서 해야 한다는 조건입니다. 세션 관리자가 세션의 읽기 집합을 버전 벡터로 들고 다니며 서버가 그 집합을 모두 가졌는지 확인합니다. Werner Vogels는 「Eventually Consistent」에서 한 번 본 값보다 이전 값을 다시 돌려주지 않는 성질로 소개했습니다.",
  whenToUse: [
    "같은 화면을 새로 고치며 계속 볼 때. Terry와 동료들은 달력 프로그램이 내용이 다른 서버를 오가며 새로 고치면, 방금 추가하거나 지운 회의가 나타났다 사라지는 예를 듭니다. Vogels는 단조 읽기와 자기 쓰기 읽기를 실무에서 가장 바라는 두 성질로 꼽습니다.",
    "앞선 읽기 결과로 다음 요청을 만들 때. Terry와 동료들의 예에서 메일 목록을 읽은 뒤 그 메일이 아직 없는 서버에 본문을 요청하면, 메일이 없다는 잘못된 답을 받을 수 있습니다.",
    "읽기를 지연이 다른 여러 복제본에 나눌 때. 이 항목의 실행에서 바로 재생하는 복제본과 1.5초 늦게 재생하는 복제본을 번갈아 읽자 8번 중 4번이 이미 본 값보다 작았습니다(PostgreSQL 17.12). Azure Cosmos DB 문서도 최종 일관성 읽기가 예전에 읽은 값보다 오래된 값을 돌려줄 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "최신 값을 봐야 할 때. 단조 읽기는 뒤로 가지 않는다는 것만 보장합니다. 이 항목의 실행에서 한 복제본에서만 읽은 쪽은 뒤로 가지 않았지만, 프라이머리가 8을 커밋한 뒤 4를 읽었습니다. 모든 읽기가 완료된 쓰기를 봐야 하면 선형화 가능성이 필요합니다.",
    "자기 쓰기를 봐야 할 때. 단조 읽기의 기준은 이미 읽은 값이라, 쓰기만 하고 아직 읽지 않은 값은 보장 밖입니다. 쓴 직후 그 값을 봐야 하면 자기 쓰기 읽기를 함께 씁니다.",
    "여러 사용자 사이의 순서가 중요할 때. 단조 읽기는 같은 프로세스의 읽기에만 적용합니다. 다른 사람이 본 원인을 나도 먼저 봐야 하면 인과적 일관성이 필요합니다.",
  ],
  cases: [
    {
      title: "Bayou: 세션 관리자의 서버 선택",
      scenario:
        "읽기 전에 그 세션이 읽은 쓰기를 모두 가진 서버를 고릅니다. 세션 관리자는 읽기 집합이 서버의 데이터베이스에 포함되는지 확인하고, 통과하는 서버를 찾을 때까지 다른 서버를 시도합니다. 맞는 서버가 없으면 보장을 줄 수 없다고 알립니다.",
      sourceLabel: "Terry et al.: Session Guarantees for Weakly Consistent Replicated Data (1994)",
      sourceUrl:
        "https://www.cs.cornell.edu/courses/cs734/2000FA/cached%20papers/SessionGuaranteesPDIS_1.html",
    },
    {
      title: "Kubernetes API: resourceVersion",
      scenario:
        "이미 본 resourceVersion을 넘겨 더 오래된 상태를 받지 않습니다. resourceVersion을 0으로 주면 아무 버전이나 돌려줄 수 있어, 클라이언트가 이전에 본 것보다 훨씬 오래된 버전이 올 수 있다고 문서가 경고합니다. get 요청과 resourceVersionMatch=NotOlderThan을 준 list 요청에서 0이 아닌 값은 그 버전보다 오래되지 않은 데이터를 돌려줍니다.",
      sourceLabel: "Kubernetes docs: API Concepts, Resource versions",
      sourceUrl: "https://kubernetes.io/docs/reference/using-api/api-concepts/",
    },
    {
      title: "MongoDB: 인과적 일관성 세션",
      scenario:
        "클라이언트 세션 안에서 앞선 읽기보다 이전 상태를 돌려주지 않습니다. 세션이 각 연산의 operation time과 cluster time을 추적하고, majority 읽기와 majority 쓰기에서 자기 쓰기 읽기, 단조 읽기, 단조 쓰기, Writes Follow Reads를 모두 보장합니다. 한 세션의 연산은 한 번에 한 스레드만 실행해야 합니다.",
      sourceLabel: "MongoDB Manual: Read Isolation, Consistency, and Recency",
      sourceUrl: "https://www.mongodb.com/docs/manual/core/read-isolation-consistency-recency/",
    },
    {
      title: "Azure Cosmos DB: 세션 토큰",
      scenario:
        "최종 일관성 읽기는 예전에 읽은 값보다 오래된 값을 돌려줄 수 있습니다. 클라이언트가 한 리전의 네 복제본 중 아무 하나에서 읽기 때문입니다. 세션 일관성에서는 클라이언트가 세션 토큰을 최소 버전 경계로 보내고, 복제본에 그 토큰만큼의 데이터가 없으면 다른 복제본이나 리전에 다시 묻습니다. 현재 문서는 세션 일관성의 보장을 자기 쓰기 읽기와 Writes Follow Reads로 적고, 토큰은 쓰기마다 갱신된다고 설명합니다.",
      sourceLabel: "Azure Cosmos DB docs: Consistency level choices",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels",
    },
  ],
  alternatives: [
    {
      name: "자기 쓰기 읽기",
      slug: "read-your-writes",
      reason:
        "기준이 이미 읽은 값이 아니라 내 쓰기일 때 함께 씁니다. 쓴 뒤 그 위치를 기억해 복제본이 따라왔는지 확인하는 구조가 같습니다.",
    },
    {
      name: "인과적 일관성",
      slug: "causal-consistency",
      reason:
        "다른 사용자의 쓰기 사이 순서도 지켜야 할 때 씁니다. 원인이 된 쓰기를 결과보다 먼저 보게 하며, MongoDB 인과적 일관성 세션은 단조 읽기를 포함한 네 보장을 함께 줍니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "읽기가 늦지도 않아야 할 때 씁니다. 모든 읽기가 완료된 마지막 쓰기를 보므로 단조 읽기도 따라오지만, 분할 중에는 일부 노드가 답하지 못합니다.",
    },
    {
      name: "최종 일관성",
      slug: "eventual-consistency",
      reason:
        "값이 잠시 오락가락해도 될 때 씁니다. 새 쓰기가 멈추면 결국 같아진다는 것만 보장하므로 복제본 고정이나 대기가 없습니다.",
    },
  ],
};
