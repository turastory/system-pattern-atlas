import type { SceneId } from "@/entities/pattern/catalog/table-partitioning/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/table-partitioning.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/table-partitioning에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정 한 대, 호스트 Node 24 클라이언트).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "dead tuple",
        gloss:
          "UPDATE나 DELETE 뒤에도 바로 지워지지 않고 남은 옛 행 버전입니다. VACUUM이 치워야 공간을 다시 씁니다.",
      },
      {
        term: "범위 파티셔닝",
        gloss:
          "파티션 키 값의 겹치지 않는 범위마다 파티션을 하나씩 두는 방식입니다. 시간 데이터를 월별로 나눌 때 씁니다.",
      },
      {
        term: "파티션 프루닝",
        gloss: "조건에 맞는 행이 있을 수 없는 파티션을 계획이나 실행에서 빼고 읽는 최적화입니다.",
      },
      {
        term: "실행 시점 프루닝",
        gloss:
          "바인드 파라미터나 서브쿼리처럼 실행할 때 알게 되는 값으로 파티션을 빼는 프루닝입니다.",
      },
      {
        term: "파티션 키",
        gloss:
          "행이 들어갈 파티션을 정하는 컬럼입니다. 조회 조건과 기본 키도 이 컬럼을 따라야 합니다.",
      },
      {
        term: "DEFAULT 파티션",
        gloss: "어느 파티션 범위에도 맞지 않는 행을 받는 파티션입니다.",
      },
    ],
    chapters: [
      {
        keyword: "dead tuple",
        title: "큰 테이블에서 지난달 행 지우기",
        scene: "delete",
        body: [
          "시계열 테이블은 계속 커지고, 보존 기간이 지난 행은 지워야 합니다. 가장 쉬운 방법은 한 테이블에 모두 담고 오래된 행을 DELETE하는 것입니다. PostgreSQL에서 DELETE는 옛 행 버전을 바로 지우지 않아 **dead tuple**로 남고, VACUUM이 나중에 치웁니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12에 2026년 한 해의 이벤트 300만 행을 events_flat 한 테이블에 넣고, autovacuum을 끈 채 1월 254,795행을 지웠습니다. DELETE는 91ms에 WAL 42.0MB를 쓰고 dead tuple 254,795개를 남겼습니다. 이어서 VACUUM이 62ms에 WAL 28.9MB를 더 썼고, 테이블 크기는 490.8MB 그대로였습니다. PostgreSQL 문서대로 VACUUM은 공간을 재사용하게 표시할 뿐 운영체제에 돌려주지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "지울 행이 한 달치로 모여 있는데도 행마다 지우고 치웁니다. Aha!도 매달 수천만 행을 지우는 일이 dead tuple, VACUUM, bloat를 만든다고 적었습니다. 한 달치 행을 처음부터 따로 담아 두면 어떨까요?",
        },
      },
      {
        keyword: "범위 파티셔닝",
        title: "월별 파티션에 담고 통째로 떼어 내기",
        scene: "drop",
        body: [
          "**범위 파티셔닝**은 테이블을 파티션 키 값의 겹치지 않는 범위로 나눕니다. 파티션 테이블 자체는 저장 공간이 없고, 각 파티션이 보통의 테이블입니다. PostgreSQL은 넣는 행을 파티션 키 값에 맞는 파티션으로 보내고, 범위는 아래쪽을 포함하고 위쪽은 포함하지 않습니다.",
          "같은 300만 행을 created_at으로 나눈 월별 파티션 12개에 넣었습니다. 1월 파티션을 DETACH PARTITION CONCURRENTLY로 떼어 내는 데 2ms, DROP TABLE에 3ms가 걸렸고, WAL은 둘을 합쳐 177,960바이트였습니다. 파티션이 차지하던 44.1MB가 함께 지워졌고 남은 파티션의 dead tuple은 0개였습니다. PostgreSQL 문서도 파티션을 떼거나 지우는 것이 대량 DELETE보다 훨씬 빠르고 VACUUM 부담이 없다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "테이블이 12개로 나뉘었으니 조회도 맞는 파티션을 찾아야 합니다. 3월만 묻는 쿼리는 어느 파티션을 읽을까요?",
        },
      },
      {
        keyword: "파티션 프루닝",
        title: "조건에 맞는 파티션만 읽기",
        scene: "prune",
        body: [
          "WHERE 절이 파티션 키 범위를 좁히면 플래너는 맞는 행이 있을 수 없는 파티션을 계획에서 뺍니다. 이것이 **파티션 프루닝**이고, PostgreSQL은 기본으로 켜 둡니다. 3월 한 달의 count(*)는 파티션 12개 중 events_2026_03 하나만 읽었습니다. [실행 계획](query-execution-plan)에도 그 파티션만 나옵니다.",
          "그래도 이 실행에서 3월 집계는 빨라지지 않았습니다. 차이는 읽은 블록 수에서 보입니다. events_flat은 created_at 인덱스만 읽어 701블록에 9.31ms였고, 파티션은 3월 테이블 전체를 Seq Scan해 3,398블록에 11.19ms였습니다. 두 쪽 모두 모든 블록을 메모리(shared buffers)에서 읽었습니다. 파티셔닝이 줄인 것은 인덱스 크기로, created_at 인덱스는 events_flat이 67.4MB, 3월 파티션이 5.8MB였습니다. PostgreSQL 문서는 파티셔닝이 테이블이 아주 클 때, 대략 서버 메모리보다 클 때 값을 한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "리터럴 값이면 플래너가 계획을 세울 때 범위를 압니다. 값이 바인드 파라미터나 서브쿼리 결과로 오면 어떻게 될까요?",
        },
      },
      {
        keyword: "실행 시점 프루닝",
        title: "실행할 때 안 값으로 파티션 덜어 내기",
        scene: "runtime",
        body: [
          "PREPARE한 쿼리의 generic plan은 $1의 값을 모른 채 만들어집니다. PostgreSQL은 이런 값으로도 실행을 시작할 때 파티션을 빼는데, 이것이 **실행 시점 프루닝**입니다. 이렇게 빠진 파티션은 EXPLAIN에 나오지 않고 Subplans Removed로 개수만 보입니다.",
          "plan_cache_mode를 force_generic_plan으로 두고 3월 첫 주를 조회하자 Subplans Removed: 11이 찍히고 3월 파티션만 남았습니다. 시작 값을 서브쿼리 max(created_at) - 1일로 주자 12개 파티션이 모두 계획에 있었지만, 11개는 never executed였고 12월 파티션만 읽었습니다.",
        ],
        note: {
          kind: "limit",
          text: "프루닝은 파티션 키에 조건이 있어야 일합니다. 키가 없는 조회는 어느 파티션을 읽어야 할까요?",
        },
      },
      {
        keyword: "파티션 키",
        title: "파티션 키 없는 조회는 모든 파티션 읽기",
        scene: "nokey",
        body: [
          "PostgreSQL 문서는 조회 WHERE 절에 가장 자주 나오는 컬럼을 **파티션 키**로 고르라고 권합니다. 키에 조건이 없으면 뺄 파티션이 없습니다. device_id = 42는 파티션 12개의 device_id 인덱스를 모두 읽어 36블록에 1.15ms였고, events_flat은 인덱스 하나로 5블록에 1.02ms였습니다. 두 쪽 모두 메모리에서 읽은 시간입니다.",
          "파티션 수가 늘면 이 비용도 함께 늡니다. PostgreSQL 문서는 파티션이 너무 많으면 계획 시간과 메모리가 늘고, 대부분의 파티션을 프루닝할 수 있으면 수천 개까지는 무리 없다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "파티션 키는 조회만이 아니라 제약도 정합니다. 기본 키와 유일 제약은 어떻게 될까요?",
        },
      },
      {
        keyword: "DEFAULT 파티션",
        title: "기본 키에 파티션 키 넣기",
        scene: "rules",
        body: [
          "PostgreSQL은 created_at으로 나눈 테이블에 PRIMARY KEY (id)를 거부했습니다. 각 파티션의 인덱스는 그 파티션 안에서만 유일성을 지키므로, 유일 제약에는 파티션 키 컬럼이 모두 들어가야 합니다. PRIMARY KEY (id, created_at)으로 바꾸자 id 5000000이 3월과 4월에 한 번씩, 2행 들어갔습니다. events_flat은 같은 값을 거부했습니다. MySQL도 모든 유일 키가 파티션 식의 모든 컬럼을 써야 합니다.",
          "파티션이 없는 범위의 행도 거부됩니다. 2027-01-05 행은 no partition of relation 오류가 났습니다. **DEFAULT 파티션**을 두자 그 행이 들어갔지만, 그 뒤로 DETACH PARTITION CONCURRENTLY가 거부됐습니다. 운영 도구는 파티션을 미리 만들어 둡니다. pg_partman은 기본으로 현재 파티션 앞 4개와 DEFAULT 파티션을 만들고, GitLab의 partition manager는 보존 기간이 지난 파티션을 떼어 냈다가 지웁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Dead tuple",
        gloss:
          "An old row version that an UPDATE or DELETE leaves behind instead of removing at once. VACUUM has to clear it before the space is reused.",
      },
      {
        term: "Range partitioning",
        gloss:
          "One partition per non-overlapping range of partition key values. Time series are often split by month this way.",
      },
      {
        term: "Partition pruning",
        gloss:
          "Leaving out, at planning or execution, the partitions that cannot hold rows matching the conditions.",
      },
      {
        term: "Run-time pruning",
        gloss:
          "Pruning with values known only at execution, such as bind parameters or subquery results.",
      },
      {
        term: "Partition key",
        gloss:
          "The column that decides which partition a row goes to. Query conditions and primary keys have to follow it too.",
      },
      {
        term: "DEFAULT partition",
        gloss: "A partition that takes rows that fit no other partition's range.",
      },
    ],
    chapters: [
      {
        keyword: "Dead tuple",
        title: "Delete last month from one big table",
        scene: "delete",
        body: [
          "A time-series table keeps growing, and rows past the retention period have to go. The easiest way is to keep everything in one table and DELETE the old rows. In PostgreSQL a DELETE does not remove the old row version at once: it stays as a **dead tuple** until VACUUM clears it.",
          "This scene is a local run recorded on one machine. 3 million events covering 2026 went into one table, events_flat, on PostgreSQL 17.12 in Docker, and the 254,795 rows of January were deleted with autovacuum off. The DELETE took 91 ms, wrote 42.0 MB of WAL and left 254,795 dead tuples. VACUUM then took 62 ms and wrote another 28.9 MB of WAL, and the table stayed at 490.8 MB. As the PostgreSQL docs say, VACUUM marks the space for reuse but does not return it to the operating system.",
        ],
        note: {
          kind: "limit",
          text: "The rows to delete sit together as one month, yet each row is deleted and cleaned up on its own. Aha! also wrote that deleting tens of millions of rows a month causes dead tuples, VACUUM work and bloat. What if each month's rows were kept apart from the start?",
        },
      },
      {
        keyword: "Range partitioning",
        title: "Keep each month in a partition and detach it whole",
        scene: "drop",
        body: [
          "**Range partitioning** splits a table into non-overlapping ranges of the partition key. The partitioned table itself has no storage; each partition is an ordinary table. PostgreSQL routes every inserted row to the partition that matches its key, and each range includes its lower bound and excludes its upper bound.",
          "The same 3 million rows went into 12 monthly partitions by created_at. Detaching January with DETACH PARTITION CONCURRENTLY took 2 ms and DROP TABLE 3 ms, with 177,960 bytes of WAL for both. The 44.1 MB the partition took went with it, and the remaining partitions had 0 dead tuples. The PostgreSQL docs also say that detaching or dropping a partition is far faster than a bulk DELETE and avoids its VACUUM overhead.",
        ],
        note: {
          kind: "cost",
          text: "With the table split into 12, queries have to find the right partitions too. Which partitions does a query for March read?",
        },
      },
      {
        keyword: "Partition pruning",
        title: "Read only the partitions that can match",
        scene: "prune",
        body: [
          "When the WHERE clause narrows the partition key, the planner leaves out the partitions that cannot hold matching rows. This is **partition pruning**, on by default in PostgreSQL. A count(*) of March read only events_2026_03 of the 12 partitions, and the [query execution plan](query-execution-plan) shows only that partition.",
          "Still, the March count got no faster in this run. The difference shows in blocks read: events_flat read only its created_at index, 701 blocks in 9.31 ms, while the partitioned table ran a Seq Scan over the whole March table, 3,398 blocks in 11.19 ms. Both sides found every block in memory (shared buffers). What partitioning shrank was the index: the created_at index was 67.4 MB on events_flat and 5.8 MB on the March partition. The PostgreSQL docs say partitioning pays off when a table would otherwise be very large, roughly larger than the server's memory.",
        ],
        note: {
          kind: "limit",
          text: "With literal values, the planner knows the range when it plans. What happens when the value comes as a bind parameter or a subquery result?",
        },
      },
      {
        keyword: "Run-time pruning",
        title: "Drop partitions with values known only at run time",
        scene: "runtime",
        body: [
          "A generic plan of a PREPAREd query is built without knowing $1. PostgreSQL still removes partitions with such values when execution starts, which is **run-time pruning**. Partitions removed this way do not appear in EXPLAIN; Subplans Removed shows how many there were.",
          "With plan_cache_mode set to force_generic_plan, a query for the first week of March printed Subplans Removed: 11 and kept only March. With the lower bound taken from a subquery, max(created_at) minus one day, all 12 partitions stayed in the plan, but 11 were never executed and only December was read.",
        ],
        note: {
          kind: "limit",
          text: "Pruning needs a condition on the partition key. Which partitions does a query without one have to read?",
        },
      },
      {
        keyword: "Partition key",
        title: "Read every partition when the query has no key",
        scene: "nokey",
        body: [
          "The PostgreSQL docs advise picking as the **partition key** the column that most often appears in the WHERE clauses of queries. Without a condition on it there is nothing to prune. device_id = 42 read the device_id index of all 12 partitions, 36 blocks in 1.15 ms; events_flat read one index, 5 blocks in 1.02 ms, both from memory.",
          "This cost grows with the number of partitions. The PostgreSQL docs say too many partitions lengthen planning and raise memory use, and that a few thousand are handled fairly well when typical queries prune all but a few.",
        ],
        note: {
          kind: "cost",
          text: "The partition key shapes constraints as well as queries. What happens to primary keys and unique constraints?",
        },
      },
      {
        keyword: "DEFAULT partition",
        title: "Put the partition key in the primary key",
        scene: "rules",
        body: [
          "PostgreSQL refused PRIMARY KEY (id) on a table partitioned by created_at. Each partition's index enforces uniqueness only within that partition, so a unique constraint must include every partition key column. With PRIMARY KEY (id, created_at), id 5000000 went in once in March and once in April, 2 rows; events_flat refused the same value. In MySQL too, every unique key must use every column of the partitioning expression.",
          "A row whose range has no partition is refused as well: a row at 2027-01-05 failed with no partition of relation. Adding a **DEFAULT partition** let that row in, but from then on DETACH PARTITION CONCURRENTLY was refused. Partition managers create partitions ahead: pg_partman by default keeps 4 ahead of the current one and also creates a DEFAULT partition, and GitLab's partition manager detaches partitions past their retention and then drops them.",
        ],
      },
    ],
  },
};
