import type { SceneId } from "@/entities/pattern/catalog/extraneous-fetching/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/extraneous-fetching.tsv
// 수치는 research/verify/extraneous-fetching에서 한 머신으로 기록한 로컬 실행입니다
// (SQLite 3.53.4, Node.js 24.21.0의 node:sqlite, 같은 프로세스).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The scene the chapter's animation plays. */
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
        term: "불필요한 데이터 조회",
        gloss:
          "작업에 필요한 것보다 많은 데이터를 가져와 I/O 부담이 늘고 응답성이 떨어지는 안티패턴입니다.",
      },
      {
        term: "클라이언트 쪽 집계",
        gloss:
          "DB가 할 수 있는 합계나 개수를 모든 행을 받아 애플리케이션 메모리에서 계산하는 일입니다.",
      },
      {
        term: "프로젝션",
        gloss: "쿼리 결과에 담을 열을 고르는 일입니다. SQL에서는 SELECT 뒤의 열 목록입니다.",
      },
      {
        term: "커버링 인덱스",
        gloss: "쿼리에 필요한 열을 모두 담고 있어 테이블을 읽지 않고 답할 수 있는 인덱스입니다.",
        slug: "covering-index",
      },
      {
        term: "페이지네이션",
        gloss: "끝이 정해지지 않은 결과를 한 번에 정해진 개수씩 나눠 가져오는 방법입니다.",
      },
    ],
    chapters: [
      {
        keyword: "불필요한 데이터 조회",
        title: "모든 행과 열을 가져와 애플리케이션에서 거르기",
        scene: "filter",
        body: [
          "Azure 아키텍처 센터는 I/O 요청을 줄이려고 필요할지 모를 데이터를 모두 가져오는 코드를 **불필요한 데이터 조회**의 흔한 원인으로 들고, [잦은 I/O](chatty-io)를 지나치게 보완한 결과인 경우가 많다고 설명합니다. 예시 코드는 Entity Framework로 모든 상품의 모든 열을 가져온 뒤 메모리에서 Id와 Name만 골라 돌려줍니다. LINQ to Entities가 AddDays를 SQL로 옮기지 못하는 조건은 Product 테이블의 모든 행을 가져와 메모리에서 거르게 만듭니다.",
          "이 수치는 다른 작업과 함께 쓰던 머신 한 대에서 기록한 로컬 실행입니다. SQLite 3.53.4(Node.js 24.21.0의 node:sqlite)에 상품 10,000개를 100개 분류로 넣고, 상품마다 1,000자 설명을 붙였습니다. 한 분류의 상품 이름을 SELECT *로 모두 가져와 애플리케이션에서 거르자 DB가 10,000행, 10,458,894바이트를 돌려줬고 11.5439ms가 걸렸습니다. 응답에 쓴 것은 100행의 id와 이름이었고, JSON으로 3,379바이트였습니다.",
        ],
        note: {
          kind: "limit",
          text: "버린 행과 열이 응답보다 훨씬 많습니다. 합계 하나만 필요할 때는 어떨까요?",
        },
      },
      {
        keyword: "클라이언트 쪽 집계",
        title: "합계 하나를 내려고 모든 행 가져오기",
        scene: "aggregate",
        body: [
          "Azure의 다른 예시는 모든 주문의 TotalDue를 가져와 메모리에서 더합니다. DB가 할 수 있는 집계를 애플리케이션이 하는 **클라이언트 쪽 집계**입니다. Azure의 부하 테스트에서 이 메서드는 요청마다 DB에서 280KB 넘게 가져왔지만 JSON 응답은 14바이트였습니다.",
          "같은 머신의 로컬 실행에서 주문 100,000행의 합계를 애플리케이션에서 내자 DB가 100,000행, 800,000바이트를 돌려줬고 28.277ms가 걸렸습니다. 응답 JSON은 10바이트였습니다. Azure는 DB가 돌려준 데이터의 양과 클라이언트에 돌려준 양의 비를 추적하고, 차이가 크면 필요 없는 데이터를 가져오는지 조사하라고 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "두 경우 모두 답은 작은데 DB가 보낸 데이터는 컸습니다. 그렇다면 답 자체를 DB에 물으면 어떨까요?",
        },
      },
      {
        keyword: "프로젝션",
        title: "필요한 행, 열, 합계만 DB에 묻기",
        scene: "fix",
        body: [
          "Azure의 해결책은 작업에 필요한 데이터만 가져오는 것입니다. 모든 열을 가져와 거르는 대신 필요한 열을 DB에서 고르는 **프로젝션**을 쓰고, 집계는 애플리케이션 메모리가 아니라 DB에서 하고, 조건은 SQL의 WHERE로 DB에서 거릅니다. Rails의 ActiveRecord::Relation은 기본으로 select *로 모든 열을 고르고, select로 일부 열만 고를 수 있습니다. Django 문서도 거르기는 filter와 exclude로, 집계는 annotate로 DB에서 하라고 권합니다.",
          "같은 머신의 로컬 실행에서 WHERE category = ?와 열 목록 id, name으로 물으면 DB가 100행, 1,989바이트를 돌려줬고 0.0524ms가 걸렸습니다. SUM으로 물은 합계는 1행, 8바이트에 2.122ms였습니다. Azure의 부하 테스트에서는 필요한 열만 고르자 응답 시간이 약 4초에서 1.3초로, 처리량이 초당 100요청에서 350요청으로 바뀌었습니다. 집계를 DB로 옮기자 요청마다 가져온 데이터가 280KB 넘게에서 53바이트로 줄고, 분당 최대 처리량이 약 2,000에서 25,000 넘게로 늘었습니다.",
        ],
        note: {
          kind: "limit",
          text: "전송량이 줄었습니다. 그런데 필요한 열만 고르면 DB가 읽는 양도 달라질까요?",
        },
      },
      {
        keyword: "커버링 인덱스",
        title: "필요한 열만 고르면 인덱스만 읽기",
        scene: "covering",
        body: [
          "SQLite 문서는 인덱스로 행을 찾으면 보통 인덱스에서 rowid를 찾고 다시 테이블을 찾는 이진 탐색을 두 번 한다고 설명합니다. 가져올 열이 모두 인덱스에 있으면 테이블을 읽지 않아 행마다 이진 탐색 한 번을 아끼고, 많은 쿼리가 두 배 빨라질 수 있습니다. 이런 인덱스가 **커버링 인덱스**입니다.",
          "같은 머신의 로컬 실행에서 (category, name) 인덱스가 있을 때 SELECT id, name의 [실행 계획](query-execution-plan)은 SEARCH products USING COVERING INDEX였고 0.0524ms가 걸렸습니다. 같은 행을 SELECT *로 가져오면 USING INDEX로 테이블까지 읽어 104,589바이트, 0.1193ms였습니다.",
        ],
        note: {
          kind: "cost",
          text: "DB에 일을 맡길수록 애플리케이션은 가벼워지지만 DB는 바빠집니다. 어디까지 맡기고 한 번에 얼마나 가져와야 할까요?",
        },
      },
      {
        keyword: "페이지네이션",
        title: "한 화면만큼만 가져오고 DB가 잘하는 일만 맡기기",
        scene: "summary",
        body: [
          "Azure는 끝이 정해지지 않은 쿼리에는 **페이지네이션**으로 한 번에 정해진 수만 가져오라고 합니다. 사용자가 상품 목록 전체를 둘러보더라도 한 번에 20개씩 보여 주는 편이 낫다고 예를 듭니다. [키셋 페이지네이션](keyset-pagination)은 그 방법 가운데 하나입니다.",
          "덜 가져오는 데에도 한계가 있습니다. Azure는 처리를 DB로 옮기는 것이 늘 최선은 아니고 DB가 그 일에 맞게 설계됐을 때만 쓰라며 [바쁜 데이터베이스](busy-database)(Busy Database) 안티패턴을 함께 보라고 합니다. Django 문서는 defer와 only로 뺀 열을 나중에 쓰면 ORM이 별도 쿼리로 다시 가져와 오히려 느려진다고 경고합니다. 쪼개서 여러 번 묻게 되면 [잦은 I/O](chatty-io)로 돌아갑니다.",
          "느린 조회가 늘 문제는 아닙니다. Azure는 부하가 몰릴 때 실행되지 않고, 시간에 민감하지 않고, 다른 중요한 작업을 느리게 하지 않는 작업은 문제가 아니라며 월간 통계를 낮은 우선순위 배치로 돌리는 예를 듭니다. 이 항목의 로컬 실행에서 가져와 거르는 쪽은 DB에 묻는 쪽보다 바이트로 5,258배, 시간으로 220배였고, 열만 더 가져온 경우는 시간으로 2.28배였습니다. 같은 프로세스의 SQLite라 바이트가 네트워크를 건너지 않았고, 클라이언트/서버 DB에서는 이 바이트가 네트워크로 전송됩니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Extraneous fetching",
        gloss:
          "An antipattern where more data than an operation needs is retrieved, adding I/O overhead and reducing responsiveness.",
      },
      {
        term: "Client-side aggregation",
        gloss:
          "Computing a sum or count that the database could compute by fetching every row into application memory.",
      },
      {
        term: "Projection",
        gloss: "Choosing which columns a query returns; in SQL, the column list after SELECT.",
      },
      {
        term: "Covering index",
        gloss:
          "An index that holds every column a query needs, so the query is answered without reading the table.",
        slug: "covering-index",
      },
      {
        term: "Pagination",
        gloss: "Fetching an unbounded result a fixed number of entities at a time.",
      },
    ],
    chapters: [
      {
        keyword: "Extraneous fetching",
        title: "Fetch every row and column, then filter in the application",
        scene: "filter",
        body: [
          "The Azure Architecture Center names retrieving all of the data an application might need, to minimize I/O requests, as a common cause of **extraneous fetching**, often the result of overcompensating for [chatty I/O](chatty-io). Its example uses Entity Framework to fetch every column of every product and then projects only Id and Name in memory. A condition LINQ to Entities cannot map to SQL, such as AddDays, makes every row of the Product table come back to be filtered in memory.",
          "These numbers are a local run recorded on one machine that other work was also using. SQLite 3.53.4 (node:sqlite in Node.js 24.21.0) held 10,000 products in 100 categories, each with a 1,000-character description. Fetching one category's product names with SELECT * and filtering in the application, the database returned 10,000 rows and 10,458,894 bytes in 11.5439 ms. The response used the id and name of 100 rows, 3,379 bytes as JSON.",
        ],
        note: {
          kind: "limit",
          text: "The discarded rows and columns dwarf the response. What about when only one total is needed?",
        },
      },
      {
        keyword: "Client-side aggregation",
        title: "Fetch every row to compute one total",
        scene: "aggregate",
        body: [
          "Another Azure example fetches the TotalDue of every order and sums it in memory: **client-side aggregation** of a value the database can compute. In Azure's load test this method retrieved over 280 KB from the database per request, but the JSON response was 14 bytes.",
          "In a local run on the same machine, summing 100,000 orders in the application, the database returned 100,000 rows and 800,000 bytes in 28.277 ms. The JSON response was 10 bytes. Azure recommends tracking the ratio of the volume of data returned by the data store to the volume returned to the client, and investigating whether the application fetches data it doesn't need when the disparity is large.",
        ],
        note: {
          kind: "limit",
          text: "In both cases the answer is small and the data the database sent is large. So why not ask the database for the answer itself?",
        },
      },
      {
        keyword: "Projection",
        title: "Ask the database for only the rows, columns and totals needed",
        scene: "fix",
        body: [
          "Azure's fix is to fetch only the data needed for the operation: select the columns you need in the database (a **projection**) instead of fetching every column and filtering, run aggregations in the database and not in application memory, and filter in the database with WHERE clauses. Rails' ActiveRecord::Relation selects all the fields with select * by default, and select picks a subset. The Django documentation likewise says to filter with filter and exclude and to aggregate with annotate in the database.",
          "In a local run on the same machine, asking with WHERE category = ? and the column list id, name, the database returned 100 rows and 1,989 bytes in 0.0524 ms. The total asked with SUM was 1 row, 8 bytes, in 2.122 ms. In Azure's load tests, selecting only the needed columns moved the response time from about 4 seconds to 1.3 seconds and throughput from 100 to 350 requests per second. Moving the aggregation into the database cut the data retrieved per request from over 280 KB to 53 bytes and raised the maximum sustained throughput from around 2,000 to over 25,000 requests per minute.",
        ],
        note: {
          kind: "limit",
          text: "Less data crossed over. But does choosing only the needed columns also change how much the database reads?",
        },
      },
      {
        keyword: "Covering index",
        title: "Choose only the needed columns and read only the index",
        scene: "covering",
        body: [
          "The SQLite documentation explains that an indexed lookup usually does two binary searches, one on the index to find the rowid and one on the table. If all columns to be fetched are already in the index, SQLite never looks up the table row, saving one binary search per row, which can make many queries run twice as fast. Such an index is a **covering index**.",
          "In a local run on the same machine, with an index on (category, name), the [execution plan](query-execution-plan) for SELECT id, name was SEARCH products USING COVERING INDEX and took 0.0524 ms. Fetching the same rows with SELECT * used USING INDEX and read the table too: 104,589 bytes and 0.1193 ms.",
        ],
        note: {
          kind: "cost",
          text: "The more work goes to the database, the lighter the application and the busier the database. How much should it take on, and how much should one query fetch?",
        },
      },
      {
        keyword: "Pagination",
        title: "Fetch one screen at a time and give the database what it does well",
        scene: "summary",
        body: [
          "Azure says that operations supporting unbounded queries should use **pagination** and fetch a limited number of entities at a time; even when a user browses the whole catalog, showing 20 at a time makes sense. [Keyset pagination](keyset-pagination) is one way to do it.",
          "Fetching less has limits too. Azure says offloading processing to the database isn't always the best option, to use it only when the database is designed or optimized for it, and points to the [Busy Database](busy-database) antipattern. The Django documentation warns that columns left out with defer or only are fetched with a separate query if used later, a pessimization when used inappropriately. Splitting the work into many small queries leads back to [chatty I/O](chatty-io).",
          "A slow fetch is not always a problem. Azure says an operation that isn't performed under stress, isn't time critical and doesn't hurt other important operations isn't necessarily a problem, with monthly statistics run as a low-priority batch as its example. In this entry's local runs, fetching and filtering cost 5,258 times the bytes and 220 times the time of asking the database, and fetching the extra columns alone cost 2.28 times the time. SQLite ran in the same process, so the bytes never crossed a network; with a client/server database they are sent over one.",
        ],
      },
    ],
  },
};
