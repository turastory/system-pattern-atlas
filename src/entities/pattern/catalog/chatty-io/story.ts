import type { SceneId } from "@/entities/pattern/catalog/chatty-io/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/chatty-io.tsv
// 모델 수치는 snippets/chatty-io/chattyCalls.ts의 시뮬레이션(왕복 2ms, 항목마다 서버 0.1ms를 가정)이고,
// HTTP와 SQLite 수치는 research/verify/chatty-io에서 한 머신으로 기록한 로컬 실행입니다.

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
        term: "왕복",
        gloss: "요청을 보내고 그 응답을 받을 때까지 한 번 오가는 일입니다.",
      },
      {
        term: "잦은 I/O",
        gloss:
          "작은 I/O 요청을 많이 보내 요청마다의 부담이 쌓이고 성능과 응답성이 떨어지는 안티패턴입니다.",
      },
      {
        term: "동시 호출",
        gloss: "앞 응답을 기다리지 않고 여러 요청을 함께 보내 기다리는 시간을 겹치는 방법입니다.",
      },
      {
        term: "배칭",
        gloss: "여러 항목을 요청 하나에 담아 보내는 방법입니다.",
        slug: "batching",
      },
      {
        term: "거친 인터페이스",
        gloss: "호출 한 번으로 일을 끝낼 만큼의 데이터를 주고받도록 설계한 인터페이스입니다.",
      },
    ],
    chapters: [
      {
        keyword: "왕복",
        title: "원격 객체를 로컬 객체처럼 속성마다 부르기",
        scene: "properties",
        body: [
          "Azure 아키텍처 센터는 잦은 I/O의 흔한 원인으로 원격 객체를 메모리 안의 로컬 객체처럼 다루는 코드를 듭니다. 예시 웹 API는 사용자의 이름, 성별, 생년월일을 각각 다른 HTTP GET으로 내보내고, 여러 속성이 필요한 클라이언트는 요청을 세 번 보냅니다. Martin Fowler는 프로세스 사이의 호출이 프로세스 안의 호출보다 몇 자릿수 비싸다고 씁니다.",
          "이 장면과 수치는 이 항목의 TypeScript 모델로 돌린 시뮬레이션입니다. 호출마다 **왕복** 2ms를 기다리고 서버가 항목마다 0.1ms를 쓰는 네트워크를 가정했고, 두 값은 측정값이 아닙니다. 이 시뮬레이션에서 속성마다 부르면 요청 3개에 6.3ms, 사용자 전체를 한 번에 받으면 요청 1개에 2.3ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "속성 세 개라면 몇 ms 차이입니다. 그렇다면 목록의 항목마다 이렇게 부르면 어떻게 될까요?",
        },
      },
      {
        keyword: "잦은 I/O",
        title: "항목마다 요청을 보내 왕복 쌓기",
        scene: "loop",
        body: [
          "Azure의 다른 예시는 하위 분류의 상품 목록을 불러온 뒤 상품마다 가격 이력을 따로 조회합니다. Azure는 이 메서드가 SELECT 쿼리 45개를 실행하고 쿼리마다 SQL 연결을 새로 연다고 설명합니다. 동시 사용자 1,000명까지 늘린 부하 테스트에서 사용자는 결과를 1분 가까이 기다릴 수 있었고, 처리량은 분당 평균 410요청이었습니다. Azure는 작은 I/O 요청이 쌓여 성능과 응답성을 떨어뜨리는 이 구조를 **잦은 I/O**라 부르고, ORM이 자식 레코드를 하나씩 가져와 문제를 가리는 경우를 [N+1 쿼리](n-plus-one) 문제라고 설명합니다.",
          "이 시뮬레이션에서 요청 수와 걸린 시간은 항목 수를 그대로 따라 10개에 21ms, 100개에 210ms, 1,000개에 2,100ms였습니다. 다른 작업과 함께 쓰던 머신 한 대의 로컬 실행에서는 Go 클라이언트가 같은 머신의 httptest 서버(loopback)에서 사용자 100명을 하나씩 받는 데 요청 100개에 4.467ms가 걸렸습니다. 서버가 응답마다 1ms를 쉬게 하자 140.475ms로, 요청 하나에 평균 1.4ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "기다림이 차례로 이어지는 것이 문제라면, 요청을 동시에 보내면 되지 않을까요?",
        },
      },
      {
        keyword: "동시 호출",
        title: "요청을 동시에 보내 기다림만 겹치기",
        scene: "concurrent",
        body: [
          "이 시뮬레이션에서 항목 100개를 최대 10개씩 **동시 호출**로 보내자 21ms로, 하나씩 보낼 때(210ms)의 10분의 1이었습니다. 서버가 받은 요청은 그대로 100개였고, 한때 10개가 동시에 기다렸습니다. 같은 머신의 로컬 실행에서는 loopback에서 1.434ms, 응답마다 1ms를 쉰 서버에서 15.556ms였고 요청은 둘 다 100개였습니다.",
          "Sentry의 N+1 API Calls 탐지기는 프론트엔드와 모바일 앱의 트레이스에서 이 모양을 찾습니다. 같은 URL로 가는 GET 요청이 10개 이상 동시에 실행되고, 서로 5ms 안에 시작하고, 스팬 시간의 합이 300ms를 넘으면 이슈로 올립니다. 문서의 예는 책 목록의 컴포넌트마다 자기 데이터를 받아, 책 100권이면 네트워크 호출 100개를 동시에 보내는 React 페이지입니다.",
        ],
        note: {
          kind: "cost",
          text: "기다리는 시간은 줄었지만 서버와 네트워크가 처리할 요청 수는 그대로입니다. 요청 수를 줄이려면 여러 항목을 요청 하나에 담아야 하지 않을까요?",
        },
      },
      {
        keyword: "배칭",
        title: "여러 항목을 요청 하나에 묶기",
        scene: "batched",
        body: [
          "Azure의 해결책은 데이터를 더 크고 적은 요청으로 묶어 I/O 요청 수를 줄이는 것입니다. 상품 예시는 Include로 가격 이력까지 쿼리 하나에 가져오도록 바꿨고, 같은 부하 테스트에서 사용자 1,000명일 때 평균 요청 시간이 1분 가까이에서 5초에서 6초 사이로 줄고 처리량은 분당 410요청에서 3,970요청으로 늘었습니다.",
          "이 항목의 Go 클라이언트는 id를 최대 100개씩 묶어 GET /users?ids=로 보내는 **배칭**을 합니다. 로컬 실행에서 사용자 100명을 요청 1개로 받는 데 loopback에서 0.126ms, 응답마다 1ms를 쉰 서버에서 1.614ms가 걸렸습니다. 이 시뮬레이션에서는 100개를 25개씩 묶으면 요청 4개에 18ms, 한 번에 묶으면 요청 1개에 12ms였습니다.",
          "Django 문서도 한 묶음의 데이터를 여러 번 나눠 조회하는 것이 대개 한 쿼리로 모두 가져오는 것보다 비효율적이고, 루프 안에서 실행하는 쿼리라면 특히 그렇다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "요청은 줄었지만 응답 하나가 커졌습니다. 필요한 것보다 많이 담으면 반대 방향의 문제가 생깁니다. 그렇다면 한 번에 얼마나 주고받아야 할까요?",
        },
      },
      {
        keyword: "거친 인터페이스",
        title: "필요한 만큼을 한 번에 주는 인터페이스 정하기",
        scene: "summary",
        body: [
          "Fowler의 Remote Facade는 잘게 나뉜 객체 위에 거친 퍼사드를 두어 네트워크 너머의 효율을 높이는 패턴입니다. 그는 원격으로 쓸 객체에는 일을 끝내는 데 필요한 호출 수를 최소로 줄이는 **거친 인터페이스**가 필요하다고 씁니다. Azure는 속성마다 있던 GET을 사용자 전체를 돌려주는 GET 하나로 바꾸고, 응답은 커지지만 클라이언트의 API 호출은 줄어든다고 설명합니다.",
          "묶음에도 한도가 필요합니다. Azure는 I/O 요청을 너무 크게 만들지 말고 쓸 정보만 가져오라고 하고, 클라이언트가 이름만 자주 쓴다면 이름을 따로 내보내는 편이 나을 수 있다며 [불필요한 데이터 조회](extraneous-fetching)를 함께 보라고 합니다. Arnon Rotem-Gal-Oz는 지연이 0이 아님을 인정하면 적은 수의 큰 메시지를 쓰게 되고, 대역폭이 무한하지 않다는 인식이 보내는 정보의 크기를 줄이게 해 균형을 잡는다고 설명합니다([분산 컴퓨팅의 오류](fallacies-distributed)). 이 항목의 서버는 묶음을 100개로 제한하고 넘으면 400으로 거절합니다.",
          "왕복이 없는 곳에서는 잦은 호출이 문제가 되지 않을 수 있습니다. SQLite 문서는 SQLite가 애플리케이션과 같은 프로세스에서 돌아 쿼리가 메시지 왕복 없이 함수 호출일 뿐이라, 웹페이지 하나에 SQL 문 200개 이상도 문제가 아니라고 설명합니다. 같은 머신의 로컬 실행(SQLite 3.53.4, node:sqlite)에서 id 100개를 문장 100개로 찾으면 0.0628ms, 한 문장으로 찾으면 0.0476ms로 1.32배 차이였습니다. HTTP로 같은 일을 하면 loopback에서 35.45배, 응답마다 1ms를 쉰 서버에서 87.04배 차이였습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Round trip",
        gloss: "Sending a request and getting its response back, once.",
      },
      {
        term: "Chatty I/O",
        gloss:
          "An antipattern where many small I/O requests add up their overhead and hurt performance and responsiveness.",
      },
      {
        term: "Concurrent calls",
        gloss: "Sending several requests without waiting for each response, so the waits overlap.",
      },
      {
        term: "Batching",
        gloss: "Packing several items into one request.",
        slug: "batching",
      },
      {
        term: "Coarse-grained interface",
        gloss: "An interface designed so one call moves enough data to get the job done.",
      },
    ],
    chapters: [
      {
        keyword: "Round trip",
        title: "Call a remote object property by property, like a local one",
        scene: "properties",
        body: [
          "The Azure Architecture Center names treating remote objects as if they were local objects in memory as a common cause of chatty I/O. Its example web API exposes a user's name, gender and date of birth through separate HTTP GET methods, so a client that needs several properties sends three requests. Martin Fowler writes that any inter-process call is orders of magnitude more expensive than an in-process call.",
          "This scene and its numbers are a simulation of this entry's TypeScript model. It assumes a network where every call waits a 2 ms **round trip** and the server spends 0.1 ms per item; neither value is a measurement. In this simulation, calling per property took 3 requests and 6.3 ms, and getting the whole user at once took 1 request and 2.3 ms.",
        ],
        note: {
          kind: "limit",
          text: "With three properties the difference is a few milliseconds. What happens when every item of a list is called this way?",
        },
      },
      {
        keyword: "Chatty I/O",
        title: "Send a request per item and pile up round trips",
        scene: "loop",
        body: [
          "Another Azure example loads the products of a subcategory and then queries the price history of each product separately. Azure explains that the method performs 45 SELECT queries and that each query opens a new SQL connection. In a load test stepping up to 1,000 concurrent users, a user might wait nearly a minute for the results, and the system supported an average of 410 requests per minute. Azure calls this structure, where the cumulative effect of many small I/O requests hurts performance and responsiveness, **chatty I/O**, and says an ORM that fetches child records one at a time masks it as the [N+1 query](n-plus-one) problem.",
          "In this simulation the requests and the time follow the item count: 21 ms for 10 items, 210 ms for 100 and 2,100 ms for 1,000. In a local run on one machine that other work was also using, a Go client fetching 100 users one at a time from an httptest server on the same machine (loopback) sent 100 requests and took 4.467 ms. With the server sleeping 1 ms before each answer it took 140.475 ms, 1.4 ms per request on average.",
        ],
        note: {
          kind: "limit",
          text: "If the trouble is that the waits come one after another, why not send the requests at the same time?",
        },
      },
      {
        keyword: "Concurrent calls",
        title: "Send requests at once so only the waits overlap",
        scene: "concurrent",
        body: [
          "In this simulation, sending 100 items as **concurrent calls**, at most 10 at once, took 21 ms, a tenth of sending them one by one (210 ms). The server still received 100 requests, and at one point 10 were waiting at the same time. In local runs on the same machine it took 1.434 ms over loopback and 15.556 ms against the server that slept 1 ms per answer, with 100 requests both times.",
          "Sentry's N+1 API Calls detector looks for this shape in frontend and mobile app traces. It raises an issue when at least 10 GET requests to the same URL run at once, start within 5 ms of each other, and their spans add up to more than 300 ms. Its example is a React page where each component in a book list fetches its own data, so a list of 100 books makes 100 network calls simultaneously.",
        ],
        note: {
          kind: "cost",
          text: "The wait got shorter, but the server and the network handle as many requests as before. To send fewer requests, shouldn't several items go into one request?",
        },
      },
      {
        keyword: "Batching",
        title: "Pack several items into one request",
        scene: "batched",
        body: [
          "Azure's fix is to reduce the number of I/O requests by packaging the data into larger, fewer requests. The product example was changed to fetch the price history in the same query with Include; in the same load test the average request time at 1,000 users went from nearly a minute to between 5 and 6 seconds, and throughput from 410 to 3,970 requests per minute.",
          "This entry's Go client does **batching**: it packs up to 100 ids into one GET /users?ids= request. In local runs, fetching 100 users in 1 request took 0.126 ms over loopback and 1.614 ms against the server that slept 1 ms per answer. In this simulation, batches of 25 took 4 requests and 18 ms, and one batch of 100 took 1 request and 12 ms.",
          "The Django documentation says the same: hitting the database multiple times for different parts of a single set of data is, in general, less efficient than retrieving it all in one query, particularly for a query executed in a loop.",
        ],
        note: {
          kind: "cost",
          text: "There are fewer requests, but each response is bigger. Packing more than is needed causes the opposite problem. So how much should one call carry?",
        },
      },
      {
        keyword: "Coarse-grained interface",
        title: "Design an interface that gives what is needed in one call",
        scene: "summary",
        body: [
          "Fowler's Remote Facade provides a coarse-grained facade on fine-grained objects to improve efficiency over a network. He writes that any object intended to be used as a remote object needs a **coarse-grained interface** that minimizes the number of calls needed to get something done. Azure replaces the per-property GET methods with a single GET that returns the user, which gives a larger response body but fewer API calls per client.",
          "Batches need a limit too. Azure says not to make I/O requests too large and to retrieve only the information that is likely to be used; if clients often need just the user name, a separate call for it may make sense, and it points to [extraneous fetching](extraneous-fetching). Arnon Rotem-Gal-Oz explains that acknowledging non-zero latency leads to few large messages, and acknowledging that bandwidth is not infinite balances it by limiting the size of what is sent ([fallacies of distributed computing](fallacies-distributed)). This entry's server limits a batch to 100 ids and rejects more with 400.",
          "Where there is no round trip, many calls may not be a problem. The SQLite documentation explains that SQLite runs in the same process as the application, so a query is a function call with no message round trip, and 200 or more SQL statements per webpage is not a problem. In a local run on the same machine (SQLite 3.53.4, node:sqlite), looking up 100 ids with 100 statements took 0.0628 ms and with one statement 0.0476 ms, a 1.32 times difference. Doing the same over HTTP differed 35.45 times over loopback and 87.04 times against the server that slept 1 ms per answer.",
        ],
      },
    ],
  },
};
