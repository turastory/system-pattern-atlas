import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/extraneous-fetching.tsv
// 실행 기록: research/verify/extraneous-fetching (SQLite 3.53.4 in Node.js 24.21.0, Apple M4 Pro 한 대,
// 다른 작업과 함께 쓴 머신; evidence/verify/extraneous-fetching)
export const guide: PatternGuide = {
  whenToUse: [
    "DB가 돌려준 데이터가 클라이언트에 돌려준 응답보다 훨씬 클 때. Azure 아키텍처 센터는 이 비를 추적하라고 권합니다. Azure 예시에서 DB는 요청마다 80,503바이트를 돌려줬지만 응답은 19,855바이트였습니다. 다른 작업과 함께 쓰던 머신 한 대의 로컬 실행(SQLite)에서는 DB가 10,458,894바이트를 돌려줬고 응답 JSON은 3,379바이트였습니다.",
    "SELECT * 뒤에 애플리케이션에서 거르거나 합하는 코드가 있을 때. Azure는 많은 열을 가져오는 요청은 잘못 설계한 SELECT *에서 오기도 하고, 많은 행을 가져오는 요청은 거르기를 제대로 하지 않는다는 신호일 수 있다고 합니다. Entity Framework에서 AsEnumerable은 거르기가 DB가 아니라 클라이언트에서 일어난다는 힌트입니다.",
    "부하가 늘 때 지연, 처리량, 경합이 함께 나빠질 때. Azure는 증상으로 높은 지연, 낮은 처리량, 데이터 저장소의 경합, 타임아웃으로 인한 HTTP 500이나 503을 듭니다. 같은 자원으로 가는 크고 잦은 I/O와, 네트워크로 큰 데이터를 자주 받는 작업을 찾아보라고 합니다.",
  ],
  whenNotToUse: [
    "부하가 몰릴 때 돌지 않고 시간에 민감하지 않은 작업일 때. Azure는 이런 작업이 느린 것은 다른 중요한 작업을 느리게 하지 않는 한 문제가 아니라며, 월간 운영 통계를 낮은 우선순위 배치로 돌리는 예를 듭니다.",
    "DB가 그 처리에 맞게 설계되지 않았을 때. Azure는 처리를 DB로 옮기는 것이 늘 최선은 아니고, 대부분의 DB는 범용 애플리케이션 엔진이 아니라며 Busy Database 안티패턴을 함께 보라고 합니다.",
    "뺀 열을 나중에 다시 읽을 때. Django 문서는 defer와 only로 뺀 열을 쓰면 ORM이 별도 쿼리로 다시 가져와 오히려 느려진다고 경고합니다. DB는 텍스트가 아닌 열 대부분을 행 단위로 읽으므로 프로파일링 없이 열을 너무 많이 빼지 말라고 합니다.",
    "덜 가져오려다 요청 수가 늘 때. Azure의 잦은 I/O 문서는 요청 수와 요청마다 가져오는 양 사이의 트레이드오프를 실제 사용 패턴으로 정하라고 합니다.",
  ],
  cases: [
    {
      title: "Azure 아키텍처 센터: 모든 열과 클라이언트 쪽 합계",
      scenario:
        "필요한 열만 고르자 응답 시간이 약 4초에서 1.3초로 줄었습니다. Entity Framework로 모든 상품의 모든 열을 가져와 Id와 Name만 돌려주던 메서드를 DB에서 두 열만 고르게 바꾼 결과이고, 같은 동시 사용자 400명 부하에서 처리량은 초당 100에서 350요청으로 늘었습니다. 모든 주문 금액을 받아 메모리에서 더하던 메서드는 SUM을 DB로 옮기자 요청마다 가져온 데이터가 280KB 넘게에서 53바이트로 줄었습니다.",
      sourceLabel: "Azure Architecture Center: Extraneous Fetching antipattern",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/extraneous-fetching/",
    },
    {
      title: "Rails Active Record: select와 pluck",
      scenario:
        "ActiveRecord::Relation은 기본으로 모든 열을 고릅니다. select *를 쓰고, select로 일부 열만 고를 수 있습니다. 고르지 않은 속성을 읽으면 ActiveModel::MissingAttributeError가 납니다. pluck은 ActiveRecord 객체를 만들지 않고 결과를 바로 Ruby 배열로 바꿔, 크거나 자주 도는 쿼리에서 더 빠를 수 있습니다.",
      sourceLabel: "Rails Guides: Active Record Query Interface",
      sourceUrl: "https://guides.rubyonrails.org/active_record_querying.html",
    },
    {
      title: "Django: DB 일은 DB에서",
      scenario:
        "Django는 거르기와 집계를 DB에서 하라고 권합니다. 성능 문서는 거르기를 filter와 exclude로, 집계를 annotate로 하라고 합니다. 모델 객체가 필요 없으면 values()로 딕셔너리만 받고, 개수만 필요하면 len(queryset) 대신 QuerySet.count()를 쓰라고 합니다.",
      sourceLabel: "Django docs: Database access optimization",
      sourceUrl: "https://docs.djangoproject.com/en/5.2/topics/db/optimization/",
    },
  ],
  alternatives: [
    {
      name: "잦은 I/O",
      slug: "chatty-io",
      reason:
        "반대 방향의 실수입니다. Azure는 I/O 요청을 줄이려고 필요할지 모를 데이터를 모두 가져오는 것이 잦은 I/O를 지나치게 보완한 결과인 경우가 많다고 설명합니다.",
    },
    {
      name: "커버링 인덱스",
      slug: "covering-index",
      reason:
        "필요한 열만 고르면 인덱스만으로 답할 수 있습니다. 같은 머신의 로컬 실행(SQLite)에서 SELECT *는 0.1193ms, 커버링 인덱스로 답한 SELECT id, name은 0.0524ms였습니다.",
    },
    {
      name: "키셋 페이지네이션",
      slug: "keyset-pagination",
      reason:
        "끝이 정해지지 않은 목록을 한 번에 정해진 수만 가져옵니다. Azure는 이런 쿼리에 페이지네이션을 쓰라고 권합니다.",
    },
    {
      name: "바쁜 데이터베이스",
      slug: "busy-database",
      reason:
        "처리를 DB로 너무 많이 옮기면 생기는 반대쪽 문제입니다. Azure는 DB가 그 일에 맞게 설계됐을 때만 처리를 옮기라고 합니다.",
    },
  ],
};
