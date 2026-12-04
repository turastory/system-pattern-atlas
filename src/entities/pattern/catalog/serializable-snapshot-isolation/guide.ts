import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/serializable-snapshot-isolation.tsv
// DB 동작은 research/verify/serializable-snapshot-isolation/results.tsv의 실제 실행 결과입니다 (postgres:17.12).
export const guide: PatternGuide = {
  origin:
    "Cahill, Röhm, Fekete가 2008년 SIGMOD 논문 「Serializable Isolation for Snapshot Databases」에서 제시했습니다. 스냅샷 격리의 모든 이상은 의존 그래프의 순환이고, 그 순환에는 동시 트랜잭션 사이의 읽기/쓰기 의존(rw-conflict) 두 개가 이어진 위험한 구조(dangerous structure)가 들어 있다는 관찰에 기반합니다. Kevin Grittner와 Dan Ports가 이를 PostgreSQL 9.1의 SERIALIZABLE로 구현했고, 2012년 VLDB 논문 「Serializable Snapshot Isolation in PostgreSQL」로 설명했습니다.",
  whenToUse: [
    "여러 행으로 조건을 확인하고 다른 행을 고칠 때. 당직 의사, 회의실 예약처럼 쓰기 스큐가 생길 수 있는 확인입니다. 실행 결과 PostgreSQL 17 REPEATABLE READ에서는 둘 다 커밋해 당직이 0명이 됐고, SERIALIZABLE에서는 T2의 COMMIT이 40001로 실패했습니다.",
    "어떤 트랜잭션이 함께 실행될지 모를 때. PostgreSQL 문서는 트랜잭션 하나가 혼자 실행될 때 올바르면, SERIALIZABLE 트랜잭션끼리 어떻게 섞여도 올바르거나 커밋되지 않는다고 설명합니다. 잠가야 할 행을 트랜잭션마다 찾지 않아도 됩니다.",
    "읽기가 쓰기를 막으면 안 될 때. SSI의 술어 잠금(SIReadLock)은 아무것도 막지 않고 의존만 표시합니다. PostgreSQL 문서는 이 감시가 REPEATABLE READ보다 대기를 늘리지 않는다고 적습니다.",
  ],
  whenNotToUse: [
    "실패한 트랜잭션을 다시 실행할 수 없을 때. SSI는 이상이 없는데도 되돌리는 경우가 있고, 40001을 받으면 SQL을 정하는 로직까지 포함해 트랜잭션 전체를 처음부터 다시 실행해야 합니다.",
    "일부 트랜잭션만 SERIALIZABLE로 실행할 때. 보호는 모든 쓰기와 일관된 읽기가 필요한 모든 트랜잭션이 SERIALIZABLE일 때 성립합니다. hot standby와 논리 복제본에는 아직 이 보호가 없습니다.",
    "MySQL InnoDB에서 같은 동작을 기대할 때. InnoDB SERIALIZABLE은 SSI가 아니라, autocommit이 꺼져 있으면 일반 SELECT를 SELECT ... FOR SHARE로 바꾸는 잠금 방식입니다.",
  ],
  cases: [
    {
      title: "Jepsen: PostgreSQL 12.3의 SSI 버그",
      scenario:
        "SSI 구현 버그로 SERIALIZABLE에서 직렬화 이상이 통과했습니다. 2020년 Jepsen이 PostgreSQL 12.3 SERIALIZABLE에서 G2-item을 찾았고, 같은 분석은 SSI를 위험한 구조를 막는 방식으로 소개합니다. Jepsen은 수정이 다음 마이너 릴리스에 들어간다고 적었고, PostgreSQL 12.4 릴리스 노트에 SERIALIZABLE 충돌 검사 수정이 있습니다.",
      sourceLabel: "Jepsen: PostgreSQL 12.3",
      sourceUrl: "https://jepsen.io/analyses/postgresql-12.3",
    },
    {
      title: "Badger: Go 키-값 저장소의 SSI 트랜잭션",
      scenario:
        "관계형 DB가 아닌 임베디드 저장소도 SSI를 씁니다. Go로 작성된 키-값 저장소 Badger는 README에서 동시 ACID 트랜잭션을 serializable snapshot isolation(SSI) 보장으로 제공한다고 밝힙니다.",
      sourceLabel: "Badger README (GitHub)",
      sourceUrl: "https://github.com/hypermodeinc/badger",
    },
    {
      title: "PostgreSQL pg_dump --serializable-deferrable",
      scenario:
        "리포트용 덤프가 안전한 시점을 기다렸다 시작합니다. 이 옵션은 SERIALIZABLE 트랜잭션으로 덤프하되, 이상이 있을 수 없는 시점까지 기다려 덤프가 실패하거나 다른 트랜잭션을 되돌릴 위험을 없앱니다. 없으면 배치가 닫힌 것으로 보이는데 그 배치의 항목이 빠진 덤프가 나올 수 있다고 문서는 설명합니다.",
      sourceLabel: "PostgreSQL 17 Docs: pg_dump",
      sourceUrl: "https://www.postgresql.org/docs/17/app-pgdump.html",
    },
  ],
  alternatives: [
    {
      name: "스냅샷 격리",
      slug: "snapshot-isolation",
      reason:
        "SSI가 그 위에 의존 추적을 더하는 기반입니다. PostgreSQL REPEATABLE READ가 이 방식이고 쓰기 스큐와 읽기 전용 이상을 허용합니다.",
    },
    {
      name: "쓰기 스큐",
      slug: "write-skew",
      reason:
        "SSI가 막는 대표 이상입니다. 같은 확인을 잠금이나 제약으로 막는 방법도 그 항목에 있습니다.",
    },
    {
      name: "2단계 잠금",
      slug: "two-phase-locking",
      reason:
        "잠금으로 직렬화를 얻는 방식입니다. InnoDB SERIALIZABLE도 일반 SELECT를 잠금 읽기로 바꿔 잠금에 기댑니다. 충돌은 40001 대신 잠금 대기로 나타나고, 교착 상태가 생기면 InnoDB가 한 트랜잭션을 되돌립니다.",
    },
    {
      name: "비관적 잠금",
      slug: "pessimistic-locking",
      reason:
        "근거 행을 FOR UPDATE로 먼저 잠급니다. READ COMMITTED나 REPEATABLE READ에서 쓰는 방식이고, 다른 트랜잭션을 막으며 아직 없는 행은 잠글 수 없습니다.",
    },
    {
      name: "재시도",
      slug: "retry",
      reason:
        "40001로 실패한 트랜잭션은 처음부터 다시 실행해야 합니다. 재시도해도 한 번에 끝난다는 보장은 없습니다.",
    },
    {
      name: "읽기 스큐",
      slug: "read-skew",
      reason:
        "스냅샷 하나로 읽으면 막히는 이상입니다. SSI는 그 위에 읽기 전용 트랜잭션이 보는 결과까지 직렬 순서와 맞춥니다.",
    },
  ],
};
