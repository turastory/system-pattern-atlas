import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/chatty-io.tsv
// 실행 기록: research/verify/chatty-io (Go 1.26.0 go test -bench로 loopback HTTP, SQLite 3.53.4 in
// Node.js 24.21.0, Apple M4 Pro 한 대, 다른 작업과 함께 쓴 머신; evidence/verify/chatty-io)
export const guide: PatternGuide = {
  whenToUse: [
    "루프 안에서 원격 서비스나 DB를 항목마다 부를 때. Azure 아키텍처 센터는 같은 서비스나 데이터 저장소로 가는 작은 요청이 많은 것을 잦은 I/O의 증상으로 듭니다. 다른 작업과 함께 쓰던 머신 한 대의 로컬 실행에서 사용자 100명을 loopback HTTP로 하나씩 받으면 요청 100개에 4.467ms, 한 요청으로 받으면 0.126ms였습니다.",
    "부하가 늘 때 지연이 커지고 처리량이 떨어질 때. Azure는 잦은 I/O의 증상으로 높은 지연, 낮은 처리량, 타임아웃으로 인한 실패를 들고, 부하 테스트 중 데이터 접근 요청마다 텔레메트리를 모으라고 권합니다. 평균만 보면 부하에서 크게 나빠질 문제를 놓칠 수 있어 가장 느린 요청의 트레이스를 보라고 합니다.",
    "트레이스에 같은 대상으로 가는 스팬이 줄지어 찍힐 때. Azure 예시에서는 가격 이력 쿼리가 다른 SELECT보다 한 자릿수 더 자주 실행됐습니다. Sentry는 프론트엔드와 모바일 앱의 트레이스에서 같은 URL로 가는 GET 요청이 10개 이상 5ms 안에 함께 시작하고 합계가 300ms를 넘으면 N+1 API Calls 이슈로 올립니다.",
  ],
  whenNotToUse: [
    "DB가 애플리케이션과 같은 프로세스에서 돌 때. SQLite 문서는 쿼리가 메시지 왕복 없이 함수 호출일 뿐이라 웹페이지 하나에 SQL 문 200개 이상도 문제가 아니라고 설명합니다. 같은 머신의 로컬 실행에서 SQLite로 id 100개를 문장 100개로 찾으면 0.0628ms, 한 문장으로 찾으면 0.0476ms였습니다.",
    "묶느라 쓰지 않을 데이터까지 가져올 때. Azure는 I/O 요청을 너무 크게 만들지 말고 쓸 정보만 가져오라고 합니다. 자주 쓰는 작은 부분과 드물게 쓰는 나머지로 나눠 돌려주는 방법도 제안합니다.",
    "요청을 동시에 보내고 해결됐다고 볼 때. 기다림은 겹치지만 요청 수는 그대로입니다. 같은 머신의 로컬 실행에서 최대 10개씩 동시에 보내자 loopback에서 1.434ms로 줄었지만 서버는 요청 100개를 받았습니다.",
    "쓰기를 메모리에 모아 한 번에 쓸 때. Azure는 메모리에 버퍼링한 데이터는 프로세스가 죽으면 잃을 수 있다고 경고합니다. 데이터가 몰려오거나 드문드문 오면 Event Hubs 같은 내구성 있는 외부 큐에 버퍼링하는 편이 안전할 수 있다고 합니다.",
  ],
  cases: [
    {
      title: "Azure 아키텍처 센터: 상품마다 가격 이력 조회",
      scenario:
        "상품마다 가격 이력을 따로 조회해 SELECT 45개를 실행합니다. Entity Framework 코드가 하위 분류의 상품을 불러온 뒤 상품마다 가격 이력을 조회하고, 쿼리마다 SQL 연결을 새로 엽니다. 동시 사용자 1,000명까지 늘린 부하 테스트에서 처리량은 분당 평균 410요청이었고, Include로 쿼리 하나에 가져오게 바꾸자 같은 조건에서 분당 3,970요청이 됐습니다.",
      sourceLabel: "Azure Architecture Center: Chatty I/O antipattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/",
    },
    {
      title: "Sentry N+1 API Calls 탐지",
      scenario:
        "책 100권 목록이 네트워크 호출 100개를 동시에 보냅니다. 문서의 예는 책 목록의 컴포넌트마다 자기 데이터를 받는 React 페이지입니다. 해결책으로 여러 id를 받는 엔드포인트로 미리 한 번에 받기, 보일 때 지연 로딩하기, 캐시하거나 같은 요청을 합치기를 제시하고, 알맞은 해결책은 상황에 따라 다르며 의도한 동작일 수도 있다고 덧붙입니다.",
      sourceLabel: "Sentry Docs: N+1 API Calls",
      sourceUrl:
        "https://docs.sentry.io/product/issues/issue-details/performance-issues/n-one-api-calls/",
    },
    {
      title: "SQLite와 Fossil: 페이지마다 SQL 문 200개",
      scenario:
        "SQLite 웹사이트는 동적 페이지마다 SQL 문을 약 200개 실행합니다. 이 페이지는 Fossil이 만듭니다. 타임라인 페이지는 복잡한 쿼리 하나 뒤에 항목마다 쿼리를 더 보내지만, 항목 50개 타임라인도 보통 25ms 안에 만들어지고 그중 DB 엔진 안에서 쓴 시간은 적습니다. 클라이언트/서버 DB였다면 문장마다 메시지 왕복이 생겨 문제가 됐을 구조입니다.",
      sourceLabel: "SQLite: Many Small Queries Are Efficient In SQLite",
      sourceUrl: "https://www.sqlite.org/np1queryprob.html",
    },
  ],
  alternatives: [
    {
      name: "배칭",
      slug: "batching",
      reason:
        "작은 요청 여러 개를 큰 요청 하나로 합칩니다. Azure가 권하는 해결책이고, 서버가 받을 묶음 크기의 한도를 함께 정해야 합니다.",
    },
    {
      name: "N+1 쿼리",
      slug: "n-plus-one",
      reason:
        "DB 쿼리에서 나타나는 잦은 I/O입니다. Azure는 ORM이 자식 레코드를 하나씩 가져와 문제를 가리는 경우를 N+1 문제라고 부릅니다.",
    },
    {
      name: "불필요한 데이터 조회",
      slug: "extraneous-fetching",
      reason:
        "반대 방향의 실수입니다. Azure는 잦은 I/O를 피하려고 필요할지 모를 데이터를 모두 가져오면 불필요한 데이터 조회가 된다고 설명합니다.",
    },
    {
      name: "분산 컴퓨팅의 오류",
      slug: "fallacies-distributed",
      reason:
        "지연이 0이라는 가정이 원인입니다. Rotem-Gal-Oz는 이 가정이 실제로는 원격인 객체에 잘게 나뉜 호출을 많이 하게 만들고, 호출 수를 줄이라고 설명합니다.",
    },
    {
      name: "캐시 어사이드",
      slug: "cache-aside",
      reason:
        "같은 데이터를 거듭 묻는 요청을 없앱니다. Azure는 서비스나 DB에서 받은 데이터를 캐시해 I/O 양을 줄이는 방법을 함께 고려하라고 합니다.",
    },
  ],
};
