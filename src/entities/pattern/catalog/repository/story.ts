import type { SceneId } from "@/entities/pattern/catalog/repository/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/repository.tsv
// 기록한 실행: research/verify/repository/run.sh (results.tsv, recordedRuns.ts)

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
        term: "리포지토리",
        gloss:
          "도메인 객체를 컬렉션처럼 다루는 인터페이스 뒤에 저장소 접근을 숨기고, 도메인과 데이터 매핑 계층 사이를 중재하는 패턴입니다.",
      },
      {
        term: "애그리거트",
        gloss:
          "함께 일관성을 지켜야 하는 도메인 객체 묶음입니다. 리포지토리는 애그리거트 루트마다 하나 둡니다.",
      },
      {
        term: "인메모리 페이크",
        gloss:
          "리포지토리 인터페이스를 메모리 자료 구조로 구현한 테스트 대역입니다. 테스트가 DB 없이 돕니다.",
      },
      {
        term: "제네릭 리포지토리",
        gloss: "테이블마다 findAll, findById 같은 같은 메서드만 주는 리포지토리입니다.",
      },
      {
        term: "N+1 쿼리",
        gloss: "목록을 한 번 읽은 뒤 항목마다 쿼리를 하나씩 더 보내는 조회 방식입니다.",
        slug: "n-plus-one",
      },
      {
        term: "화면에 맞춘 조회 메서드",
        gloss:
          "한 화면이나 한 유스케이스가 필요한 행과 열만 쿼리 한 번으로 읽도록 이름 붙인 리포지토리 메서드입니다.",
      },
    ],
    chapters: [
      {
        keyword: "인라인 SQL",
        title: "도메인 코드에서 SQL을 바로 쓰기",
        scene: "inline",
        body: [
          "가장 쉬운 길은 가입, 주문, 영수증, 마케팅, 고객 지원 코드가 DB 연결을 받아 필요한 SQL을 그 자리에서 쓰는 것입니다. 이 항목의 기록은 Node 24의 node:sqlite로 작은 가게 lab을 만들고, TypeScript 컴파일러 API로 SQL 문자열을 셌습니다.",
          "도메인 파일 5개가 모두 SQL을 가졌고, SQL 문자열 9개 중 8개가 customers.email 컬럼 이름을 썼습니다.",
        ],
        note: {
          kind: "limit",
          text: "테이블 모양이 도메인 코드 곳곳에 박혔습니다. 컬럼 이름 하나를 바꾸면 어떻게 될까요?",
        },
      },
      {
        keyword: "컬럼 이름 바꾸기",
        title: "컬럼 하나를 바꾸면 도메인 파일 다섯 개를 고치는 문제",
        scene: "renameInline",
        body: [
          "기록한 실행에서 email을 email_address로 바꾸자 도메인 파일 5개, 스키마, 테스트 파일 1개가 바뀌었습니다. 모두 10줄을 고쳤습니다. 테스트가 직접 넣던 INSERT 문도 함께 고쳐야 했습니다.",
          "Evans는 DB 접근의 기술적 복잡도가 클라이언트 코드를 덮어 도메인 계층이 빈약해진다고 씁니다. 제약 없는 쿼리는 객체의 필드를 직접 꺼내 캡슐화를 깨고, 도메인 로직이 쿼리와 애플리케이션 코드로 옮겨 갑니다.",
        ],
        note: {
          kind: "limit",
          text: "테이블이 바뀔 때마다 도메인 코드를 함께 고쳐야 합니다. 그렇다면 도메인 코드가 테이블 대신 객체 컬렉션만 보게 하면 어떨까요? 이것이 **리포지토리**입니다.",
        },
      },
      {
        keyword: "리포지토리",
        title: "컬렉션처럼 보이는 인터페이스 뒤로 SQL 옮기기",
        scene: "repository",
        body: [
          "Fowler의 카탈로그는 **리포지토리**를 컬렉션 같은 인터페이스로 도메인 객체에 접근하게 하면서 도메인과 데이터 매핑 계층 사이를 중재하는 것으로 정의합니다. 클라이언트는 쿼리를 선언적으로 만들어 넘기고, 객체를 컬렉션에 넣고 빼듯 다룹니다.",
          "Evans는 전역 접근이 필요한 **애그리거트** 타입마다 리포지토리를 두고, 도메인 전문가에게 의미 있는 기준으로 객체를 고르는 메서드를 주라고 합니다. lab에서는 CustomerRepository 인터페이스를 도메인 쪽에 두고, SQL은 sqlRepositories.ts 한 파일에만 둡니다.",
          "같은 이름 바꾸기에서 바뀐 파일은 스키마와 sqlRepositories.ts 두 개였고, 6줄을 고쳤습니다. 도메인 파일은 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "인터페이스, SQL 구현, 테스트용 구현이라는 층이 생겼습니다. 테스트용 구현은 DB 없이 도메인 테스트를 돌리게 해 줄까요?",
        },
      },
      {
        keyword: "인메모리 페이크",
        title: "DB 없이 도메인 테스트 돌리기",
        scene: "fake",
        body: [
          "Microsoft는 리포지토리 인터페이스를 도메인 계층에 두고 [의존성 주입](dependency-injection)으로 가짜 데이터를 돌려주는 리포지토리를 넣으면, DB 연결 없이 애플리케이션 로직을 단위 테스트할 수 있다고 설명합니다. DB를 거치는 테스트는 통합 테스트이고, 오래 걸리고 병렬 실행에서 결과가 흔들릴 수 있다고 덧붙입니다.",
          "기록한 실행은 node:sqlite import를 막고 도메인 테스트 5개를 돌렸습니다. SQL을 직접 쓰는 쪽은 0개, **인메모리 페이크**를 쓰는 리포지토리 쪽은 5개가 통과했습니다. DB가 필요한 테스트 파일은 5개에서 SQL 구현을 확인하는 1개로 줄었습니다.",
        ],
        note: {
          kind: "limit",
          text: "Jimmy Bogard는 리포지토리가 영속성의 중요한 세부를 감춘다고 지적합니다. 테스트가 통과해도 쿼리가 몇 번 나가는지는 보이지 않습니다. 모든 테이블에 같은 메서드를 주는 리포지토리라면 어떻게 될까요?",
        },
      },
      {
        keyword: "제네릭 리포지토리",
        title: "모든 테이블에 같은 메서드만 주는 제네릭 리포지토리",
        scene: "generic",
        body: [
          "**제네릭 리포지토리**는 Repository<T>에 findAll과 findById만 주고 모든 테이블에 씁니다. 최근 주문 50건과 고객 이름을 보여 주는 화면은 주문을 findAll로 읽어 앱에서 정렬하고, 주문의 고객은 처음 접근할 때 findById로 읽습니다.",
          "lab의 쿼리 로그에서 이 화면은 문장 51개와 행 1,050개를 읽었습니다. 목록 한 번에 주문마다 한 번씩 더 읽는 **N+1 쿼리**입니다. Hibernate 사용자 가이드도 연관마다 select를 따로 보내는 방식을 N+1이라 부릅니다. 50줄을 위해 1,000행을 읽은 것은 Microsoft가 설명하는 [불필요한 데이터 조회](extraneous-fetching) 안티패턴입니다.",
        ],
        note: {
          kind: "limit",
          text: "인터페이스가 쿼리 모양을 감춰, 도메인 코드에서는 루프 안의 findById가 쿼리라는 것이 보이지 않습니다. 그렇다면 리포지토리 메서드를 화면이 필요한 모양에 맞추면 어떨까요?",
        },
      },
      {
        keyword: "화면에 맞춘 조회 메서드",
        title: "화면이 필요한 모양으로 한 번에 읽기",
        scene: "shaped",
        body: [
          "같은 화면을 세 가지로 읽어 쿼리 로그를 비교했습니다. 고객을 IN 한 번으로 모으면 문장 2개, 행 1,050개였습니다. recentWithCustomer처럼 **화면에 맞춘 조회 메서드**가 JOIN, ORDER BY, LIMIT을 한 쿼리에 담자 문장 1개, 행 50개였고, 세 방식의 결과는 같았습니다. 페이지의 schema.sql에서 SQLite 3.53.4는 이 쿼리를 orders_created_at 인덱스로 읽었습니다.",
          "Spring Data JPA는 리포지토리 메서드에 @EntityGraph를 달아 그 쿼리의 fetch plan을 정합니다. Hibernate는 @BatchSize보다 대개 DTO 프로젝션이나 JOIN FETCH가 훨씬 낫다고 권합니다. Microsoft의 eShopOnContainers는 화면용 조회를 아예 리포지토리 밖에 두고 변경만 리포지토리로 하는 [CQRS](cqrs) 방식을 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Repository",
        gloss:
          "A pattern that hides storage access behind a collection-like interface for domain objects and mediates between the domain and data mapping layers.",
      },
      {
        term: "Aggregate",
        gloss:
          "A cluster of domain objects kept consistent together. There is one repository per aggregate root.",
      },
      {
        term: "In-memory fake",
        gloss:
          "A test double that implements the repository interface with in-memory data structures, so tests run without a database.",
      },
      {
        term: "Generic repository",
        gloss:
          "A repository that gives every table the same methods, such as findAll and findById.",
      },
      {
        term: "N+1 query",
        gloss: "Reading a list once and then sending one more query for each item.",
        slug: "n-plus-one",
      },
      {
        term: "Screen-shaped query method",
        gloss:
          "A repository method named for one screen or use case that reads only the rows and columns it needs in one query.",
      },
    ],
    chapters: [
      {
        keyword: "Inline SQL",
        title: "Domain code writes its own SQL",
        scene: "inline",
        body: [
          "The easiest path is for the signup, order, receipt, marketing and support code to take a database connection and write the SQL it needs right there. The recorded runs for this entry built a small shop lab on Node 24's node:sqlite and counted SQL strings with the TypeScript compiler API.",
          "All 5 domain files held SQL, and 8 of the 9 SQL strings named the customers.email column.",
        ],
        note: {
          kind: "limit",
          text: "The table's shape is now spread through the domain code. What happens when one column is renamed?",
        },
      },
      {
        keyword: "Column rename",
        title: "Renaming one column rewrites five domain files",
        scene: "renameInline",
        body: [
          "In the recorded run, renaming email to email_address changed 5 domain files, the schema and 1 test file: 10 lines in all. An INSERT that a test wrote itself had to change too.",
          "Evans writes that the technical complexity of database access swamps the client code, which leads developers to dumb down the domain layer. Unconstrained queries pull fields out of objects, breaching encapsulation, and domain logic moves into queries and application code.",
        ],
        note: {
          kind: "limit",
          text: "Every table change means changing domain code too. What if domain code saw a collection of objects instead of tables? That is a **repository**.",
        },
      },
      {
        keyword: "Repository",
        title: "Move SQL behind a collection-like interface",
        scene: "repository",
        body: [
          "Fowler's catalog defines a **repository** as mediating between the domain and data mapping layers using a collection-like interface for accessing domain objects. Clients build queries declaratively and hand them over, and add and remove objects as they would with a collection.",
          "Evans says to create a repository for each type of **aggregate** that needs global access, with methods that select objects by criteria meaningful to domain experts. In the lab the CustomerRepository interface sits with the domain code, and the SQL lives only in sqlRepositories.ts.",
          "The same rename changed two files, the schema and sqlRepositories.ts: 6 lines. 0 domain files changed.",
        ],
        note: {
          kind: "cost",
          text: "There is now a layer: the interface, the SQL implementation and an implementation for tests. Does that test implementation let domain tests run without a database?",
        },
      },
      {
        keyword: "In-memory fake",
        title: "Run domain tests without a database",
        scene: "fake",
        body: [
          "Microsoft explains that with repository interfaces in the domain layer and [dependency injection](dependency-injection), you can plug in repositories that return fake data and unit test application logic without connectivity to the database. Tests against the database are integration tests, and they can take a long time and give inconsistent results when run in parallel.",
          "The recorded run blocked the node:sqlite import and ran the 5 domain tests. 0 passed on the side that writes SQL itself, and 5 passed on the repository side with an **in-memory fake**. Test files that need a database went from 5 to the 1 that checks the SQL implementation.",
        ],
        note: {
          kind: "limit",
          text: "Jimmy Bogard points out that repositories hide important details of the persistence mechanism. Passing tests don't show how many queries go out. What happens with a repository that gives every table the same methods?",
        },
      },
      {
        keyword: "Generic repository",
        title: "A generic repository with the same methods for every table",
        scene: "generic",
        body: [
          "A **generic repository** gives Repository<T> only findAll and findById and is used for every table. A screen of the 50 newest orders with customer names reads orders with findAll and sorts them in the app, and loads each order's customer with findById on first access.",
          "In the lab's query log this screen ran 51 statements and read 1,050 rows. One list read plus one more per order is an **N+1 query**. The Hibernate user guide also calls a separate select per association N+1. Reading 1,000 rows for 50 lines is the [extraneous fetching](extraneous-fetching) antipattern Microsoft describes.",
        ],
        note: {
          kind: "limit",
          text: "The interface hides the query shape, so domain code doesn't show that the findById in the loop is a query. What if the repository method took the shape the screen needs?",
        },
      },
      {
        keyword: "Screen-shaped query method",
        title: "Read in the shape the screen needs",
        scene: "shaped",
        body: [
          "The lab read the same screen three ways and compared query logs. Collecting the customers with one IN query took 2 statements and 1,050 rows. A **screen-shaped query method**, recentWithCustomer, with JOIN, ORDER BY and LIMIT in one query took 1 statement and 50 rows, and all three gave the same result. With the page's schema.sql, SQLite 3.53.4 read this query through the orders_created_at index.",
          "Spring Data JPA puts @EntityGraph on a repository method to configure the fetch plan of its query. Hibernate recommends a DTO projection or JOIN FETCH as much better than @BatchSize most of the time. Microsoft's eShopOnContainers keeps screen queries out of the repositories altogether and uses repositories only for updates, a [CQRS](cqrs) approach.",
        ],
      },
    ],
  },
};
