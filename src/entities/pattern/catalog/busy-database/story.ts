import type { SceneId } from "@/entities/pattern/catalog/busy-database/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/busy-database.tsv
// 로컬 실행 수치는 research/verify/busy-database에서 한 머신으로 기록했습니다
// (SQLite 3.53.4, Node.js 24.21.0의 node:sqlite, 같은 프로세스). 연결 하나의 수치는
// simulation.ts의 모델이 기록한 시간으로 계산한 값입니다.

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
        term: "바쁜 데이터베이스",
        gloss:
          "DB 서버에 처리를 떠넘겨 DB가 데이터를 저장하고 읽는 대신 코드를 실행하는 데 많은 시간을 쓰는 안티패턴입니다.",
      },
      {
        term: "공유 자원",
        gloss:
          "여러 요청이 함께 쓰는 자원입니다. 한 요청이 오래 쓰면 다른 요청이 그만큼 기다립니다.",
      },
      {
        term: "애플리케이션 계층",
        gloss:
          "요청을 받아 데이터를 가공하는 코드가 도는 계층입니다. VM이나 App Service처럼 DB보다 늘리기 쉬운 자원에서 돕니다.",
      },
      {
        term: "불필요한 데이터 조회",
        gloss:
          "작업에 필요한 것보다 많은 데이터를 가져와 I/O 부담이 늘고 응답성이 떨어지는 안티패턴입니다.",
        slug: "extraneous-fetching",
      },
      {
        term: "DB 활동 분석",
        gloss:
          "운영 중 DB가 일하는 시간과 그때 실행된 SQL을 애플리케이션 요청과 맞춰 보는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "바쁜 데이터베이스",
        title: "화면에 낼 모양까지 SQL에서 만들기",
        scene: "format",
        body: [
          "Azure 아키텍처 센터는 DB 서버에 처리를 떠넘겨 DB가 데이터를 저장하고 읽는 요청에 답하는 대신 코드를 실행하는 데 상당한 시간을 쓰는 상태를 **바쁜 데이터베이스** 안티패턴이라고 부릅니다. 흔한 원인으로 XML 변환 같은 포맷, 문자열 조작, 복잡한 계산을 DB에 맡기는 것과, 필드를 합치고 날짜와 통화를 화면에 바로 보여 줄 모양으로 만드는 쿼리를 듭니다. 예시 쿼리는 한 판매 지역에서 가장 큰 주문 20개를 Transact-SQL 함수로 가공해 XML로 돌려줍니다.",
          "이 항목은 같은 요청을 SQLite 3.53.4(Node.js 24.21.0의 node:sqlite)로 재현했습니다. 다른 작업과 함께 쓰던 머신 한 대의 로컬 실행입니다. 주문 50,000개에서 한 지역의 상위 20개를 고르고, 통화는 printf로, 이름은 upper와 replace로 다듬고, json_object로 14,674바이트 JSON을 만들었습니다. 쿼리 결과를 SQLite 안에서 숫자 하나로 줄여 실행한 DB 엔진 시간은 요청당 0.2159ms였습니다. 같은 20개 주문의 행만 돌려준 쿼리는 0.1738ms였으니, 이 실행에서는 포맷과 JSON 조립이 DB 시간을 24% 늘렸습니다. 다섯 번 잰 값 모두 SQL 포맷 쪽이 길었지만, 부하가 오르내리는 머신이라 차이의 크기는 실행마다 달라질 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청 하나로 보면 0.0421ms 차이입니다. 요청이 몰려 DB 연결 하나를 나눠 쓰면 어떻게 될까요?",
        },
      },
      {
        keyword: "공유 자원",
        title: "요청이 몰리면 DB 앞에 줄 서기",
        scene: "queue",
        body: [
          "Azure는 DB가 보통 **공유 자원**이라 사용량이 많을 때 병목이 되고, 수직 확장에는 한계가 있고 수평 확장도 쉽지 않다고 설명합니다. Azure SQL Database처럼 사용량으로 과금하는 서비스에서는 DTU 실행 비용도 지나치게 커질 수 있습니다. 예시 앱에 동시 사용자를 50명까지 단계적으로 늘리자 처리량은 곧 한계에 닿았고 평균 응답 시간은 계속 늘었으며, DB의 CPU와 DTU 사용률은 금방 100%에 닿았습니다.",
          "이 시뮬레이션은 연결 하나가 요청을 차례로 받고, 요청마다 기록한 DB 엔진 시간만큼 연결을 쥐게 합니다. SQL에서 포맷하면 동시 요청이 1개일 때 응답은 0.2845ms, 10개일 때 2.16ms, 50개일 때 10.78ms였습니다. 처리량은 초당 4,632건에서 더 늘지 않았습니다. 연결이 요청 하나를 0.2159ms보다 빨리 끝낼 수 없기 때문입니다. 연결을 오래 쥐는 요청이 많아지면 [커넥션 풀 고갈](connection-pool-exhaustion)로 이어집니다.",
        ],
        note: {
          kind: "limit",
          text: "DB가 요청마다 쓰는 시간이 처리량의 상한을 정합니다. 그렇다면 DB가 하지 않아도 되는 일을 밖으로 옮기면 어떨까요?",
        },
      },
      {
        keyword: "애플리케이션 계층",
        title: "DB는 행만 돌려주고 포맷은 애플리케이션에서 하기",
        scene: "move",
        body: [
          "Azure의 해결책은 처리를 DB 서버에서 다른 **애플리케이션 계층**으로 옮기고, DB에는 RDBMS의 집계처럼 DB가 최적화된 데이터 접근만 맡기는 것입니다. 예시는 같은 주문을 조인해 행으로 가져오는 쿼리로 바꾸고, XML은 애플리케이션에서 System.Xml.Linq로 만듭니다. 그 결과 처리량은 초당 12요청에서 400요청 넘게, 평균 응답 시간은 4초 넘게에서 0.1초 남짓으로 바뀌었습니다.",
          "이 항목의 로컬 실행에서 상위 20개 주문의 80행만 돌려주게 하자 DB 엔진 시간은 0.1738ms였고, 애플리케이션이 행을 객체로 바꾸고 포맷하는 데 0.1747ms를 썼습니다. 세 방식이 돌려준 JSON은 바이트 단위로 같았습니다. 이 시뮬레이션의 연결 하나에 동시 요청 50개를 넣으면 처리량 상한은 초당 4,632건에서 5,753건으로, 응답은 10.78ms에서 8.68ms로 바뀌었습니다.",
        ],
        note: {
          kind: "cost",
          text: "옮긴 일은 사라지지 않습니다. 기록한 시간을 더하면 요청 하나에 SQL 포맷은 0.2845ms, 앱 포맷은 0.3485ms로 앱 쪽이 깁니다. Azure도 일을 옮긴 계층은 [수평 확장](horizontal-scaling)이 필요할 수 있다고 합니다. 그렇다면 정렬과 상위 20개 고르기까지 애플리케이션으로 옮기면 어떨까요?",
        },
      },
      {
        keyword: "불필요한 데이터 조회",
        title: "정렬과 상위 20개 고르기는 DB에 두기",
        scene: "fetch",
        body: [
          "Azure는 큰 데이터의 집계처럼 DB가 고도로 최적화된 처리는 DB 밖으로 옮기지 말고, 옮긴 결과 DB가 네트워크로 훨씬 많은 데이터를 보내게 된다면 옮기지 말라고 합니다. 그쪽 실수가 **불필요한 데이터 조회**입니다. Azure는 바쁜 데이터베이스가 불필요한 데이터 조회를 고치려고 계산을 DB로 밀어 넣다가 생기기도 한다고 설명합니다.",
          "같은 머신의 로컬 실행에서 지역의 주문을 모두 가져와 애플리케이션에서 정렬하고 20개를 고르자 DB가 20,000행, 2,617,844바이트를 돌려줬고 DB 엔진 시간은 47.6418ms였습니다. 상위 20개를 DB에서 고른 쿼리는 80행, 10,460바이트, 0.1738ms로 같은 문서를 만들었습니다. 이 시뮬레이션의 연결 하나에 동시 요청 50개를 넣으면 초당 21.0건, 응답 2,379.3ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "DB에 남길 일과 옮길 일은 쿼리 모양만 보고 정하기 어렵습니다. 운영 중인 시스템에서는 무엇을 보고 구분할까요?",
        },
      },
      {
        keyword: "DB 활동 분석",
        title: "DB가 일한 시간과 보낸 데이터로 구분하기",
        scene: "detect",
        body: [
          "Azure는 DB에 접근하는 작업에서 처리량과 응답 시간이 불균형하게 떨어지는 것을 증상으로 듭니다. **DB 활동 분석**은 운영 시스템이 DB 작업에 쓰는 시간을 재고, 그동안 실행된 SQL을 잡아 애플리케이션 요청과 맞춰 보는 일입니다. 데이터 트래픽은 적은데 처리가 많으면 그 처리를 다른 곳에서 할 수 있는지 코드를 보고, 처리 없는 순수한 데이터 접근이면 불필요한 데이터 조회일 수 있다고 합니다. DB 활동이 적거나 응답이 비교적 빠르면 바쁜 데이터베이스는 성능 문제가 아닐 가능성이 큽니다.",
          "SQL에 로직을 두는 것이 늘 틀린 것은 아닙니다. Martin Fowler는 2003년 글에서 자신의 노트북에서는 복잡한 SQL 쿼리가 메모리에서 처리하는 두 방식보다 20배 빨랐고, 메모리 쪽을 최적화한 뒤에도 6배 차이가 났다고 썼습니다. 그는 수정 용이성을 로직을 메모리에 두는 주된 이유로 들면서도, 꼭 개선해야 하는 성능 병목이 있으면 다른 요인은 뒤로 미룬다고 했습니다. 이 항목의 수치는 같은 프로세스 안의 SQLite로 잰 것이라 데이터가 네트워크를 건너지 않았습니다. 클라이언트/서버 DB에서는 DB 서버의 CPU를 다른 요청과 나눠 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Busy Database",
        gloss:
          "An antipattern where processing offloaded to the database server makes it spend much of its time running code rather than storing and retrieving data.",
      },
      {
        term: "Shared resource",
        gloss:
          "A resource many requests use together; while one request holds it longer, the others wait longer.",
      },
      {
        term: "Application tier",
        gloss:
          "The tier where code that receives requests and processes data runs, on compute such as a VM or an App Service app that scales out more easily than a database.",
      },
      {
        term: "Extraneous fetching",
        gloss:
          "An antipattern where more data than an operation needs is retrieved, adding I/O overhead and reducing responsiveness.",
        slug: "extraneous-fetching",
      },
      {
        term: "Database activity analysis",
        gloss:
          "Measuring how long the database works in production and correlating the SQL it ran with application requests.",
      },
    ],
    chapters: [
      {
        keyword: "Busy Database",
        title: "Shape the result for the screen in SQL",
        scene: "format",
        body: [
          "The Azure Architecture Center calls it the **Busy Database** antipattern when offloading processing to a database server makes it spend a significant proportion of time running code, rather than responding to requests to store and retrieve data. Common causes it lists are using the database to format data (for example, converting to XML), manipulate strings or do complex calculations, and writing queries whose results can be displayed directly to users, combining fields and formatting dates, times and currency. Its example query takes the 20 most valuable orders of a sales territory, processes them with Transact-SQL functions and returns XML.",
          "This entry reproduced the same request with SQLite 3.53.4 (node:sqlite in Node.js 24.21.0), a local run on one machine that other work was also using. From 50,000 orders it picked a territory's top 20, formatted currency with printf, cleaned names with upper and replace, and built a 14,674-byte JSON document with json_object. Engine time, the query run inside SQLite with its result reduced to one number, was 0.2159 ms per request. The query returning only the rows of the same 20 orders took 0.1738 ms, so in this run formatting and assembling the JSON added 24% to the database's time. All five measured batches took longer formatted in SQL, but on a machine whose load kept changing, the size of the gap can differ from run to run.",
        ],
        note: {
          kind: "limit",
          text: "For one request that is 0.0421 ms. What happens when requests pile up on one database connection?",
        },
      },
      {
        keyword: "Shared resource",
        title: "Requests queue in front of the database",
        scene: "queue",
        body: [
          "Azure explains that a database is usually a **shared resource**, so it can become a bottleneck during periods of high use, that it has finite capacity to scale up, and that scaling it horizontally is not trivial. With a metered service such as Azure SQL Database, DTU runtime costs can become excessive too. In its example, a step load of up to 50 concurrent users made the request rate quickly reach a limit while the average response time kept increasing, and the database's CPU and DTU utilization quickly reached 100%.",
          "In this simulation one connection takes requests in turn and each holds it for its recorded engine time. Formatted in SQL, the response was 0.2845 ms with 1 concurrent request, 2.16 ms with 10 and 10.78 ms with 50. Throughput stopped at 4,632 requests per second, because the connection cannot finish a request faster than 0.2159 ms. Many requests holding connections longer lead to [connection pool exhaustion](connection-pool-exhaustion).",
        ],
        note: {
          kind: "limit",
          text: "The database's time per request sets the ceiling on throughput. So why not move out the work the database does not have to do?",
        },
      },
      {
        keyword: "Application tier",
        title: "Return rows from the database and format in the application",
        scene: "move",
        body: [
          "Azure's fix is to move processing from the database server into other **application tier**s and limit the database to data access, using only what it is optimized for, such as aggregation in an RDBMS. The example becomes a query that joins and retrieves the same orders as rows, and the application formats the XML with System.Xml.Linq. Throughput went from 12 to over 400 requests per second, and the average response time from over 4 seconds to just above 0.1 seconds.",
          "In this entry's local run, returning only the 80 rows of the top 20 orders took 0.1738 ms of engine time, and the application spent 0.1747 ms turning rows into objects and formatting them. The JSON all three ways returned was identical byte for byte. In this simulation, with 50 concurrent requests on one connection, the throughput ceiling went from 4,632 to 5,753 requests per second and the response from 10.78 ms to 8.68 ms.",
        ],
        note: {
          kind: "cost",
          text: "The moved work does not disappear. Adding up the recorded times, one request takes 0.2845 ms formatted in SQL and 0.3485 ms formatted in the application. Azure also notes that the tier taking the work might need to [scale out](horizontal-scaling). Then why not move the sorting and the top-20 pick into the application too?",
        },
      },
      {
        keyword: "Extraneous fetching",
        title: "Keep sorting and the top-20 pick in the database",
        scene: "fetch",
        body: [
          "Azure says not to move processing out of the database that it is highly optimized for, such as calculating aggregate values over large datasets, and not to relocate processing if doing so makes the database transfer far more data over the network. That mistake is **extraneous fetching**. Azure also explains that a busy database can come from trying to correct extraneous fetching by pushing computations to the database.",
          "In a local run on the same machine, fetching every order of the territory and sorting and picking 20 in the application, the database returned 20,000 rows and 2,617,844 bytes with 47.6418 ms of engine time. The query that picked the top 20 in the database made the same document from 80 rows, 10,460 bytes and 0.1738 ms. In this simulation, with 50 concurrent requests on one connection, it served 21.0 requests per second with a 2,379.3 ms response.",
        ],
        note: {
          kind: "limit",
          text: "What to keep in the database and what to move is hard to tell from the query alone. What do you look at in a running system?",
        },
      },
      {
        keyword: "Database activity analysis",
        title: "Tell them apart by database time and data sent",
        scene: "detect",
        body: [
          "Azure names a disproportionate decline in throughput and response times in operations that access the database as the symptom. **Database activity analysis** measures how much time the production system spends on database activity, captures the SQL run in that time and correlates it with application requests. If the activity reveals significant processing but little data traffic, review the code to see whether the processing can be done elsewhere; if it is purely data access, the problem might be extraneous fetching. If the volume of database activity is low or response times are relatively fast, a busy database is unlikely to be a performance problem.",
          "Logic in SQL is not always wrong. Martin Fowler wrote in 2003 that on his laptop a complex SQL query ran twenty times faster than two in-memory approaches, and still six times faster after he optimized them. He named modifiability as the main reason people put business logic in memory, yet put other factors second when a hot spot absolutely needs improving. This entry's numbers come from SQLite in the same process, so no data crossed a network; with a client/server database the database server's CPU is shared with other requests.",
        ],
      },
    ],
  },
};
