import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/busy-database.tsv
// 실행 기록: research/verify/busy-database (SQLite 3.53.4 in Node.js 24.21.0, Apple M4 Pro 한 대,
// 다른 작업과 함께 쓴 머신; evidence/verify/busy-database). 연결 하나의 수치는 simulation.ts의 모델입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "DB가 일하는 시간은 많은데 보내는 데이터는 적을 때. Azure 아키텍처 센터는 DB 활동에서 처리는 많고 데이터 트래픽은 적으면 그 처리를 다른 곳에서 할 수 있는지 코드를 보라고 합니다. 이 항목의 로컬 실행(SQLite)에서 SQL로 포맷한 요청은 14,674바이트를 돌려주면서 DB 엔진 시간을 0.2159ms 썼고, 같은 주문의 행만 돌려준 쿼리는 0.1738ms였습니다.",
    "쿼리가 화면에 바로 낼 모양을 만들 때. Azure는 필드를 합치거나 날짜, 시간, 통화를 로캘에 맞게 포맷하는 쿼리, XML 변환, 문자열 조작, 복잡한 계산을 흔한 원인으로 듭니다. 이 항목의 로컬 실행 한 번에서는 printf와 json_object로 만든 포맷이 DB 엔진 시간을 24% 늘렸습니다. 차이의 크기는 머신 부하에 따라 실행마다 달라질 수 있습니다.",
    "부하가 늘 때 DB에 접근하는 작업의 처리량과 응답 시간이 먼저 꺾일 때. Azure는 이 불균형한 저하를 증상으로 듭니다. Azure 예시에서는 동시 사용자 50명까지의 단계 부하에서 처리량이 곧 한계에 닿았고, DB의 CPU와 DTU 사용률이 금방 100%에 닿았습니다.",
    "비즈니스 로직을 저장 프로시저에 모아 둘 때. Azure는 유지보수가 쉽다는 이유로 저장 프로시저에 비즈니스 로직을 담는 것을 흔한 원인으로 듭니다. Azure SQL Database처럼 DTU로 과금하는 관리형 DB에서는 실행 비용도 커질 수 있습니다.",
  ],
  whenNotToUse: [
    "집계나 정렬처럼 DB가 최적화된 집합 연산일 때. Azure는 큰 데이터의 집계처럼 DB가 고도로 최적화된 처리는 DB 밖으로 옮기지 말라고 합니다. 이 항목의 로컬 실행에서 상위 20개 고르기까지 애플리케이션으로 옮기자 DB가 20,000행, 2,617,844바이트를 돌려줬고 DB 엔진 시간은 47.6418ms였습니다.",
    "옮기면 DB가 훨씬 많은 데이터를 보내게 될 때. Azure는 이런 경우 처리를 옮기지 말라며 Extraneous Fetching 안티패턴을 함께 보라고 합니다.",
    "DB 활동이 적거나 응답이 충분히 빠를 때. Azure는 이때 바쁜 데이터베이스가 성능 문제일 가능성은 낮다고 합니다. 이 항목의 기록을 더하면 요청 하나에 SQL 포맷은 0.2845ms, 애플리케이션 포맷은 0.3485ms로, 부하가 없을 때는 옮겨도 빨라지지 않았습니다.",
    "SQL 로직이 꼭 풀어야 하는 성능 병목을 풀 때. Martin Fowler는 2003년 측정에서 복잡한 SQL이 메모리 처리보다 20배 빨랐다고 썼습니다. 그는 수정 용이성을 우선하되, 꼭 개선해야 하는 성능 병목에서는 다른 요인을 뒤로 미룬다고 했습니다.",
  ],
  cases: [
    {
      title: "Azure 아키텍처 센터: SQL에서 만든 주문 XML",
      scenario:
        "XML 포맷을 애플리케이션으로 옮기자 처리량이 크게 늘었습니다. 한 판매 지역의 가장 큰 주문 20개를 Transact-SQL 함수로 가공해 XML로 돌려주던 쿼리를 행만 가져오는 쿼리로 바꾸고, XML은 System.Xml.Linq로 만들었습니다. 처리량은 초당 12요청에서 400요청 넘게 늘었고, 평균 응답 시간은 4초 넘게에서 0.1초 남짓으로 줄었으며, DB의 CPU와 DTU가 포화에 닿는 데 더 오래 걸렸습니다.",
      sourceLabel: "Azure Architecture Center: Busy Database antipattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/busy-database/",
    },
    {
      title: "Martin Fowler: Domain Logic and SQL",
      scenario:
        "SQL로 짠 도메인 로직이 메모리 코드보다 20배 빨랐습니다. Fowler가 같은 로직을 SQL과 메모리 코드로 짜 자신의 노트북에서 비교한 결과입니다. 메모리 쪽을 최적화한 뒤에도 6배 차이가 났고, Fowler는 다중 사용자 환경에서는 쿼리 동작이 크게 달라질 수 있다고 덧붙였습니다. 수정 용이성과 이식성은 로직을 메모리에 두는 쪽에 유리하다고 정리했습니다.",
      sourceLabel: "martinfowler.com: Domain Logic and SQL (2003)",
      sourceUrl: "https://martinfowler.com/articles/dblogic.html",
    },
  ],
  alternatives: [
    {
      name: "불필요한 데이터 조회",
      slug: "extraneous-fetching",
      reason:
        "처리를 DB 밖으로 너무 많이 옮기면 생기는 반대쪽 문제입니다. Azure는 바쁜 데이터베이스가 불필요한 데이터 조회를 고치려고 계산을 DB로 밀어 넣다가 생기기도 한다고 설명합니다.",
    },
    {
      name: "수평 확장과 수직 확장",
      slug: "horizontal-scaling",
      reason:
        "DB 대신 늘리기 쉬운 계층에 일을 맡깁니다. Azure는 DB는 수직 확장에 한계가 있고 수평 확장이 쉽지 않으니, 처리를 VM이나 App Service처럼 쉽게 수평 확장할 수 있는 자원으로 옮기는 편이 나을 수 있다고 합니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "DB가 요청마다 오래 일하면 연결도 그만큼 오래 묶입니다. 이 시뮬레이션의 연결 하나에서 SQL로 포맷한 요청은 동시 요청 50개일 때 응답이 10.78ms, 행만 돌려준 쪽은 8.68ms였습니다.",
    },
  ],
};
