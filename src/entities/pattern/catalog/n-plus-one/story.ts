import type { SceneId } from "@/entities/pattern/catalog/n-plus-one/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/n-plus-one.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/n-plus-one에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정에 pg_stat_statements, 호스트의 Node 24 클라이언트).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "지연 로딩",
        gloss: "ORM이 연관 객체를 처음 읽는 순간에 쿼리를 보내 불러오는 방식입니다.",
      },
      {
        term: "왕복",
        gloss:
          "클라이언트가 쿼리를 보내고 서버의 응답을 받을 때까지 네트워크를 오가는 한 번입니다.",
      },
      {
        term: "pg_stat_statements",
        gloss:
          "상수만 다른 쿼리를 한 항목으로 묶어 실행 횟수와 시간을 모으는 PostgreSQL 확장입니다.",
      },
      {
        term: "즉시 로딩",
        gloss:
          "연관 객체를 처음부터 JOIN으로 함께 불러오는 방식입니다. Rails의 eager_load, Django의 select_related가 이렇게 합니다.",
      },
      {
        term: "프리로드",
        gloss:
          "목록을 먼저 불러온 뒤 필요한 연관 객체를 키 목록으로 한 번에 묻는 방식입니다. Rails의 preload, Django의 prefetch_related가 이렇게 합니다.",
      },
    ],
    chapters: [
      {
        keyword: "지연 로딩",
        title: "목록 한 번, 항목마다 한 번 더 묻기",
        scene: "lazy",
        body: [
          "ORM의 **지연 로딩**은 연관 객체를 처음 읽는 순간 쿼리를 보냅니다. 글 목록을 불러온 뒤 루프에서 글마다 작성자를 읽으면, 목록 쿼리 1개에 글 수만큼 쿼리가 더 나갑니다. Rails 가이드의 예에서 책 10권과 각 저자의 성을 출력하는 코드는 쿼리 11개를 실행합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12(기본 설정)에 호스트의 Node 클라이언트가 연결 하나로 글과 작성자를 불러왔고, 왕복은 약 0.4ms였습니다. 글 10개는 쿼리 11개로 4.9ms, 글 100개는 쿼리 101개로 37ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "쿼리 수가 글 수를 따라 늘어납니다. 쿼리 하나하나는 빠른데, 시간은 어디에 들까요?",
        },
      },
      {
        keyword: "왕복",
        title: "왕복이 길수록 커지는 지연",
        scene: "rtt",
        body: [
          "쿼리마다 클라이언트와 서버 사이를 한 번 오가는 **왕복**이 듭니다. 이 페이지의 lazyAuthors는 루프에서 앞 쿼리의 응답을 기다린 뒤 다음 쿼리를 보내므로, 왕복이 항목 수만큼 쌓입니다.",
          "프록시를 거쳐 왕복을 약 3.5ms로 늘렸습니다. 글 10개는 59ms, 100개는 450ms, 500개는 쿼리 501개로 2.3초가 걸렸습니다. 같은 글 100개가 왕복 약 0.4ms에서는 37ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "왕복이 짧은 환경에서는 같은 코드가 수십 ms에 끝나 눈에 띄지 않습니다. 어디서 세면 찾을 수 있을까요?",
        },
      },
      {
        keyword: "pg_stat_statements",
        title: "쿼리 수로 찾아내기",
        scene: "stat",
        body: [
          "PostgreSQL의 **pg_stat_statements**는 상수만 다른 쿼리를 한 항목으로 묶고, calls에 실행 횟수를 셉니다. shared_preload_libraries에 넣고 서버를 다시 시작해야 켜집니다.",
          "글 100개를 불러오는 동안 id로 작성자를 찾는 쿼리가 calls 100으로 찍혔습니다. 서버 실행 시간은 평균 0.003ms였고, 클라이언트는 33ms를 기다렸습니다.",
          "애플리케이션 쪽에서도 셉니다. Rails의 strict_loading은 지연 로딩을 시도하면 오류를 냅니다. GitLab의 QueryRecorder는 테스트에서 쿼리 수가 기대값을 넘으면 실패시키고, Sentry는 트레이스에서 비슷한 DB 스팬이 연달아 나오면 N+1로 올립니다.",
        ],
        note: {
          kind: "limit",
          text: "찾은 다음에는 쿼리 수를 줄여야 합니다. 작성자를 글과 함께 쿼리 하나로 가져오면 어떨까요?",
        },
      },
      {
        keyword: "즉시 로딩",
        title: "JOIN 한 번으로 함께 가져오기",
        scene: "join",
        body: [
          "**즉시 로딩(eager loading)**은 연관 객체를 처음부터 함께 불러옵니다. Rails의 eager_load는 LEFT OUTER JOIN 하나로, Django의 select_related는 SQL JOIN으로 같은 쿼리에서 가져옵니다.",
          "왕복 약 3.5ms에서 글 100개와 작성자를 JOIN 한 번으로 불러오자 쿼리 1개, 4.5ms였습니다. 글마다 쿼리를 보낸 실행은 450ms였습니다.",
        ],
        note: {
          kind: "cost",
          text: "JOIN 결과에는 부모 열이 자식 행마다 반복됩니다. Django는 많은 쪽 관계에서 결과가 커지는 것을 피하려고 select_related를 외래 키와 일대일 관계로 제한합니다. 작성자마다 글이 많다면 어떻게 불러올까요?",
        },
      },
      {
        keyword: "프리로드",
        title: "IN 쿼리로 한 번 더 묻기",
        scene: "preload",
        body: [
          "**프리로드(preload)**는 목록을 먼저 불러온 뒤, 필요한 연관 객체를 키 목록으로 한 번에 묻습니다. Rails의 preload는 연관마다 쿼리 하나로, Django의 prefetch_related는 관계마다 쿼리를 따로 보내고 Python에서 합칩니다. 쿼리 수는 글 수와 상관없이 연관 수에 따라 정해집니다.",
          "글 100개는 쿼리 2개로 9.1ms였고, JOIN보다 왕복이 하나 더 들었습니다. 작성자 20명과 글 2000개를 불러온 실행에서는 600바이트 소개글이 행마다 반복된 JOIN이 1.30 MB, 쿼리 두 번이 83 KB를 받았습니다.",
          "GraphQL처럼 리졸버가 항목마다 따로 불리는 구조에서는 [배칭](batching)의 DataLoader가 한 실행 프레임의 조회를 모아 배치 함수 한 번으로 보냅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Lazy loading",
        gloss: "An ORM loads an associated object with a query the moment code first reads it.",
      },
      {
        term: "Round trip",
        gloss: "One trip across the network from sending a query to receiving the server's answer.",
      },
      {
        term: "pg_stat_statements",
        gloss:
          "The PostgreSQL extension that groups queries differing only in constants and tracks their calls and times.",
      },
      {
        term: "Eager loading",
        gloss:
          "Loads associated objects up front with a JOIN, as Rails's eager_load and Django's select_related do.",
      },
      {
        term: "Preloading",
        gloss:
          "Loads the list first, then every associated object it needs in one query by keys, as Rails's preload and Django's prefetch_related do.",
      },
    ],
    chapters: [
      {
        keyword: "Lazy loading",
        title: "Ask once for the list and once per item",
        scene: "lazy",
        body: [
          "An ORM's **lazy loading** sends a query the moment code first reads an associated object. Load a list of posts, read each post's author in a loop, and one list query is followed by one more per post. In the Rails guide's example, printing 10 books with each author's last name executes 11 queries.",
          "This scene is a local run recorded on one machine: a Node client on the host loaded posts and authors over one connection from PostgreSQL 17.12 (default settings) in Docker, with a round trip of about 0.4 ms. 10 posts took 11 queries and 4.9 ms; 100 posts took 101 queries and 37 ms.",
        ],
        note: {
          kind: "limit",
          text: "The query count follows the number of posts. Each query is fast, so where does the time go?",
        },
      },
      {
        keyword: "Round trip",
        title: "A delay that grows with the round trip",
        scene: "rtt",
        body: [
          "Each query costs one **round trip** between client and server. This page's lazyAuthors awaits each query's answer in the loop before it sends the next, so round trips pile up with the number of items.",
          "A proxy raised the round trip to about 3.5 ms. 10 posts took 59 ms, 100 took 450 ms, and 500 took 501 queries and 2.3 s. The same 100 posts took 37 ms at a round trip of about 0.4 ms.",
        ],
        note: {
          kind: "limit",
          text: "Where round trips are short, the same code finishes in tens of ms and goes unnoticed. Where can you count it?",
        },
      },
      {
        keyword: "pg_stat_statements",
        title: "Find it by counting queries",
        scene: "stat",
        body: [
          "PostgreSQL's **pg_stat_statements** groups queries that differ only in constants into one entry and counts executions in calls. It must be added to shared_preload_libraries, which takes a server restart.",
          "While 100 posts loaded, the query looking up an author by id showed calls 100. Its mean execution time on the server was 0.003 ms, while the client waited 33 ms.",
          "Applications count too. Rails's strict_loading raises an error when a record tries to lazily load an association. GitLab's QueryRecorder fails a test when the query count exceeds the expected one, and Sentry raises an N+1 issue when similar database spans follow one another in a trace.",
        ],
        note: {
          kind: "limit",
          text: "Once found, the query count has to come down. What if the authors came with the posts in one query?",
        },
      },
      {
        keyword: "Eager loading",
        title: "Fetch them together with one JOIN",
        scene: "join",
        body: [
          "**Eager loading** loads associated objects up front. Rails's eager_load uses one LEFT OUTER JOIN, and Django's select_related an SQL JOIN, to get them in the same query.",
          "At a round trip of about 3.5 ms, 100 posts with their authors in one JOIN took one query and 4.5 ms. The run with a query per post took 450 ms.",
        ],
        note: {
          kind: "cost",
          text: "A JOIN repeats the parent's columns on every child row. Django limits select_related to foreign key and one-to-one relationships to avoid the much larger result of joining across a many relationship. What if each author has many posts?",
        },
      },
      {
        keyword: "Preloading",
        title: "Ask once more with IN",
        scene: "preload",
        body: [
          "**Preloading** loads the list first, then asks for every associated object it needs at once, by keys. Rails's preload uses one query per association; Django's prefetch_related does a separate lookup per relationship and joins in Python. The query count depends on the associations, not on the number of posts.",
          "100 posts took two queries and 9.1 ms, one round trip more than the JOIN. In a run loading 20 authors with their 2000 posts, the JOIN, with a 600-byte bio repeated on every row, received 1.30 MB; the two queries received 83 KB.",
          "Where resolvers run separately for each item, as in GraphQL, [batching](batching) with DataLoader gathers the loads of one frame of execution into one call of a batch function.",
        ],
      },
    ],
  },
};
