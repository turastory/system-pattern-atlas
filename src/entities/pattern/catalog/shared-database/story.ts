import type { SceneId } from "@/entities/pattern/catalog/shared-database/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/shared-database.tsv (guide.ts와 같은 주장만 씁니다)
// 수치는 evidence/verify/shared-database/results.tsv의 로컬 실행 기록입니다(recordedRuns.ts).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "공유 데이터베이스",
        gloss: "여러 서비스가 DB 하나의 같은 테이블을 직접 읽고 씁니다.",
      },
      {
        term: "스키마 결합",
        gloss: "한 팀의 스키마 변경이 그 테이블을 읽는 다른 팀의 코드를 함께 바꾸게 합니다.",
      },
      {
        term: "런타임 결합",
        gloss: "같은 DB를 쓰는 서비스들이 잠금과 자원을 나눠 써 서로를 느리게 하거나 막습니다.",
      },
      {
        term: "서비스별 데이터베이스",
        gloss: "서비스마다 데이터를 비공개로 두고 다른 서비스는 그 서비스의 API로만 읽습니다.",
      },
      {
        term: "스키마 도메인",
        gloss: "함께 쓰이는 테이블 묶음입니다. 질의 하나가 한 도메인의 테이블만 쓰게 검사합니다.",
      },
    ],
    chapters: [
      {
        keyword: "공유 데이터베이스",
        title: "세 팀이 한 스키마를 함께 쓰기",
        scene: "shared",
        body: [
          "고객 팀은 customers 테이블을, 주문 팀은 orders 테이블을 맡습니다. 주문 팀과 청구 팀은 고객 이메일과 한도를 customers에서 직접 읽습니다. 서비스 여럿이 DB 하나의 테이블을 직접 읽고 쓰는 이 구조가 **공유 데이터베이스(shared database)**입니다.",
          "microservices.io는 이 방식에서 각 서비스가 다른 서비스의 데이터를 로컬 ACID 트랜잭션으로 자유롭게 읽는다고 설명합니다. 익숙한 트랜잭션으로 일관성을 지키고, DB 하나는 운영하기도 쉽습니다. Datadog은 제품 시장 적합성을 서둘러 찾는 작은 회사가 이 구조로 시작하고, 팀끼리 서로의 데이터를 낮은 지연으로 조인할 수 있다고 씁니다.",
          "이 항목의 로컬 실행은 직접 만든 예시입니다. SQLite에 세 팀의 질의 7개를 두고, 고객 200명과 주문 1,000건을 넣었습니다.",
        ],
        note: {
          kind: "limit",
          text: "customers의 열은 고객 팀만 바꾸지만, 그 열을 읽는 질의는 세 팀의 코드에 흩어져 있습니다. 고객 팀이 열 이름 하나를 바꾸면 어떻게 될까요?",
        },
      },
      {
        keyword: "스키마 결합",
        title: "열 이름 하나에 깨지는 다른 팀 질의",
        scene: "rename",
        body: [
          "고객 팀이 email을 email_address로 바꾸고 자기 질의도 같은 배포에서 고칩니다. SQLite의 RENAME COLUMN은 테이블 정의와 그 열을 참조하는 인덱스, 트리거, 뷰의 이름까지 바꾸지만, 다른 서비스 코드에 들어 있는 SQL은 바꾸지 못합니다.",
          "로컬 실행(SQLite 3.53.4)에서 질의 7개 중 3개가 no such column 오류로 실패했고, 그중 2개는 주문 팀과 청구 팀의 질의였습니다(no such column: c.email). 나머지 하나는 고객 팀이 같은 배포에서 고치는 자기 질의입니다. 한 팀의 스키마 변경이 다른 팀의 코드까지 바꾸게 하는 이 관계가 **스키마 결합**입니다.",
          "microservices.io는 이를 개발 시점 결합이라 부르고, 스키마를 바꾸려면 다른 팀과 조율해야 해서 개발이 느려진다고 씁니다. Fowler는 통합 DB의 스키마 변경은 협상해야 해서 더 복잡하다고 하고, Datadog은 팀들이 스키마가 곧 자기 API가 됐는데 누가 거기에 의존하는지 알 길이 없다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "이름 변경은 오류로 바로 드러납니다. 열 이름은 그대로 두고 타입만 바꾸면 어떨까요?",
        },
      },
      {
        keyword: "타입 변경",
        title: "오류 없이 결과가 바뀌는 타입 변경",
        scene: "typeChange",
        body: [
          "고객 팀이 credit_limit을 센트 단위 정수에서 '1250.00' 같은 소수 문자열로 바꿉니다. SQLite의 ALTER TABLE은 열 타입을 바꾸지 못해서, 새 테이블을 만들고 행을 복사한 뒤 이름을 바꾸는 절차를 씁니다.",
          "SQLite는 TEXT 친화도를 가진 열을 친화도 없는 값과 비교할 때 그 값에도 TEXT 친화도를 적용합니다. 로컬 실행에서 오류는 0건이었고, 질의 3개가 다른 행을 돌려줬습니다. 청구 팀의 big_accounts는 101행에서 134행이 됐고, 주문 팀의 한도 검사는 한도가 950.00달러인 고객 5에게 250,000센트 주문을 허용했습니다.",
          "이 결과는 SQLite의 타입 규칙에서 나온 것이고, 다른 DB는 같은 변경에서 다르게 동작할 수 있습니다. 공통점은 다른 팀의 질의가 바뀐 뜻을 모른 채 계속 돈다는 점입니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스들이 나눠 쓰는 것은 스키마만이 아닙니다. 같은 DB의 잠금과 자원도 함께 씁니다. 고객 팀이 긴 트랜잭션을 여는 동안 주문 팀의 쓰기는 어떻게 될까요?",
        },
      },
      {
        keyword: "런타임 결합",
        title: "다른 테이블인데 막히는 쓰기",
        scene: "lock",
        body: [
          "고객 팀이 BEGIN IMMEDIATE로 트랜잭션을 열고 customers를 고치는 동안, 주문 팀이 orders에 INSERT합니다. SQLite는 DB 파일 하나에 RESERVED 잠금을 한 번에 하나만 허용하고, 그 잠금을 얻지 못한 쓰기는 SQLITE_BUSY로 실패합니다.",
          "로컬 실행에서 바쁨 대기 없이 다른 테이블인 orders에 쓴 INSERT 20번이 모두 database is locked로 실패했습니다. 바쁨 대기를 50ms로 두고 다섯 번 더 시도하자 대기 시간의 중앙값 58.8ms 뒤 같은 오류로 끝났습니다. 주문 테이블을 다른 파일로 옮기자 같은 20번이 모두 성공했습니다.",
          "같은 DB를 쓰는 서비스들이 서로를 느리게 하거나 막는 이 관계가 **런타임 결합**입니다. microservices.io는 모든 서비스가 같은 DB에 접근해 서로 간섭할 수 있다고 쓰고, Stitch Fix는 한 애플리케이션의 오래 걸리는 작업이 다른 애플리케이션을 느리게 한다고 씁니다. 잠금 단위는 DB 제품마다 다르므로 이 수치는 파일 단위로 잠그는 SQLite의 결과입니다. 자원을 나눠 써 생기는 지연은 [시끄러운 이웃](noisy-neighbor)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "스키마와 잠금을 함께 쓰는 한 두 결합은 남습니다. 그렇다면 테이블은 그 주인 서비스만 만지고, 다른 서비스는 API로 묻게 하면 어떨까요?",
        },
      },
      {
        keyword: "서비스별 데이터베이스",
        title: "테이블을 API 뒤로 숨기기",
        scene: "perService",
        body: [
          "microservices.io의 **서비스별 데이터베이스(database per service)**는 서비스의 데이터를 비공개로 두고 그 서비스의 API로만 접근하게 합니다. 방법은 서비스별 비공개 테이블, 서비스별 스키마, 서비스별 DB 서버 중에서 고릅니다. Microsoft는 서비스들이 같은 물리 DB 서버를 써도 안전하고, 같은 스키마나 같은 테이블을 읽고 쓸 때 문제가 생긴다고 설명합니다.",
          "Newman은 재무 코드가 카탈로그의 테이블을 직접 읽지 않게 하고, 카탈로그가 API 호출로 데이터를 내주게 하는 예를 듭니다. 로컬 실행에서 고객 서비스는 customerApi.ts의 contact(id)로만 답하고, 두 마이그레이션 때마다 자기 SQL을 함께 고쳤습니다. 주문 서비스의 영수증 1,000건과 한도 검사 200건은 실패 0건, 바뀐 응답 0건이었고, 주문 쓰기 20번도 잠기지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io는 여러 서비스에 걸친 트랜잭션과 여러 DB의 데이터를 조인하는 질의가 어려워진다고 씁니다. Newman은 보고서 하나에 DB 호출이 두 번이 되고, 외래 키 제약은 서비스가 직접 지켜야 한다고 설명합니다. 여러 서비스의 변경은 [사가](saga)로, 여러 서비스의 데이터를 읽는 질의는 API 조합이나 [CQRS](cqrs)로 맞춥니다. 이미 여러 팀이 쓰는 큰 DB는 한 번에 나눌 수 없습니다. 그동안 경계는 어떻게 지킬까요?",
        },
      },
      {
        keyword: "스키마 도메인",
        title: "DB를 나누기 전에 경계부터 지키기",
        scene: "lint",
        body: [
          "GitHub은 함께 쓰이는 테이블 묶음을 **스키마 도메인**으로 정해 db/schema-domains.yml에 적었습니다. 질의 린터는 한 질의가 같은 도메인의 테이블만 쓰는지 개발과 테스트 환경에서 검사하고, CI에서 새 위반을 막습니다. 트랜잭션 린터는 운영에서 표본을 떠 같은 검사를 합니다. 이렇게 나눈 뒤 mysql1에 있던 데이터를 맡은 호스트의 부하가 50% 줄었다고 밝혔습니다.",
          "같은 방식의 린터 domains.go를 이 항목의 질의 7개에 돌리자 4개가 다른 팀의 테이블을 쓴다고 나왔습니다. 이 목록이 API로 옮겨야 할 질의입니다.",
          "Datadog은 도메인별 스키마를 만들고 도메인 사이 외래 키를 없애는 논리적 분리, 프록시와 권한으로 직접 접근을 줄이는 단계, 새 인스턴스로 옮기는 물리적 분리의 세 단계로 나눕니다. Newman도 애플리케이션 코드는 그대로 두고 스키마부터 나눠, 되돌릴 여지를 남긴 뒤 서비스를 나누라고 권합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Shared database",
        gloss: "Several services read and write the same tables of one database directly.",
      },
      {
        term: "Schema coupling",
        gloss:
          "One team's schema change forces changes in the code of other teams that read the table.",
      },
      {
        term: "Runtime coupling",
        gloss:
          "Services on the same database share its locks and resources, so they can slow or block one another.",
      },
      {
        term: "Database per service",
        gloss:
          "Each service keeps its data private, and other services read it only through that service's API.",
      },
      {
        term: "Schema domain",
        gloss:
          "A set of tables used together; a check makes each query use tables of one domain only.",
      },
    ],
    chapters: [
      {
        keyword: "Shared database",
        title: "Three teams on one schema",
        scene: "shared",
        body: [
          "The customer team owns the customers table and the order team owns orders. The order and billing teams read customer emails and limits straight from customers. Several services reading and writing the tables of one database directly is a **shared database**.",
          "microservices.io explains that each service then freely accesses data owned by other services using local ACID transactions. Familiar transactions keep the data consistent, and a single database is simpler to operate. Datadog writes that small companies looking for product-market fit start this way, and that teams can join against each other's data with low latency.",
          "This entry's local runs use a constructed example: seven queries of three teams on SQLite, with 200 customers and 1,000 orders.",
        ],
        note: {
          kind: "limit",
          text: "Only the customer team changes the columns of customers, but the queries that read them are spread over three teams' code. What happens when the customer team renames one column?",
        },
      },
      {
        keyword: "Schema coupling",
        title: "One rename breaks another team's queries",
        scene: "rename",
        body: [
          "The customer team renames email to email_address and fixes its own queries in the same release. SQLite's RENAME COLUMN changes the name in the table definition and in every index, trigger and view that references the column, but not in SQL that lives in another service's code.",
          "In the local run (SQLite 3.53.4), 3 of the 7 queries failed with a no such column error, and 2 of them belonged to the order and billing teams (no such column: c.email). The third is the customer team's own query, which it fixes in the same release. One team's schema change forcing changes in another team's code is **schema coupling**.",
          "microservices.io calls this development time coupling: schema changes have to be coordinated with other teams, which slows development down. Fowler writes that changes to an integration database are more complex because they have to be negotiated, and Datadog writes that teams find their database schema is their API, with no way to know who depends on it.",
        ],
        note: {
          kind: "limit",
          text: "A rename shows up as an error right away. What if the name stays and only the type changes?",
        },
      },
      {
        keyword: "Type change",
        title: "A type change that changes results without an error",
        scene: "typeChange",
        body: [
          "The customer team changes credit_limit from integer cents to a decimal string such as '1250.00'. SQLite's ALTER TABLE can't change a column's type, so the team creates a new table, copies the rows and renames it.",
          "When SQLite compares a column with TEXT affinity to a value with no affinity, it applies TEXT affinity to that value too. In the local run there were 0 errors, and 3 queries returned other rows. Billing's big_accounts went from 101 rows to 134, and the order team's limit check let customer 5, whose limit is $950.00, place a 250,000 cent order.",
          "This result comes from SQLite's type rules, and other databases can behave differently on the same change. What they share is that the other teams' queries keep running without knowing the meaning changed.",
        ],
        note: {
          kind: "limit",
          text: "The schema isn't the only thing services share. They also share the database's locks and resources. What happens to the order team's writes while the customer team holds a long transaction?",
        },
      },
      {
        keyword: "Runtime coupling",
        title: "Writes to another table, blocked",
        scene: "lock",
        body: [
          "While the customer team opens a transaction with BEGIN IMMEDIATE and updates customers, the order team inserts into orders. SQLite allows only one RESERVED lock per database file at a time, and a write that can't get it fails with SQLITE_BUSY.",
          "In the local run, with no busy timeout, all 20 INSERTs into orders, a different table, failed with database is locked. With a 50 ms busy timeout, five more attempts waited a median of 58.8 ms and then failed the same way. With the orders table in another file, the same 20 inserts all succeeded.",
          "Services on the same database slowing or blocking one another is **runtime coupling**. microservices.io writes that because all services access the same database they can potentially interfere with one another, and Stitch Fix writes that long-running operations in one application can slow down others. Lock granularity differs between database products, so these numbers are SQLite's, which locks the whole file. Delays from sharing resources are covered in [noisy neighbor](noisy-neighbor).",
        ],
        note: {
          kind: "limit",
          text: "As long as the schema and the locks are shared, both couplings stay. So what if only the owning service touches its tables, and other services ask its API?",
        },
      },
      {
        keyword: "Database per service",
        title: "Hide the tables behind an API",
        scene: "perService",
        body: [
          "microservices.io's **database per service** keeps a service's data private and accessible only via its API. The options are private tables per service, a schema per service, or a database server per service. Microsoft explains that services can safely share the same physical database server, and that problems occur when they share the same schema or read and write the same tables.",
          "Newman's example stops the finance code from reaching into the catalog's table and has the catalog expose the data through an API call instead. In the local run the customer service answered only through contact(id) in customerApi.ts, and changed its own SQL with each of the two migrations. The order service's 1,000 receipts and 200 limit checks had 0 failures and 0 changed answers, and none of its 20 order writes was locked.",
        ],
        note: {
          kind: "cost",
          text: "microservices.io writes that business transactions spanning several services and queries joining data in several databases become hard. Newman explains that a report then needs two database calls, and that a foreign key constraint becomes something the services must enforce. Changes across services use a [saga](saga); queries over several services' data use API composition or [CQRS](cqrs). A large database that many teams already use can't be split in one step. How do you keep the boundaries in the meantime?",
        },
      },
      {
        keyword: "Schema domain",
        title: "Keep the boundaries before splitting the database",
        scene: "lint",
        body: [
          "GitHub defined sets of tables used together as **schema domains** and listed them in db/schema-domains.yml. A query linter checks in development and test that a query uses only tables of the same domain, and in CI it stops new violations. A transaction linter runs the same check in production with sampling. After the split, GitHub reported a 50% load reduction on the hosts that took over the data once on mysql1.",
          "A linter of the same kind, domains.go, run on this entry's 7 queries found 4 that use another team's tables. That list is the set of queries to move behind an API.",
          "Datadog works in three phases: logical separation (a schema per domain, no foreign keys between domains), access reduction through proxies and permissions, and physical separation onto new instances. Newman also advises splitting the schema first while keeping the application code together, so the change can still be reverted, and splitting the services after that.",
        ],
      },
    ],
  },
};
