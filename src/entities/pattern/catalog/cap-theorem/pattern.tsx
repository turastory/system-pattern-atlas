import type { Pattern } from "@/entities/pattern/model/pattern";

export const capTheoremPattern: Pattern = {
  slug: "cap-theorem",
  name: "CAP Theorem",
  nameKo: "CAP 정리",
  aliases: [
    "Brewer's theorem",
    "브루어의 정리",
    "CAP",
    "consistency availability partition tolerance",
    "CP",
    "AP",
    "일관성 가용성 분할 내성",
  ],
  kind: "law",
  category: "distributed-theorems",
  summary:
    "네트워크 분할 중에는 선형화 가능한 일관성과 모든 요청에 응답하는 가용성을 함께 보장할 수 없습니다",
  description:
    "복제된 데이터에 대한 정리로, 네트워크가 메시지를 잃을 수 있으면 모든 요청에 응답하면서 선형화 가능성까지 지키는 읽기/쓰기 객체를 만들 수 없다는 내용입니다. Brewer가 2000년에 추측으로 내놓았고 Gilbert와 Lynch가 2002년에 증명했습니다. 선택은 분할 중에만 생깁니다. 과반이 없는 쪽이 답하지 않거나(CP, MySQL Group Replication은 트랜잭션을 막아 둡니다) 자기 상태로 답하고 나중에 합칩니다(AP, Amazon Dynamo는 장바구니를 합칩니다). Brewer는 2012년 글에서 '셋 중 둘'이라는 표현이 오해를 부른다고 바로잡았고, Abadi의 PACELC는 분할이 없을 때의 지연과 일관성 선택을 더합니다. go test 안에서 카운터를 복제본 셋에 복제하고 하나를 떼어 내, CP, 마지막 쓰기 승리, 개수 합치기의 응답 수, 옛 값 읽기, 잃은 증가를 잰 로컬 실행 기록과, mysqld 8.0.34로 검사한 Group Replication 설정을 함께 보여 줍니다.",
  tags: ["MySQL Group Replication", "Amazon Dynamo", "CRDT", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/cap-theorem/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/cap-theorem/CapTheoremStory").then((m) => m.CapTheoremStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cap-theorem/CapTheoremThumbnail").then(
      (m) => m.CapTheoremThumbnail,
    ),
  sources: [
    {
      fileName: "capCounter.ts",
      role: "TypeScript (a counter on replicas that a partition splits: CP answers only with a majority, ap-lww keeps the latest stamp on heal, ap-merge adds per-replica counts; check replays a history against one sequential counter; the story's scenes and the replay of the recorded runs use it)",
      language: "typescript",
      load: () => import("@/snippets/cap-theorem/capCounter.ts?raw"),
    },
    {
      fileName: "cap.go",
      role: "Go (the same counter and check; the recorded lab runs 300 requests on it inside go test with replica r3 cut off for ticks 100 to 199)",
      language: "go",
      load: () => import("@/snippets/cap-theorem/cap.go?raw"),
    },
    {
      fileName: "group-replication.cnf",
      role: "MySQL 8.0 Group Replication member: group_replication_unreachable_majority_timeout, autorejoin_tries and exit_state_action, what a member does after losing the majority; passed mysqld 8.0.34 --validate-config in the recorded run",
      language: "config",
      load: () => import("@/snippets/cap-theorem/group-replication.cnf?raw"),
    },
  ],
};
