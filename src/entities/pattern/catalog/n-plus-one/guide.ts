import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/n-plus-one.tsv
// 수치는 research/verify/n-plus-one에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정에 pg_stat_statements, 호스트의 Node 24 클라이언트).
export const guide: PatternGuide = {
  whenToUse: [
    "목록을 그리는 루프 안에서 연관 객체를 읽을 때. ORM의 지연 로딩은 연관을 처음 읽는 순간 쿼리를 하나 보냅니다. Rails 가이드의 예에서 책 10권과 각 저자의 성을 출력하는 코드는 쿼리 11개를 실행합니다. 기록한 로컬 실행에서 글 100개와 작성자를 이렇게 불러오자 쿼리 101개에 37ms가 걸렸습니다.",
    "페이지 크기나 DB까지의 왕복에 비례해 응답이 느려질 때. 쿼리 하나하나는 빨라도 왕복이 항목 수만큼 쌓입니다. 기록한 로컬 실행에서 왕복을 약 3.5ms로 늘리자 글 10개는 59ms, 100개는 450ms, 500개는 2.3초였습니다.",
    "같은 모양의 쿼리가 요청 하나에 여러 번 찍힐 때. pg_stat_statements는 상수만 다른 쿼리를 한 항목으로 묶고 calls에 실행 횟수를 셉니다. 기록한 로컬 실행에서 id로 작성자를 찾는 쿼리가 calls 100으로 찍혔고, 서버 실행 시간은 평균 0.003ms였습니다.",
  ],
  whenNotToUse: [
    "항목 수가 작고 늘지 않으며 왕복이 짧을 때. 기록한 로컬 실행에서 왕복 약 0.4ms에 글 10개는 쿼리 11개로 4.9ms였습니다. Sentry의 N+1 탐지기도 반복된 쿼리가 보통 다섯 개를 넘고 합계가 50ms를 넘을 때만 문제로 올립니다.",
    "다음 쿼리가 앞 쿼리의 결과에 달려 있을 때. 모을 키를 미리 알 수 없어 IN 하나로 묶을 수 없습니다. libpq 문서는 이런 경우 파이프라인도 동기화 지점을 두고 왕복 한 번을 기다려야 한다고 설명합니다.",
    "has many 관계를 쿼리 두 번으로 나눠 불러올 때. 쿼리 수가 항목 수를 따라 늘지 않으므로 N+1이 아닙니다. JOIN 하나로 받으면 부모 열이 자식 행마다 반복되고, Django의 select_related는 이 때문에 외래 키와 일대일 관계에만 쓸 수 있습니다. 기록한 로컬 실행에서 작성자 20명과 글 2000개를 JOIN 하나로 받자 1.30 MB, 쿼리 두 번으로 받자 83 KB였습니다.",
  ],
  cases: [
    {
      title: "Rails Active Record",
      scenario:
        "Book.limit(10)을 돌며 저자의 성을 출력하면 책 10권에 쿼리 1개, 저자에 10개로 모두 11개를 실행합니다. includes는 가장 성능 좋은 쿼리로 연관을 불러오려 하고, preload는 연관마다 쿼리 하나, eager_load는 LEFT OUTER JOIN 하나로 불러옵니다. strict_loading을 켜면 지연 로딩을 시도할 때 ActiveRecord::StrictLoadingViolationError가 납니다.",
      sourceLabel: "Rails Guides: Active Record Query Interface",
      sourceUrl: "https://guides.rubyonrails.org/active_record_querying.html",
    },
    {
      title: "Django QuerySet",
      scenario:
        "select_related는 SQL JOIN으로 외래 키 관계의 객체를 같은 쿼리에서 가져옵니다. 많은 쪽 관계에서 결과가 커지는 것을 피하려고 외래 키와 일대일 관계로 제한합니다. prefetch_related는 관계마다 쿼리를 따로 보내고 Python에서 합쳐, 다대다와 역방향 외래 키도 미리 불러옵니다.",
      sourceLabel: "Django docs: QuerySet API reference",
      sourceUrl: "https://docs.djangoproject.com/en/5.2/ref/models/querysets/",
    },
    {
      title: "GitLab QueryRecorder",
      scenario:
        "테스트에서 N+1 쿼리를 잡습니다. ActiveRecord가 실행한 SQL 쿼리 수를 세어, 쿼리 수가 기대값을 넘으면 테스트를 실패시킵니다.",
      sourceLabel: "GitLab Docs: QueryRecorder",
      sourceUrl: "https://docs.gitlab.com/development/database/query_recorder/",
    },
    {
      title: "Sentry N+1 Query 탐지",
      scenario:
        "트레이스에서 설명이 비슷한 DB 스팬이 겹치지 않고 연달아 나오면 N+1로 올립니다. 반복 스팬의 합계가 50ms를 넘고, 수가 보통 다섯 개를 넘고, 앞에 DB 스팬이 하나 있어야 합니다. 예시의 해결책은 Django select_related로 JOIN해 저자를 미리 불러오는 것입니다.",
      sourceLabel: "Sentry Docs: N+1 Queries",
      sourceUrl:
        "https://docs.sentry.io/product/issues/issue-details/performance-issues/n-one-queries/",
    },
  ],
  alternatives: [
    {
      name: "배칭",
      slug: "batching",
      reason:
        "항목마다 보내던 조회를 IN 조회 하나로 모읍니다. GraphQL처럼 리졸버가 따로 load를 부르는 구조에서는 DataLoader가 한 실행 프레임의 load를 모아 배치 함수 한 번으로 보냅니다.",
    },
    {
      name: "잦은 I/O",
      slug: "chatty-io",
      reason:
        "N+1은 DB 쿼리에서 나타나는 잦은 I/O입니다. Azure 아키텍처 센터는 ORM이 자식 레코드를 하나씩 가져오면 문제가 가려진다며 이를 N+1 문제라 부르고, 요청을 더 크고 적게 묶으라고 권합니다.",
    },
    {
      name: "새는 추상화의 법칙",
      slug: "leaky-abstractions",
      reason:
        "ORM이 쿼리를 감춰도 쿼리 수 같은 성능 세부는 드러납니다. 지연 로딩은 코드에서 속성을 읽는 것처럼 보이지만 실제로는 왕복 한 번입니다.",
    },
  ],
};
