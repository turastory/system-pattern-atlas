import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/repository.tsv
// 실행 기록: research/verify/repository (Node v24.21.0의 node:sqlite, SQLite 3.53.4, Apple M4 Pro
// 한 대; evidence/verify/repository)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler의 Patterns of Enterprise Application Architecture 카탈로그에 실린 패턴이고, 카탈로그 페이지는 Edward Hieatt와 Rob Mee를 저자로 적습니다. 정의는 컬렉션 같은 인터페이스로 도메인 객체에 접근하게 하면서 도메인과 데이터 매핑 계층 사이를 중재하는 것입니다. Eric Evans의 도메인 주도 설계도 애그리거트에 접근하는 패턴으로 다룹니다.",
  whenToUse: [
    "같은 테이블의 쿼리가 도메인 코드 곳곳에 흩어질 때. Fowler의 PoEAA 카탈로그는 도메인 클래스가 많거나 쿼리가 많을 때 리포지토리 계층이 쿼리를 만드는 코드를 한곳에 모아 중복을 줄인다고 설명합니다. 이 항목의 기록에서 SQL을 직접 쓰는 쪽은 email 컬럼 이름을 바꾸자 스키마와 함께 도메인 파일 5개, 테스트 1개를 고쳤고, 리포지토리 쪽은 SQL 구현 파일 하나와 스키마만 바뀌었습니다.",
    "도메인 규칙을 DB 없이 테스트하고 싶을 때. Microsoft는 리포지토리 인터페이스를 도메인 계층에 두고 의존성 주입으로 가짜 데이터를 돌려주는 리포지토리를 넣으면, DB 연결 없이 애플리케이션 로직의 단위 테스트를 돌릴 수 있다고 설명합니다. 이 항목의 기록에서 node:sqlite를 막고 도메인 테스트 5개를 돌리자 리포지토리 쪽은 5개 모두, SQL을 직접 쓰는 쪽은 0개가 통과했습니다.",
    "애그리거트 단위로 읽고 고치는 도메인 모델이 있을 때. Evans는 전역 접근이 필요한 애그리거트 타입마다, 그 루트 타입 객체 전체를 메모리 컬렉션처럼 보이게 하는 리포지토리를 두라고 합니다. Microsoft는 애그리거트 루트마다 리포지토리를 하나 두고, 테이블마다 두지 말라고 적습니다.",
  ],
  whenNotToUse: [
    "화면용 조회가 여러 테이블을 자유롭게 엮어야 할 때. Microsoft의 eShopOnContainers는 변경만 리포지토리와 애그리거트로 하고, 조회는 도메인 모델 밖에서 Dapper로 SQL을 바로 씁니다. 애그리거트 규칙에 묶이지 않아 필요한 테이블을 마음대로 조인할 수 있어 리포지토리보다 유연하다고 설명합니다.",
    "테이블마다 같은 메서드만 주는 제네릭 리포지토리로 끝낼 때. findAll과 findById만 있으면 화면은 목록을 다 읽고 항목마다 한 번 더 읽게 됩니다. 이 항목의 기록에서 주문 50건 화면이 이 방식으로 문장 51개와 행 1,050개를 읽었고, 화면에 맞춘 메서드는 문장 1개와 행 50개였습니다.",
    "영속성 세부를 감추는 것이 오히려 해가 될 때. Microsoft 가이드에 실린 Jimmy Bogard의 의견은 리포지토리가 영속성 메커니즘의 중요한 세부를 감추고, 리포지토리를 목으로 바꾸어도 실제 DB와의 통합 테스트는 여전히 필요하다는 것입니다. Microsoft도 리포지토리는 DDD에 꼭 필요한 패턴이 아니라고 적습니다.",
  ],
  cases: [
    {
      title: "Microsoft eShopOnContainers: 주문 서비스의 OrderRepository",
      scenario:
        "주문 마이크로서비스는 애그리거트 루트마다 리포지토리를 하나 두고, IOrderRepository가 IRepository<Order>를 확장하며 제네릭 인터페이스는 IAggregateRoot 타입만 받습니다. 구현은 EF Core의 DbContext가 이미 구현한 리포지토리와 Unit of Work에 기대고, 화면용 조회는 리포지토리 밖에서 Dapper로 합니다.",
      sourceLabel: "Microsoft Learn: Designing the infrastructure persistence layer",
      sourceUrl:
        "https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design",
    },
    {
      title: "Spring Data JPA: 인터페이스만 쓰는 리포지토리",
      scenario:
        "개발자는 CrudRepository를 확장한 인터페이스만 선언하고, findByEmailAddressAndLastname 같은 메서드 이름에서 Spring Data JPA가 JPQL 쿼리를 만듭니다. 지연 로딩 연관을 한 쿼리로 함께 읽어야 하면 리포지토리 메서드에 @EntityGraph를 달아 그 쿼리의 fetch plan을 정합니다.",
      sourceLabel: "Spring Data JPA reference: JPA Query Methods",
      sourceUrl: "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html",
    },
    {
      title: "Hibernate ORM: 연관마다 따로 읽는 SELECT fetch",
      scenario:
        "Hibernate 5.2 사용자 가이드는 연관 데이터를 SQL select 한 번씩 따로 읽는 방식을 N+1이라 부르고, EAGER 연관을 JOIN FETCH하지 않으면 보조 select가 나가 N+1 문제가 생길 수 있다고 적습니다. @BatchSize가 N+1보다는 낫지만 대개 DTO 프로젝션이나 JOIN FETCH가 훨씬 낫다고 권합니다.",
      sourceLabel: "Hibernate ORM 5.2 User Guide: Fetching",
      sourceUrl:
        "https://docs.hibernate.org/orm/5.2/userguide/html_single/chapters/fetching/Fetching.html",
    },
  ],
  alternatives: [
    {
      name: "N+1 쿼리",
      slug: "n-plus-one",
      reason:
        "제네릭 리포지토리와 지연 로딩이 함께 일으키기 쉽습니다. 이 항목의 기록에서 주문마다 findById를 부른 화면은 주문 50건에 문장 51개를 보냈습니다. 화면에 맞춘 리포지토리 메서드나 IN 한 번으로 줄입니다.",
    },
    {
      name: "CQRS",
      slug: "cqrs",
      reason:
        "함께 씁니다. Microsoft는 변경은 리포지토리와 애그리거트 루트로만 하고, 상태를 바꾸지 않는 조회는 다른 경로로 해도 된다고 설명합니다.",
    },
    {
      name: "헥사고날 아키텍처",
      slug: "hexagonal-architecture",
      reason:
        "리포지토리 인터페이스가 포트, SQL 구현이 어댑터 역할을 합니다. Microsoft는 영속성 추상화를 도메인 모델에 인터페이스로 두고, 구현은 영속성 기술별 어댑터로 다른 곳에 둔다고 설명합니다.",
    },
    {
      name: "테스트 대역",
      slug: "test-double",
      reason:
        "함께 씁니다. 리포지토리 인터페이스를 인메모리 페이크로 바꿔 DB 없이 도메인 로직을 테스트합니다. 페이크는 UNIQUE 같은 제약도 같은 규칙으로 흉내 내야 하고, SQL 구현은 실제 DB 통합 테스트로 따로 확인합니다.",
    },
    {
      name: "불필요한 데이터 조회",
      slug: "extraneous-fetching",
      reason:
        "애그리거트를 통째로 읽는 인터페이스라 필요 없는 행과 열까지 읽기 쉽습니다. Microsoft는 작업에 필요한 것보다 많은 데이터를 읽는 것을 이 안티패턴으로 설명합니다. 이 항목의 기록에서 findAll은 화면 50줄을 위해 주문 1,000행을 읽었습니다.",
    },
  ],
};
