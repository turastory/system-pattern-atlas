import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/keyset-pagination.tsv
// 수치는 research/verify/keyset-pagination에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정, 호스트의 Node 24 클라이언트, events 100만 행, 20행씩).
export const guide: PatternGuide = {
  whenToUse: [
    "깊은 페이지까지 넘기는 큰 목록일 때. OFFSET은 건너뛴 행도 서버에서 읽고 버립니다. 기록한 로컬 실행에서 100만 행의 마지막 페이지는 OFFSET으로 100만 행을 읽어 202ms, 키셋으로 20행을 읽어 0.013ms였습니다.",
    "읽는 사이에 행이 추가되거나 지워지는 목록일 때. OFFSET은 요청마다 위치를 다시 세서 행이 밀리거나 당겨집니다. Slack은 쓰기가 많으면 페이지 창이 결과를 건너뛰거나 중복해 돌려줄 수 있다고 적었습니다. 기록한 로컬 실행에서 1페이지 뒤 새 행 5개가 들어오자 OFFSET 2페이지에 5행이 중복됐고, 키셋은 0행이었습니다.",
    "무한 스크롤이나 다음 페이지만 있는 API일 때. 키셋은 임의 페이지로 건너뛸 수 없지만, 다음 페이지만 읽는 화면에서는 이 제약이 드러나지 않습니다. GitLab 문서는 페이지 번호가 없는 무한 스크롤은 사용자 경험에 영향 없이 키셋을 쓸 수 있다고 설명합니다.",
  ],
  whenNotToUse: [
    "페이지 번호로 바로 건너뛰어야 할 때. 키셋은 앞 페이지의 마지막 키가 있어야 다음 페이지를 읽습니다. Use The Index, Luke!와 Slack 모두 임의 페이지로 건너뛸 수 없다고 설명합니다.",
    "정렬 기준이 자주 바뀌고 정렬마다 인덱스를 둘 수 없을 때. GitLab 문서는 ORDER BY의 모든 컬럼을 덮는 인덱스가 필요하다고 하고, Shopify는 맞는 인덱스가 없으면 페이지 번호보다 느릴 수 있다고 적었습니다. 기록한 로컬 실행에서 인덱스 없는 표의 50만 행 뒤 키셋 페이지는 표 전체를 읽어 62ms였습니다.",
    "목록이 작고 앞쪽 몇 페이지만 읽힐 때. OFFSET의 비용은 건너뛴 행 수를 따라 늘어납니다. 기록한 로컬 실행에서 1,000행 뒤 페이지는 OFFSET으로 1,020행을 읽어 0.16ms였습니다. GitLab 문서도 OFFSET을 가장 쉬운 방법으로 꼽습니다.",
  ],
  cases: [
    {
      title: "Slack Web API: next_cursor",
      scenario:
        "OFFSET 대신 커서로 목록 API를 넘깁니다. Slack은 LIMIT/OFFSET이 큰 데이터에서 잘 확장되지 않고, 쓰기가 많으면 결과를 건너뛰거나 중복할 수 있어 커서로 옮겼습니다. 커서는 유일하고 순서가 있는 컬럼에 기반하고, 응답의 next_cursor는 base64로 감싼 불투명한 문자열이라 엔드포인트마다 내부 방식을 바꿀 수 있습니다. 대신 클라이언트는 특정 페이지로 건너뛸 수 없습니다.",
      sourceLabel: "Slack Engineering: Evolving API Pagination at Slack",
      sourceUrl: "https://slack.engineering/evolving-api-pagination-at-slack/",
    },
    {
      title: "Shopify: 상대 커서 페이지네이션",
      scenario:
        "상품 목록 API를 페이지 번호에서 상대 커서로 바꿨습니다. 상품 1,400만 개 테스트 샵에서 OFFSET 100,000은 2,221.60ms, 마지막 id를 기억하는 방식은 5.24ms였고, OFFSET 1,000,000 이상은 계속 타임아웃됐습니다. title로 정렬할 때는 title만으로는 행을 건너뛸 수 있어 id를 함께 저장하고, title과 id에 인덱스를 둡니다.",
      sourceLabel: "Shopify Engineering: Pagination with Relative Cursors",
      sourceUrl: "https://shopify.engineering/pagination-relative-cursors",
    },
    {
      title: "Stripe API: starting_after",
      scenario:
        "목록 API가 객체 id를 커서로 받습니다. starting_after에 앞 페이지 마지막 객체의 id를 넣으면 그다음 객체들을 최신순으로 돌려주고, ending_before는 앞 페이지를 돌려줍니다. limit은 1에서 100이고, has_more가 다음 페이지가 있는지 알려 줍니다.",
      sourceLabel: "Stripe API Reference: Pagination",
      sourceUrl: "https://docs.stripe.com/api/pagination",
    },
    {
      title: "GitLab: 키셋 페이지네이션 지침",
      scenario:
        "큰 테이블의 목록을 키셋으로 넘깁니다. GitLab 문서의 예에서 OFFSET 999980인 페이지는 20행을 위해 100만 행을 읽어 5.5초, 첫 페이지는 약 2.1ms였습니다. 정렬 컬럼이 유일하지 않으면 라이브러리가 기본 키 id를 더하고, 커서를 쓰는 둘째 페이지 쿼리가 느릴 수 있어 첫 페이지와 함께 확인합니다.",
      sourceLabel: "GitLab Docs: Pagination guidelines",
      sourceUrl: "https://docs.gitlab.com/development/database/pagination_guidelines/",
    },
  ],
  alternatives: [
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "PostgreSQL에서 정렬된 출력을 내는 인덱스는 B-tree뿐입니다. ORDER BY와 맞는 인덱스가 있으면 LIMIT n의 첫 n행을 나머지를 읽지 않고 꺼냅니다.",
    },
    {
      name: "복합 인덱스 컬럼 순서",
      slug: "composite-index-order",
      reason:
        "정렬과 같은 순서의 복합 인덱스가 키셋 조회를 받칩니다. ORDER BY created_at DESC, id DESC에는 (created_at, id) 인덱스가 맞습니다. 기록한 로컬 실행에서 행 값 비교가 그 인덱스의 Index Cond가 되어 20행만 읽었습니다.",
    },
    {
      name: "실행 계획",
      slug: "query-execution-plan",
      reason:
        "OFFSET이 버리는 행이 EXPLAIN ANALYZE에 드러납니다. 실제 행 수에 건너뛴 행까지 잡힙니다. GitLab 문서는 커서를 쓰는 둘째 페이지 쿼리가 느릴 수 있어 첫 페이지와 둘째 페이지의 성능을 모두 확인하라고 합니다.",
    },
    {
      name: "시간순 ID",
      slug: "time-ordered-id",
      reason:
        "생성 순서로 커지는 id는 혼자서 커서가 됩니다. 고유하고 생성 순서로 커지므로 최신순 정렬 키와 타이브레이커를 겸합니다. Slack의 예는 자동 증가 기본 키 id 하나로 커서를 만들고, Shopify는 결과를 id로 정렬하고 마지막 id를 기억하는 방식을 가장 쉬운 형태로 꼽습니다.",
    },
  ],
};
