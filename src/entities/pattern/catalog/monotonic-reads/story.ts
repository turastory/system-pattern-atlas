import type { SceneCase } from "@/entities/pattern/catalog/monotonic-reads/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/monotonic-reads.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/monotonic-reads에서 PostgreSQL 17.12로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded case the chapter's animation replays. */
  readonly scene: SceneCase;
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
        term: "단조 읽기",
        gloss:
          "한 프로세스가 읽은 상태보다 이전 상태를 그 프로세스의 뒤이은 읽기가 돌려주지 않는다는 보장입니다.",
      },
      {
        term: "자기 쓰기 읽기",
        gloss: "한 사용자가 쓴 값을 그 사용자의 뒤이은 읽기가 반드시 본다는 보장입니다.",
        slug: "read-your-writes",
      },
      {
        term: "부하 분산",
        gloss: "읽기를 여러 복제본에 나눠 보내는 일입니다. 복제본마다 지연이 다를 수 있습니다.",
      },
      {
        term: "고정 복제본",
        gloss:
          "한 사용자의 읽기를 늘 같은 복제본으로 보내는 방식입니다. 스티키 세션이라고도 합니다.",
      },
      {
        term: "LSN 하한",
        gloss:
          "읽는 클라이언트가 이미 읽은 복제본의 WAL 재생 위치 중 가장 높은 값입니다. 다음 읽기는 이 위치 이상을 재생한 복제본에서만 합니다.",
      },
    ],
    chapters: [
      {
        keyword: "단조 읽기",
        title: "한 복제본에서만 읽기",
        scene: "one-replica",
        body: [
          "**단조 읽기**는 한 프로세스가 어떤 상태를 읽었다면, 그 뒤의 읽기가 그보다 이전 상태를 돌려주지 않는다는 보장입니다. 읽기가 뒤로 가지 않습니다. 다른 프로세스의 읽기에는 적용하지 않습니다. Terry와 동료들이 1994년 Bayou 논문에서 **자기 쓰기 읽기**와 함께 제안했습니다.",
          "이 장면의 작성자는 PostgreSQL 17.12 프라이머리에서 0.4초마다 값을 1씩 올리고, 읽는 클라이언트는 0.4초마다 r2에서만 읽습니다. r2는 커밋을 1.5초 늦게 재생합니다. 읽는 클라이언트는 0, 0, 0, 0, 1, 2, 3, 4를 읽었습니다. 값은 늦지만 뒤로 가지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "Vogels는 클라이언트가 늘 같은 서버로 가면 단조 읽기를 지키기 쉽다고 설명합니다. 그런데 읽기를 여러 복제본에 나누면 복제본마다 지연이 다릅니다. 그렇다면 복제본을 번갈아 읽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "부하 분산",
        title: "복제본을 번갈아 읽다 뒤로 가는 값",
        scene: "round-robin",
        body: [
          "이 장면은 **부하 분산**기가 읽기를 r1과 r2에 번갈아 보내는 기록입니다. r1은 바로 재생하고 r2는 1.5초 늦게 재생합니다. 읽는 클라이언트는 1, 0, 3, 0, 5, 2, 7, 4를 읽었고, 8번 중 4번이 이미 본 값보다 작았습니다.",
          "Terry와 동료들은 달력에서 방금 추가하거나 지운 회의가 나타났다 사라지는 예를 듭니다. Azure Cosmos DB 문서도 [최종 일관성](eventual-consistency)에서는 클라이언트가 예전에 읽은 값보다 오래된 값을 읽을 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "복제본마다 지연이 다르면 어느 복제본에 가느냐에 따라 읽은 상태가 오락가락합니다. 그렇다면 사용자마다 복제본 하나를 정해 두면 어떨까요?",
        },
      },
      {
        keyword: "고정 복제본",
        title: "고정한 복제본이 죽으면 뒤로 가는 값",
        scene: "sticky-failover",
        body: [
          "사용자를 **고정 복제본** 하나에 붙이면 1장처럼 뒤로 가지 않습니다. 이 장면에서 읽는 클라이언트는 r1에 붙어 1, 2, 3, 4를 읽었습니다.",
          "1.5초에 r1을 docker kill로 멈췄습니다. 다음 읽기는 r1 연결이 실패해 r2로 넘어갔고, 1, 2, 3을 읽었습니다. 장애 조치 뒤 세 번이 이미 본 4보다 작았습니다.",
        ],
        note: {
          kind: "limit",
          text: "Vogels도 같은 서버에 붙이면 부하 분산과 장애 대응이 어려워진다고 설명합니다. 고정은 그 복제본이 살아 있는 동안만 보장합니다. 그렇다면 어디까지 읽었는지를 읽는 클라이언트가 들고 다니면 어떨까요?",
        },
      },
      {
        keyword: "LSN 하한",
        title: "읽은 위치까지 따라온 복제본에서만 읽기",
        scene: "lsn-floor-failover",
        body: [
          "읽는 클라이언트가 읽을 때마다 그 복제본의 pg_last_wal_replay_lsn()을 받아 가장 높은 값을 **LSN 하한**으로 둡니다. 다른 복제본에서 읽기 전에는 그 복제본이 하한 이상을 재생했는지 확인하고, 아니면 기다립니다. Bayou의 세션 관리자도 세션이 읽은 쓰기를 모두 가진 서버를 찾을 때까지 서버를 바꿔 묻습니다.",
          "이 장면은 이 항목의 TypeScript 예제를 그대로 실행한 기록입니다. 앞 장과 같이 1.5초에 r1을 멈췄습니다. 다섯 번째 읽기는 r2에서 18번 확인하며 933ms를 기다린 뒤 4를 읽었고, 뒤로 간 읽기는 없었습니다. 여섯, 일곱 번째 읽기는 정한 시각이 이미 지나 다섯 번째 바로 뒤에 이어서 했습니다.",
        ],
        note: {
          kind: "cost",
          text: "읽기가 복제본이 따라올 때까지 기다리고, 받은 값도 최신은 아닙니다. 이 기록에서 프라이머리가 8을 커밋한 뒤에도 읽는 클라이언트는 r2에서 4를 읽었습니다. 하한은 세션과 함께 저장해야 하고, 하한에 이른 복제본이 없으면 프라이머리에서 읽거나 실패로 돌려야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Monotonic reads",
        gloss:
          "Once a process has read a state, its later reads never return a state from before it.",
      },
      {
        term: "Read your writes",
        gloss: "Once a user writes a value, that user's later reads observe it.",
        slug: "read-your-writes",
      },
      {
        term: "Load balancing",
        gloss: "Sending reads to several replicas. Each replica can lag by a different amount.",
      },
      {
        term: "Sticky replica",
        gloss:
          "Sending one user's reads to the same replica every time; also called a sticky session.",
      },
      {
        term: "LSN floor",
        gloss:
          "The highest WAL replay position among the replicas a reader has read from. The next read only goes to a replica that has replayed at least that far.",
      },
    ],
    chapters: [
      {
        keyword: "Monotonic reads",
        title: "Read from one replica only",
        scene: "one-replica",
        body: [
          "**Monotonic reads** means that once a process has read a state, its later reads cannot return a state from before it. Reads don't go backwards. It does not apply to other processes' reads. Terry and colleagues proposed it together with **read your writes** in the 1994 Bayou paper.",
          "In this scene a writer bumps a counter on a PostgreSQL 17.12 primary every 0.4 s, and a reader reads it every 0.4 s, always on r2. r2 replays each commit 1.5 s late. The reader read 0, 0, 0, 0, 1, 2, 3, 4: late, but never backwards.",
        ],
        note: {
          kind: "limit",
          text: "Vogels notes that if a client always goes to the same server, monotonic reads are easy to guarantee. But once reads are spread over several replicas, each one lags differently. So what happens when the reader alternates between replicas?",
        },
      },
      {
        keyword: "Load balancing",
        title: "Alternate replicas and the value goes back",
        scene: "round-robin",
        body: [
          "This scene records **load balancing** that sends reads to r1 and r2 in turn. r1 replays at once and r2 1.5 s late. The reader read 1, 0, 3, 0, 5, 2, 7, 4: 4 reads out of 8 were lower than a value it had already seen.",
          "Terry and colleagues give a calendar where recently added or deleted meetings appear to come and go. The Azure Cosmos DB docs also say that with [eventual consistency](eventual-consistency) a client might read values older than those it read in the past.",
        ],
        note: {
          kind: "limit",
          text: "With replicas lagging by different amounts, the state the reader sees depends on which replica it hits. So what if each user stuck to one replica?",
        },
      },
      {
        keyword: "Sticky replica",
        title: "The sticky replica dies and the value goes back",
        scene: "sticky-failover",
        body: [
          "Sticking each user to one **sticky replica** keeps reads from going back, as in the first scene. Here the reader stuck to r1 and read 1, 2, 3, 4.",
          "At 1.5 s r1 was stopped with docker kill. The next read failed on r1's connection and moved to r2, which returned 1, 2, 3. After the failover, three reads were lower than the 4 already seen.",
        ],
        note: {
          kind: "limit",
          text: "Vogels, too, notes that sticking to one server makes load balancing and fault tolerance harder. Stickiness only holds while that replica lives. So what if the reader carried how far it has read?",
        },
      },
      {
        keyword: "LSN floor",
        title: "Read only on a replica that has caught up",
        scene: "lsn-floor-failover",
        body: [
          "After each read the reader takes that replica's pg_last_wal_replay_lsn() and keeps the highest one as its **LSN floor**. Before reading on another replica it checks that the replica has replayed at least that far, and waits if not. Bayou's session manager likewise keeps trying servers until it finds one that has every write the session has read.",
          "This scene records the entry's TypeScript example running as is. As before, r1 was stopped at 1.5 s. The fifth read checked r2 18 times and waited 933 ms, then read 4; no read went back. The sixth and seventh reads were already past their slots, so they ran right after the fifth.",
        ],
        note: {
          kind: "cost",
          text: "The read waits for a replica to catch up, and what it gets is still not the latest. In this recording the reader read 4 on r2 after the primary had committed 8. The floor must be stored with the session, and if no replica reaches it, the read must go to the primary or fail.",
        },
      },
    ],
  },
};
