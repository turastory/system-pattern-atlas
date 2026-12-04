import { DEFAULT_PARAMS, type Params } from "@/entities/pattern/catalog/time-ordered-id/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/time-ordered-id.tsv (guide.ts와 같은 주장만 씁니다)
// 마지막 장면은 research/verify/time-ordered-id에서 PostgreSQL 18로 기록한 실행이고, 나머지는 모델입니다.

/** A model run of the id schemes, or the recorded PostgreSQL run. */
export type StoryScene = Params | "pg";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  sequence: { ...DEFAULT_PARAMS, scheme: "sequence" },
  random: { ...DEFAULT_PARAMS, scheme: "random" },
  time: DEFAULT_PARAMS,
  burst: { ...DEFAULT_PARAMS, scenario: "burst" },
  skew: { ...DEFAULT_PARAMS, scheme: "time-counter", scenario: "burst", skewMs: -5 },
  pg: "pg",
} as const satisfies Record<string, StoryScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "시퀀스",
        gloss: "DB 하나가 1, 2, 3처럼 늘어나는 번호를 나눠 주는 객체입니다.",
      },
      {
        term: "UUIDv4",
        gloss: "버전과 변형 비트를 뺀 122비트를 무작위로 채운 UUID입니다.",
      },
      {
        term: "페이지 분할",
        gloss: "B-트리의 꽉 찬 페이지에 키가 들어올 때 페이지를 둘로 나누는 일입니다.",
      },
      {
        term: "UUIDv7",
        gloss:
          "앞 48비트에 Unix 밀리초 시각을 넣어, 늦게 만든 ID가 뒤로 정렬되게 한 UUID입니다(RFC 9562).",
      },
      {
        term: "단조성",
        gloss: "새로 만든 ID가 앞서 만든 ID보다 늘 큰 성질입니다.",
      },
      {
        term: "k-sorted",
        gloss:
          "정확한 순서는 아니지만 시간 순서에서 크게 벗어나지 않게 정렬된다는 뜻으로, Snowflake README가 쓴 표현입니다.",
      },
      {
        term: "uuidv7()",
        gloss: "PostgreSQL 18에 들어온, UUIDv7을 만드는 내장 함수입니다.",
      },
    ],
    chapters: [
      {
        keyword: "시퀀스",
        title: "한 DB의 시퀀스로 번호 매기기",
        scene: SCENES.sequence,
        body: [
          "가장 단순한 방법은 DB 하나의 **시퀀스**로 1, 2, 3을 매기는 것입니다. 번호가 만든 순서대로 커지므로 새 키는 늘 [B-트리 인덱스](b-tree-index)의 오른쪽 끝에 붙습니다.",
          "이 장면부터 다섯 장면은 실제 DB가 아니라 시뮬레이션 모델이고, 리프 페이지 하나에 키 4개가 들어갑니다. 칸의 숫자는 그 ID를 몇 번째로 만들었는지입니다. 이 시뮬레이션에서 ID 12개가 꽉 찬 페이지 3개를 차례로 채웁니다.",
        ],
        note: {
          kind: "limit",
          text: "번호를 받으려면 모든 노드가 그 DB 하나에 물어야 합니다. Snowflake README는 가용성을 위해 ID를 만드는 머신끼리 조율하지 않아야 한다고 요구합니다. 그렇다면 각 노드가 무작위 값으로 ID를 만들면 어떨까요? 이 방법이 **UUIDv4**입니다.",
        },
      },
      {
        keyword: "UUIDv4",
        title: "노드마다 무작위 UUID 만들기",
        scene: SCENES.random,
        body: [
          "**UUIDv4**는 버전과 변형 비트를 뺀 나머지를 무작위로 채운 UUID입니다. 노드끼리 물어볼 필요가 없지만, 새 키가 인덱스 어디에나 떨어집니다.",
          "꽉 찬 페이지에 키가 들어오면 페이지를 둘로 나누고, 이를 **페이지 분할**이라고 합니다. 이 시뮬레이션은 가운데로 들어온 키에는 페이지를 반으로 나누고, 마지막 페이지 끝을 넘는 키에는 새 페이지를 엽니다. 이 시뮬레이션에서 ID 12개는 페이지 5개에 흩어지고 칸은 60%만 찹니다. RFC 9562는 시간순이 아닌 UUIDv4가 DB 인덱스 지역성이 나쁘고, B-트리에서 성능 영향이 클 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "인덱스가 커지고 새 키가 매번 다른 페이지를 건드립니다. 그렇다면 ID 앞자리에 만든 시각을 넣으면 어떨까요?",
        },
      },
      {
        keyword: "UUIDv7",
        title: "앞자리에 밀리초 시각 넣기",
        scene: SCENES.time,
        body: [
          "**UUIDv7**은 앞 48비트에 Unix 밀리초 시각을 넣고 나머지를 무작위 비트로 채웁니다. RFC 9562는 UUIDv7을 바이트 그대로 정렬해도, 텍스트로 정렬해도 시간순이 되도록 설계했습니다. 늦게 만든 ID가 뒤로 정렬되므로 새 키는 인덱스 오른쪽 끝에 모입니다.",
          "이 시뮬레이션에서는 ID를 2ms 간격으로 만들어 페이지 3개가 순서대로 꽉 찹니다. Twitter의 Snowflake도 같은 생각으로 41비트 밀리초 시각, 10비트 머신 ID, 12비트 시퀀스를 묶은 64비트 ID를 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "앞자리 시각은 밀리초까지만 가릅니다. 그렇다면 한 노드가 같은 밀리초에 ID를 여러 개 만들면 어떻게 될까요?",
        },
      },
      {
        keyword: "단조성",
        title: "같은 밀리초 안에서 섞이는 순서",
        scene: SCENES.burst,
        body: [
          "이 장면에서 n1은 같은 밀리초에 ID 3개를 두 번 만듭니다. 시각 뒤 비트가 무작위라 같은 밀리초의 ID는 무작위 순서로 정렬됩니다. 이 시뮬레이션에서 2번과 3번이 1번보다 앞에, 8번이 7번보다 앞에 놓입니다.",
          "RFC 9562는 새 ID가 앞 ID보다 늘 큰 성질을 **단조성**이라고 부르고, 같은 시각에 묶음으로 만드는 ID도 단조가 되게 하라고 권합니다. 방법으로 시각 바로 뒤 비트를 카운터로 쓰는 Method 1, 무작위 값을 카운터처럼 올리는 Method 2, 밀리초 아래 시각을 넣는 Method 3을 듭니다.",
        ],
        note: {
          kind: "limit",
          text: "카운터는 한 생성기 안에서만 순서를 맞춥니다. 그렇다면 시계가 서로 다른 노드 사이에서는 어떻게 될까요?",
        },
      },
      {
        keyword: "k-sorted",
        title: "카운터를 둬도 노드 사이는 대략적인 순서",
        scene: SCENES.skew,
        body: [
          "이 장면은 노드마다 Method 1 카운터를 둔 생성기를 씁니다. n1이 같은 밀리초에 만든 ID는 이제 순서대로 놓입니다. 그런데 n3의 시계가 5ms 늦어, 이 시뮬레이션에서 n3가 만든 5번, 10번, 12번이 앞서 만든 ID보다 앞에 정렬됩니다. 이 시뮬레이션에서는 페이지 가운데로 들어간 키 때문에 칸도 75%만 찹니다.",
          "Snowflake README는 ID가 대략 시간순일 뿐이라며 **k-sorted**라고 표현합니다. 시계가 뒤로 가면 마지막 ID의 시각을 넘을 때까지 생성을 거부하고, NTP가 시계를 뒤로 돌리지 않는 모드를 권합니다. 노드 사이 인과 순서까지 지키려면 [하이브리드 논리 시계](hybrid-logical-clock)처럼 받은 값보다 크게 맞추는 시계가 필요합니다.",
        ],
        note: {
          kind: "cost",
          text: "시간순 키는 새 쓰기를 키 공간 끝으로 모읍니다. Spanner 문서는 타임스탬프처럼 단조 증가하는 키를 쓰기가 많은 표의 첫 키로 쓰면 새 행이 모두 같은 범위로 가 핫스팟이 생긴다고 경고합니다. 그렇다면 단일 DB의 인덱스에서는 실제로 얼마나 달라질까요?",
        },
      },
      {
        keyword: "uuidv7()",
        title: "PostgreSQL 18에서 인덱스 크기 재기",
        scene: SCENES.pg,
        body: [
          "이 장면은 postgres:18(18.7)로 기록한 실행입니다. 기본 키만 다른 표 세 개에 행 100만 개를 INSERT 1000번으로 넣고, pgstattuple의 pgstatindex로 기본 키 인덱스를 쟀습니다. bigint identity는 22.5MB에 리프 평균 밀도 90.0%, **uuidv7()**은 31.6MB에 90.0%, uuidv4()는 39.3MB에 72.3%였습니다. uuid는 128비트라 키 자체가 8바이트인 bigint보다 큽니다. PostgreSQL은 가장 오른쪽 리프 페이지를 나눌 때 왼쪽 페이지를 fillfactor(B-트리 기본 90)만큼 채워 둡니다. 그래서 늘어나는 키만 받은 두 인덱스는 밀도가 90% 근처입니다.",
          "uuidv7()로 한 문장에서 10만 개를 연달아 만들자 앞 ID보다 작은 ID가 하나도 없었고, 이 ID들은 밀리초 60개에 걸쳐 있었습니다. 같은 방법으로 uuidv4()는 49,969개가 앞 ID보다 작았습니다. PostgreSQL 18 소스 주석은 rand_a 12비트에 밀리초 아래 시각을 넣는 Method 3으로, 같은 백엔드 안에서 값이 늘 커지게 한다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Sequence",
        gloss: "A database object that hands out increasing numbers such as 1, 2, 3.",
      },
      {
        term: "UUIDv4",
        gloss: "A UUID whose 122 bits other than version and variant are random.",
      },
      {
        term: "Page split",
        gloss: "Dividing a full B-tree page in two when a key arrives for it.",
      },
      {
        term: "UUIDv7",
        gloss:
          "A UUID with the Unix time in milliseconds in its first 48 bits, so ids made later sort later (RFC 9562).",
      },
      {
        term: "Monotonicity",
        gloss: "Each new id being greater than every id made before it.",
      },
      {
        term: "k-sorted",
        gloss:
          "Sorted roughly, not exactly, by time; the term the Snowflake README uses for its ids.",
      },
      {
        term: "uuidv7()",
        gloss: "The built-in PostgreSQL 18 function that makes UUIDv7s.",
      },
    ],
    chapters: [
      {
        keyword: "Sequence",
        title: "Number rows with one database's sequence",
        scene: SCENES.sequence,
        body: [
          "The simplest way is to number ids 1, 2, 3 from one database's **sequence**. The numbers grow in the order they are made, so each new key goes at the right end of the [B-tree index](b-tree-index).",
          "This scene and the next four are a simulation model, not a real database, and a leaf page holds four keys. The number in each slot is the order its id was made in. In this simulation twelve ids fill three pages, one after another.",
        ],
        note: {
          kind: "limit",
          text: "Every node has to ask that one database for a number. The Snowflake README requires that, for high availability, machines generating ids do not coordinate with each other. So what if each node made ids from random values? That is **UUIDv4**.",
        },
      },
      {
        keyword: "UUIDv4",
        title: "Make random UUIDs on each node",
        scene: SCENES.random,
        body: [
          "A **UUIDv4** fills every bit except the version and variant with random data. Nodes need not ask anyone, but a new key can land anywhere in the index.",
          "When a key arrives for a full page, the page is divided in two; this is a **page split**. This simulation splits a page in half for a key in its middle, and starts a new page for a key past the end of the last page. In this simulation twelve ids spread over five pages that are 60% full. RFC 9562 explains that UUIDv4, not being time ordered, has poor database index locality, with effects on B-trees that can be dramatic.",
        ],
        note: {
          kind: "limit",
          text: "The index grows and each new key touches a different page. So what if the id started with the time it was made?",
        },
      },
      {
        keyword: "UUIDv7",
        title: "Put the millisecond first",
        scene: SCENES.time,
        body: [
          "A **UUIDv7** puts the Unix time in milliseconds in its first 48 bits and fills the rest with random bits. RFC 9562 designs it to sort by time as raw bytes and as text. Ids made later sort later, so new keys gather at the right end of the index.",
          "In this simulation the ids are made 2 ms apart and three pages fill in order. Twitter's Snowflake follows the same idea with a 64-bit id of a 41-bit millisecond time, a 10-bit machine id and a 12-bit sequence.",
        ],
        note: {
          kind: "limit",
          text: "The time in front only goes down to the millisecond. So what happens when one node makes several ids in the same millisecond?",
        },
      },
      {
        keyword: "Monotonicity",
        title: "Order mixes within one millisecond",
        scene: SCENES.burst,
        body: [
          "In this scene n1 makes three ids in the same millisecond, twice. The bits after the time are random, so ids from one millisecond sort in random order. In this simulation ids 2 and 3 sort before 1, and 8 before 7.",
          "RFC 9562 calls each new id being greater than the last **monotonicity**, and asks implementations to keep ids made in a batch for the same timestamp monotonic too. Its methods are a counter in the bits right after the time (Method 1), random data incremented like a counter (Method 2), and extra sub-millisecond clock precision (Method 3).",
        ],
        note: {
          kind: "limit",
          text: "A counter keeps order only within one generator. So what happens between nodes whose clocks differ?",
        },
      },
      {
        keyword: "k-sorted",
        title: "With counters, still only rough order between nodes",
        scene: SCENES.skew,
        body: [
          "This scene gives each node a generator with a Method 1 counter. n1's ids from one millisecond now stay in order. But n3's clock is 5 ms behind, so in this simulation ids 5, 10 and 12 from n3 sort before ids made earlier. In this simulation keys landing mid-page also leave the slots only 75% full.",
          "The Snowflake README calls its ids roughly time ordered, **k-sorted**. When the clock runs backwards it refuses to make ids until the time passes the last id's, and it recommends running NTP in a mode that won't move the clock backwards. Keeping causal order between nodes takes a clock that moves past received values, such as a [hybrid logical clock](hybrid-logical-clock).",
        ],
        note: {
          kind: "cost",
          text: "Time-ordered keys send new writes to the end of the key space. Spanner's docs warn that a monotonically increasing key such as a timestamp, as the first key part of a table with many writes, sends every new row to the same range and creates a hotspot. So how much does it change a single database's index?",
        },
      },
      {
        keyword: "uuidv7()",
        title: "Measure the index on PostgreSQL 18",
        scene: SCENES.pg,
        body: [
          "This scene was recorded on postgres:18 (18.7). One million rows went into three tables that differ only in their primary key, in 1000 INSERT statements, and pgstatindex from pgstattuple measured each primary key index. bigint identity took 22.5MB at 90.0% average leaf density, **uuidv7()** 31.6MB at 90.0%, and uuidv4() 39.3MB at 72.3%. A uuid is 128 bits, so the key itself is larger than an 8-byte bigint. When PostgreSQL splits the rightmost leaf page, it leaves the left page fillfactor percent full (90 by default for B-trees), so the two indexes that only received increasing keys sit near 90% density.",
          "Making 100,000 ids in a row with uuidv7() in one statement gave no id smaller than the one before it, and the ids spanned 60 milliseconds. The same with uuidv4() gave 49,969. The PostgreSQL 18 source explains that it uses Method 3, sub-millisecond time in the 12 rand_a bits, so that values keep increasing within one backend.",
        ],
      },
    ],
  },
};
