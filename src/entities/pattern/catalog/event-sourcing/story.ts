import type { SceneId } from "@/entities/pattern/catalog/event-sourcing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/event-sourcing.tsv
// 기록한 실행: research/verify/event-sourcing/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "CRUD",
        gloss:
          "데이터를 읽고 고친 뒤 현재 상태를 새 값으로 갱신하는 방식입니다. 저장소에는 최신 상태만 남습니다.",
      },
      {
        term: "이벤트 소싱",
        gloss:
          "상태를 바꾼 일을 이벤트로 차례로 추가해 두고, 현재 상태는 그 이벤트를 재생해 만드는 패턴입니다.",
      },
      {
        term: "스냅숏",
        gloss:
          "스트림의 어느 버전까지 재생한 상태를 저장한 것입니다. 이벤트에서 언제든 다시 만들 수 있는 최적화입니다.",
      },
      {
        term: "낙관적 잠금",
        gloss: "잠그지 않고 쓰되, 읽은 뒤 데이터가 바뀌었으면 쓰기를 거절하는 동시성 제어입니다.",
        slug: "optimistic-locking",
      },
      {
        term: "업캐스팅",
        gloss:
          "옛 형식으로 저장된 이벤트를 읽을 때 새 형식으로 바꾸는 변환입니다. 저장된 이벤트는 그대로 둡니다.",
      },
      {
        term: "시점 조회",
        gloss: "어느 시각까지 기록된 이벤트만 재생해 그때의 상태를 구하는 조회입니다.",
      },
    ],
    chapters: [
      {
        keyword: "CRUD",
        title: "잔액 행을 고쳐 쓰기",
        scene: "overwrite",
        body: [
          "가장 흔한 방식은 **CRUD**입니다. 앱이 행을 읽고, 값을 바꾸고, 현재 상태를 새 값으로 갱신합니다. 단순하고 빠르지만 저장소에는 최신 상태만 남습니다. Azure 설계 지침은 감사 로그를 따로 두지 않으면 데이터 이력을 잃는다고 설명합니다.",
          "이 장면에서 A와 B가 잔액 100을 함께 읽고 각각 70과 50을 출금합니다. 이 시뮬레이션에서 두 출금이 모두 통과했고 행에는 50이 남았습니다. A의 쓰기는 [갱신 손실](lost-update)로 사라졌습니다. PostgreSQL 17.12에서 같은 순서를 기록한 로컬 실행도 100,000원에서 70,000원과 50,000원 출금을 모두 받아들인 뒤 잔액 50,000원, 행 1개로 끝났습니다.",
        ],
        note: {
          kind: "limit",
          text: "행에는 마지막 값만 남아서 무엇이 왜 바뀌었는지 알 수 없습니다. 그렇다면 값을 덮어쓰지 않고 일어난 일을 차례로 쌓으면 어떨까요?",
        },
      },
      {
        keyword: "이벤트 소싱",
        title: "변경을 이벤트로 쌓고 재생하기",
        scene: "replay",
        body: [
          "**이벤트 소싱**은 애플리케이션 상태의 모든 변경을 이벤트의 순서로 남깁니다. Fowler의 정의입니다. 이벤트는 추가만 하는 저장소에 쌓이고, 이 저장소가 원본 기록입니다. 엔티티마다 자기 __이벤트 스트림__이 있고, 현재 상태는 그 스트림을 처음부터 재생해 만듭니다. Azure 지침은 이 재생을 rehydration이라고 부릅니다.",
          "이 장면은 계좌 개설, 입금 100, 출금 30, 입금 5를 추가한 뒤 처음부터 접습니다. 이 시뮬레이션에서 이벤트 4개로 잔액 75가 나왔습니다. 기록한 실행의 event-store.sql은 (stream_id, version)에 유일 제약을 걸고, events 행의 UPDATE와 DELETE를 트리거로 거절했습니다(SQLSTATE 23001).",
        ],
        note: {
          kind: "cost",
          text: "상태를 얻을 때마다 스트림을 재생합니다. 기록한 실행에서 한 스트림을 Go로 읽어 접는 데 이벤트 1,000개는 1.76ms, 10,000개는 8.24ms, 100,000개는 77.28ms, 1,000,000개는 708.37ms가 걸렸습니다(5번 실행의 중앙값). 그렇다면 매번 처음부터 읽지 않으려면 어떻게 할까요?",
        },
      },
      {
        keyword: "스냅숏",
        title: "스냅숏부터 재생하기",
        scene: "snapshot",
        body: [
          "**스냅숏**은 스트림의 어느 버전까지 재생한 상태를 저장한 것입니다. Azure 지침은 N개 이벤트마다 스냅숏을 만들고, 읽을 때는 최근 스냅숏을 불러온 뒤 그 뒤의 이벤트만 재생하라고 안내합니다. 스냅숏은 최적화일 뿐이고 원본은 여전히 이벤트 스트림이라서, 스냅숏은 언제든 다시 만들 수 있습니다.",
          "이 장면은 이벤트 10개에 4개마다 스냅숏이 있습니다. 이 시뮬레이션에서 v8 스냅숏부터 시작해 10개 중 2개만 읽고 같은 잔액에 닿았습니다. 기록한 실행에서 이벤트 100,500개 스트림을 처음부터 읽으면 86.53ms, 1,000개마다 둔 스냅숏 100개 중 마지막부터 읽으면 이벤트 500개, 1.50ms였고 두 상태는 같았습니다.",
        ],
        note: {
          kind: "limit",
          text: "읽기는 빨라졌지만 쓰기는 아직 무방비입니다. 두 요청이 같은 버전을 읽고 동시에 이벤트를 추가하면 어떻게 될까요?",
        },
      },
      {
        keyword: "낙관적 잠금",
        title: "예상 버전으로 동시 추가 거절하기",
        scene: "conflict",
        body: [
          "명령 핸들러는 스트림을 재생해 규칙을 확인한 뒤 이벤트를 추가합니다. 두 핸들러가 같은 상태를 읽으면 둘 다 통과할 수 있습니다. 이벤트 저장소는 **낙관적 잠금**으로 이를 막습니다. 쓰는 쪽이 읽은 버전을 함께 보내고, 그사이 스트림이 바뀌었으면 추가를 거절합니다. 거절된 쪽은 다시 읽고, 다시 판단하고, 다시 시도합니다.",
          "이 장면에서 B는 v1을 읽었지만 A가 먼저 v2를 추가했습니다. 이 시뮬레이션에서 B는 거절되고, 다시 읽은 잔액 30으로는 50을 출금할 수 없어 멈춥니다. 기록한 실행도 같은 순서에서 B가 SQLSTATE 40001을 받았습니다. event-store.sql이 버전이 다를 때 serialization_failure 코드로 올리는 wrong expected version 오류입니다. 두 추가가 동시에 진행되면 버전 확인을 둘 다 통과합니다. 이때는 유일 제약이 막아서, B는 A가 커밋할 때까지 기다린 뒤 23505를 받았습니다.",
        ],
        note: {
          kind: "cost",
          text: "충돌이 잦으면 재시도가 늘어납니다. 기록한 실행에서 8개 쓰기가 250건씩 추가하는 동안 거절이 40001로 9,246번, 23505로 2,248번 났습니다. 이 횟수는 실행마다 다릅니다. 그런데 이벤트는 고치지 않는다면, 이벤트의 형식이 바뀔 때는 어떻게 할까요?",
        },
      },
      {
        keyword: "업캐스팅",
        title: "옛 형식의 이벤트를 읽을 때 바꾸기",
        scene: "upcast",
        body: [
          "이벤트 저장소는 영구적인 원본이라서 이벤트 데이터를 고치지 않습니다. 형식이 바뀌면 이미 쌓인 이벤트와 새 형식을 맞추기 어렵습니다. Azure 지침은 모르는 필드를 무시하는 관대한 역직렬화, 이벤트 버전 표시, **업캐스팅**을 함께 쓰고, 저장된 이벤트를 새 형식으로 다시 쓰는 방법은 감사 기록을 해치므로 마지막 수단으로 두라고 합니다.",
          "이 장면은 금액을 amount로 담던 스키마 s1 이벤트 3개와 money로 담는 s2 이벤트 2개를 두 번 재생합니다. 셀 위의 v는 스트림 버전, 아래의 s는 스키마 버전입니다. 이 시뮬레이션에서 s2만 아는 코드는 s1 금액을 0으로 읽어 잔액 20을, 업캐스터를 거친 재생은 50을 냈습니다. 기록한 실행에서 s1 300개와 s2 200개 입금은 업캐스터 없이 200,000원, 업캐스터와 함께 500,000원이었고, s1 행 300개는 저장된 그대로 남았습니다.",
        ],
        note: {
          kind: "cost",
          text: "저장된 행은 바뀌지 않으므로 업캐스터는 그 행이 남아 있는 동안 읽을 때마다 돌아갑니다. Marten 문서도 이 점을 짚습니다. 그렇다면 지우지도 고치지도 않는 이벤트로 얻는 것은 무엇일까요?",
        },
      },
      {
        keyword: "시점 조회",
        title: "과거 시점의 상태 다시 계산하기",
        scene: "temporal",
        body: [
          "이벤트가 모두 남아 있으므로 어느 시각까지의 이벤트만 재생하면 그때의 상태가 나옵니다. Fowler는 이것을 **시점 조회**(temporal query)라 부르고, 상태를 버리고 다시 만드는 일, 잘못된 과거 이벤트의 결과를 다시 계산하는 일과 함께 이 패턴의 장점으로 듭니다.",
          "이 장면은 11:30 이전에 기록된 이벤트만 재생합니다. 이 시뮬레이션에서 v3까지 읽어 잔액 70이 나왔고, 지금 잔액은 75입니다. 기록한 실행에서 recorded_at으로 자른 같은 스트림은 10:30에 100,000원, 11:30에 70,000원, 12:30에 75,000원이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "이벤트 저장소는 스트림 ID로 읽을 때 강합니다. Azure 지침은 SQL처럼 이벤트를 질의하는 표준 방법이 없고 스트림을 재생해야 상태를 알 수 있다고 설명합니다. 여러 계좌를 가로지르는 조회는 이벤트로 만든 별도의 읽기 모델이 맡고, 이것이 [CQRS](cqrs)입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "CRUD",
        gloss:
          "Reading data, changing it and updating the current state with the new values. The store keeps only the latest state.",
      },
      {
        term: "Event sourcing",
        gloss:
          "A pattern that appends every change as an event and builds the current state by replaying those events.",
      },
      {
        term: "Snapshot",
        gloss:
          "The state replayed up to a version of a stream, saved. An optimization that can always be rebuilt from the events.",
      },
      {
        term: "Optimistic locking",
        gloss:
          "Concurrency control that writes without locking and rejects the write if the data changed since it was read.",
        slug: "optimistic-locking",
      },
      {
        term: "Upcasting",
        gloss:
          "Converting an event stored in an old shape to the current shape as it is read. The stored event stays as it is.",
      },
      {
        term: "Temporal query",
        gloss: "Replaying only the events recorded up to a time to get the state at that time.",
      },
    ],
    chapters: [
      {
        keyword: "CRUD",
        title: "Overwrite the balance row",
        scene: "overwrite",
        body: [
          "The common approach is **CRUD**: the application reads a row, modifies it and updates the current state with the new values. It is straightforward and fast, but the store keeps only the latest state. Azure's design guidance says that without a separate audit log you lose data history.",
          "In this scene A and B both read the balance 100 and withdraw 70 and 50. In this simulation both withdrawals went through and the row ended at 50. A's write was a [lost update](lost-update). A local run recorded on PostgreSQL 17.12 in the same order also accepted withdrawals of 70,000 and 50,000 won from 100,000 and ended with a balance of 50,000 in one row.",
        ],
        note: {
          kind: "limit",
          text: "The row holds only its last value, so nothing says what changed or why. So what if we stopped overwriting values and appended what happened instead?",
        },
      },
      {
        keyword: "Event sourcing",
        title: "Append changes as events and replay them",
        scene: "replay",
        body: [
          "**Event sourcing** captures all changes to an application state as a sequence of events, in Fowler's words. Events go into an append-only store, which is the system of record. Each entity has its own __event stream__, and its current state comes from replaying that stream from the start. Azure's guidance calls this replay rehydration.",
          "This scene appends Opened, a deposit of 100, a withdrawal of 30 and a deposit of 5, then folds them from the first. In this simulation four events gave a balance of 75. In the recorded run, event-store.sql put a unique constraint on (stream_id, version) and a trigger refused UPDATE and DELETE on events rows (SQLSTATE 23001).",
        ],
        note: {
          kind: "cost",
          text: "Every load replays the stream. In the recorded runs, reading and folding one stream in Go took 1.76 ms for 1,000 events, 8.24 ms for 10,000, 77.28 ms for 100,000 and 708.37 ms for 1,000,000 (median of five runs). So how do we avoid reading from the start every time?",
        },
      },
      {
        keyword: "Snapshot",
        title: "Replay from a snapshot",
        scene: "snapshot",
        body: [
          "A **snapshot** saves the state replayed up to a version of a stream. Azure's guidance says to create snapshots at intervals such as every N events; to load, read the most recent snapshot and replay only the events after it. A snapshot is an optimization, not a replacement for the stream: the stream stays the source of truth and snapshots can be regenerated from it at any time.",
          "This scene has ten events with a snapshot every four. In this simulation the load starts from the v8 snapshot, reads 2 of the 10 events and reaches the same balance. In the recorded runs, reading a stream of 100,500 events from the start took 86.53 ms; starting from the last of 100 snapshots taken every 1,000 events read 500 events in 1.50 ms, with the same state.",
        ],
        note: {
          kind: "limit",
          text: "Reads got faster, but writes are still unguarded. What happens when two requests read the same version and append at the same time?",
        },
      },
      {
        keyword: "Optimistic locking",
        title: "Reject concurrent appends by expected version",
        scene: "conflict",
        body: [
          "A command handler replays the stream to check its rules, then appends. Two handlers that load the same state can both pass. Event stores stop this with **optimistic locking**: the writer sends the version it read, and the store rejects the append if the stream changed since. The rejected handler reloads, reevaluates and retries.",
          "In this scene B read v1, but A appended v2 first. In this simulation B is rejected, and after reloading, a balance of 30 can't cover 50, so it stops. The recorded run gave B SQLSTATE 40001 in the same order: event-store.sql raises its wrong expected version error with the serialization_failure code. When the two appends are in flight at once, both pass the version check; the unique constraint stops them, and B waited until A committed and then got 23505.",
        ],
        note: {
          kind: "cost",
          text: "Frequent conflicts mean more retries. In the recorded run, while eight writers appended 250 events each, appends were refused 9,246 times with 40001 and 2,248 times with 23505; the counts vary from run to run. And if events are never changed, what happens when their shape changes?",
        },
      },
      {
        keyword: "Upcasting",
        title: "Convert old events as they are read",
        scene: "upcast",
        body: [
          "The event store is the permanent source of information, so event data is never updated. When the schema changes, it can be hard to combine stored events with the new version. Azure's guidance lists tolerant deserialization, event versioning and **upcasting**, and calls rewriting stored events to the new schema a last resort because it undermines the audit trail.",
          "This scene replays three schema s1 events, which hold the amount as amount, and two s2 events, which hold it as money, twice. The v above a cell is the stream version; the s below it is the schema version. In this simulation code that knows only s2 read the s1 amounts as 0 and got 20; the replay through the upcaster got 50. In the recorded run, 300 s1 and 200 s2 deposits gave 200,000 won without the upcaster and 500,000 won with it, and the 300 s1 rows stayed as stored.",
        ],
        note: {
          kind: "cost",
          text: "Because the stored rows never change, the upcaster runs on every read for as long as they exist, as the Marten docs point out. So what do we get from events that are never deleted or changed?",
        },
      },
      {
        keyword: "Temporal query",
        title: "Recompute the state at a past time",
        scene: "temporal",
        body: [
          "Since every event is kept, replaying only the events up to a time gives the state at that time. Fowler calls this a **temporal query** and lists it with complete rebuild and event replay, recomputing the consequences of an incorrect past event, as advantages of the pattern.",
          "This scene replays only the events recorded before 11:30. In this simulation it reads through v3 and gets 70, while the current balance is 75. In the recorded run, the same stream cut by recorded_at gave 100,000 won at 10:30, 70,000 at 11:30 and 75,000 at 12:30.",
        ],
        note: {
          kind: "cost",
          text: "An event store is good at reading by stream ID. Azure's guidance says there is no standard mechanism such as SQL queries for reading events, and the state is known only by replaying a stream. Queries across many accounts go to a separate read model built from the events: that is [CQRS](cqrs).",
        },
      },
    ],
  },
};
