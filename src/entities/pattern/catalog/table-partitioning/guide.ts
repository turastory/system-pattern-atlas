import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/table-partitioning.tsv
// 수치는 research/verify/table-partitioning에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정 한 대, 호스트 Node 24 클라이언트, 이벤트 300만 행).
export const guide: PatternGuide = {
  whenToUse: [
    "오래된 데이터를 기간 단위로 지울 때. PostgreSQL 문서는 한 번에 지울 데이터가 한 파티션에 모이게 설계하라고 권합니다. 파티션을 떼거나 지우는 것이 대량 DELETE보다 훨씬 빠르고 VACUUM 부담도 없습니다. 기록한 로컬 실행에서 1월 254,795행을 지우는 데 DELETE는 91ms와 VACUUM 62ms가 걸렸고, 파티션 DETACH와 DROP은 합쳐 5ms였습니다.",
    "대부분의 조회가 파티션 키 범위로 좁혀질 때. PostgreSQL 문서는 자주 읽는 행이 한 파티션이나 몇 파티션에 모여 있을 때 성능이 크게 좋아질 수 있다고 설명합니다. GitLab도 날짜 범위 파티셔닝은 대부분의 쿼리가 특정 기간을 읽어야 잘 맞는다고 적었습니다.",
    "테이블과 인덱스가 서버 메모리보다 커질 때. PostgreSQL 문서의 어림 기준은 테이블이 DB 서버의 물리 메모리보다 클 때입니다. 기록한 로컬 실행에서 created_at 인덱스는 한 테이블일 때 67.4MB, 3월 파티션 하나는 5.8MB였습니다.",
  ],
  whenNotToUse: [
    "주요 조회에 파티션 키 조건이 없을 때. 키 조건이 없으면 프루닝할 파티션이 없어 모든 파티션의 인덱스를 읽습니다. 기록한 로컬 실행에서 device_id 조회는 파티션 12개의 인덱스를 읽어 36블록, 한 테이블은 5블록이었습니다.",
    "테이블이 메모리에 들어가고 인덱스로 충분할 때. PostgreSQL 문서는 파티셔닝이 테이블이 아주 클 때만 값을 한다고 설명합니다. 기록한 로컬 실행에서 읽은 블록이 모두 메모리에 있던 3월 count(*)는 한 테이블의 created_at 인덱스가 9.31ms, 3월 파티션이 11.19ms로 파티션 쪽이 느렸습니다.",
    "DB 서버 한 대의 쓰기나 저장 한계가 병목일 때. 파티션은 모두 같은 서버에 있습니다. Figma는 테이블 하나가 수 TB로 커지고 RDS의 IOPS 한계가 다가오자, 테이블 단위로는 더 나눌 수 없어 여러 DB로 수평 샤딩했습니다.",
    "파티션 키 없이 id만으로 전역 유일성이 필요할 때. PostgreSQL과 MySQL 모두 유일 제약에 파티션 키 컬럼이 모두 들어가야 합니다. 기록한 로컬 실행에서 PRIMARY KEY (id, created_at)은 같은 id를 3월과 4월에 한 번씩 받아들였습니다.",
  ],
  cases: [
    {
      title: "GitLab: audit_events 날짜 범위 파티셔닝",
      scenario:
        "audit_events가 애플리케이션 DB에서 처음 파티셔닝한 테이블입니다. 기본 키에 파티션 키를 넣어 PRIMARY KEY (id, created_at)을 쓰고, partition manager가 retain_for보다 오래된 파티션을 떼어 냈다가 유예 기간(기본 1주) 뒤에 지웁니다.",
      sourceLabel: "GitLab Docs: Date range partitioning",
      sourceUrl: "https://docs.gitlab.com/development/database/partitioning/date_range/",
    },
    {
      title: "Aha!: 수십억 행 audits 테이블을 월별 파티션으로",
      scenario:
        "DB의 절반 가까이를 차지한 audits 테이블을 시간순 id 범위로 한 달씩 나눴습니다. 기존 테이블은 NOT VALID CHECK 제약을 붙여 검증한 뒤 ATTACH PARTITION으로 붙여 복사 없이 옮겼습니다. 12개월이 지난 파티션은 S3에 보관한 뒤 떼어 내고 지워, 매달 수천만 행을 지우던 DELETE를 대신합니다.",
      sourceLabel: "Aha! Engineering: Partitioning a large table in PostgreSQL with Rails (2025)",
      sourceUrl:
        "https://www.aha.io/engineering/articles/partitioning-a-large-table-in-postgresql-with-rails",
    },
    {
      title: "pg_partman: 파티션 미리 만들기와 보존 기간",
      scenario:
        "PostgreSQL 내장 선언적 파티셔닝 위에서 시간 기준 파티션을 관리하는 오픈소스 확장입니다. premake 기본값 4로 현재 파티션 앞에 파티션을 미리 만들고, 보존 기간이 지난 파티션은 기본으로 지우지 않고 떼어 내기만 합니다. 범위 밖 행을 받을 DEFAULT 파티션도 만들어 둡니다.",
      sourceLabel: "pg_partman: documentation (GitHub)",
      sourceUrl: "https://github.com/pgpartman/pg_partman/blob/development/doc/pg_partman.md",
    },
  ],
  alternatives: [
    {
      name: "샤딩",
      slug: "sharding",
      reason:
        "여러 DB 서버로 나누는지 한 DB 안에서 테이블만 나누는지의 차이입니다. 쓰기와 저장이 서버 한 대를 넘으면 샤딩이, 한 대 안에서 조회와 삭제를 줄이려면 파티셔닝이 맞습니다.",
    },
    {
      name: "실행 계획",
      slug: "query-execution-plan",
      reason:
        "파티션 프루닝이 되는지는 EXPLAIN으로 확인합니다. 계획에 남은 파티션과 Subplans Removed, never executed가 읽는 파티션 수를 보여 줍니다.",
    },
    {
      name: "B-트리 인덱스",
      slug: "b-tree-index",
      reason:
        "좁은 범위 조회만 빠르게 하려면 인덱스가 먼저입니다. 기록한 로컬 실행에서 한 테이블의 created_at 인덱스가 3월 파티션 전체 읽기보다 적은 블록을 읽었습니다.",
    },
    {
      name: "다중 버전 동시성 제어",
      slug: "mvcc",
      reason:
        "PostgreSQL의 DELETE가 dead tuple을 남기는 이유입니다. 파티션을 통째로 지우면 행 버전을 하나씩 정리할 일이 없습니다.",
    },
  ],
};
