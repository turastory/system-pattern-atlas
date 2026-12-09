import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/expand-contract.tsv
// 수치는 research/verify/expand-contract에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정과 스트리밍 복제본 하나, 호스트 Node 24 클라이언트,
// 앱 슬롯 4개에 초당 200건).
export const guide: PatternGuide = {
  origin:
    "Danilo Sato는 2014년 Martin Fowler의 사이트에 하위 호환되지 않는 변경을 확장, 이전, 축소 세 단계로 나누는 패턴을 병행 변경(parallel change)이라는 이름으로 정리하고, 확장 후 축소(expand and contract)라고도 부른다고 적었습니다. 대부분의 DB 리팩터링이 이 패턴을 따르고, 이전 단계가 옛 스키마와 새 스키마 사이의 전환 기간이라고 설명합니다.",
  whenToUse: [
    "배포 중에 옛 버전과 새 버전이 같은 DB를 쓸 때. Kubernetes 롤링 업데이트는 새 파드가 뜨기를 기다린 뒤 옛 파드를 지우므로 그동안 두 버전이 함께 돕니다. 기록한 로컬 실행에서 RENAME COLUMN 뒤에 롤링하자 v1 요청 500건이 모두 실패했고, 확장 후 축소로 나눈 실행은 2,242건 중 실패가 0건이었습니다.",
    "옛 버전으로 되돌릴 길을 남겨야 할 때. 읽기를 옮긴 버전도 옛 컬럼에 계속 쓰면, 그 전 버전으로 돌아가도 최신 값을 읽습니다. 기록한 로컬 실행에서 v3에서 v2로 1초 롤백했다가 돌아오는 동안 실패가 0건이었습니다.",
    "큰 데이터를 서비스를 멈추지 않고 새 구조로 옮길 때. Stripe는 수억 개의 Subscriptions 객체를 두 저장소에 함께 쓰고 백필한 뒤, 운영에서 두 경로의 읽기 결과가 같은 것을 확인하고 나서 읽기를 옮겼습니다.",
  ],
  whenNotToUse: [
    "모든 사용처를 한 번에 바꿀 수 있을 때. Sato는 사용처를 모두 직접 고칠 수 있으면 이전 단계가 짧아도 된다고 합니다. 옛 버전과 새 버전이 함께 돌지 않으면 단계마다 배포를 나눌 이유가 줄어듭니다.",
    "옛 버전이 아직 쓰는 동안 백필을 돌릴 때. 옛 버전이 백필 뒤에 고치거나 넣은 행은 새 컬럼에 반영되지 않습니다. 한 번 기록한 로컬 실행에서 v1 슬롯이 셋 남았을 때 백필하자, 그 실행에서는 롤아웃 뒤 22행이 비고 49행이 달랐습니다. Sadalage와 Fowler는 컬럼 이름 변경에 트리거가 쓸모 있다고 적습니다.",
    "큰 테이블을 UPDATE 한 번으로 백필할 때. 한 문이 고친 모든 행의 잠금을 커밋할 때까지 쥡니다. 기록한 로컬 실행(100만 행)에서 UPDATE 한 번은 1,489ms 걸렸고 v2의 갱신 166건이 100ms를 넘었습니다. 배치 10,000에서는 0건이었습니다.",
  ],
  cases: [
    {
      title: "Stripe: 수억 개 구독 객체의 저장 구조 옮기기",
      scenario:
        "기존 저장소와 새 저장소에 함께 쓰고 백필한 뒤, 읽기를 새 쪽으로 옮기고, 쓰기를 새 쪽에만 하고, 옛 모델에 기대는 코드와 데이터를 지웠습니다. 백필은 DB 스냅숏을 Hadoop에서 훑어 복사할 ID를 뽑았고, 복사 뒤 다시 돌려 빠진 것을 잡았습니다. 읽기는 GitHub의 Scientist로 두 경로의 결과를 비교해 같을 때 옮겼습니다.",
      sourceLabel: "Stripe Blog: Online migrations at scale (2017)",
      sourceUrl: "https://stripe.com/blog/online-migrations",
    },
    {
      title: "GitLab: rename_column_concurrently",
      scenario:
        "컬럼 이름을 보통 방식으로 바꾸면 다운타임이 생기므로, rename_column_concurrently로 두 컬럼의 데이터를 맞추고 옛 컬럼을 무시하게 합니다. post-deployment migration에서 cleanup_concurrent_column_rename으로 정리하고, 다음 릴리스에서 무시 규칙을 지웁니다. 큰 테이블은 batched background migration으로 여러 마일스톤에 나눕니다.",
      sourceLabel: "GitLab Docs: Avoiding downtime in migrations",
      sourceUrl: "https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/",
    },
    {
      title: "GitLab: 세 릴리스에 걸친 컬럼 삭제",
      scenario:
        "릴리스 M에서 ignore_column으로 컬럼을 무시하고, M+1의 post-deployment migration에서 지우고, M+2에서 무시 규칙을 지웁니다. 컬럼 삭제는 쉽게 되돌릴 수 없으므로 무시와 삭제를 같은 릴리스에 하지 않습니다.",
      sourceLabel: "GitLab Docs: Avoiding downtime in migrations",
      sourceUrl: "https://docs.gitlab.com/development/database/avoiding_downtime_in_migrations/",
    },
    {
      title: "strong_migrations: 컬럼 이름 변경의 여섯 단계",
      scenario:
        "Rails 마이그레이션에서 쓰이는 컬럼의 이름 변경을 막고, 새 컬럼 만들기, 두 컬럼에 쓰기, 백필, 읽기 옮기기, 옛 컬럼에 쓰기 멈추기, 옛 컬럼 지우기 순서를 안내합니다. 백필은 배치로 나누고 쉬어 가며 트랜잭션 밖에서 돌리라고 합니다.",
      sourceLabel: "strong_migrations (GitHub)",
      sourceUrl: "https://github.com/ankane/strong_migrations",
    },
  ],
  alternatives: [
    {
      name: "스키마 마이그레이션",
      slug: "schema-migration",
      reason:
        "확장, 이전, 축소의 각 스키마 변경을 별도 마이그레이션으로 나눠 배포합니다. 확장은 앱 배포 전에, 축소는 옛 버전이 내려간 뒤에 적용합니다.",
    },
    {
      name: "블루-그린 배포",
      slug: "blue-green",
      reason:
        "블루와 그린이 DB를 함께 쓰면 전환 전후와 롤백 때 두 버전이 모두 읽을 수 있는 스키마가 필요합니다. 확장 후 축소가 그 스키마를 만듭니다.",
    },
    {
      name: "온라인 DDL",
      slug: "online-ddl",
      reason:
        "단계마다 나눈 컬럼 추가와 삭제의 DDL을 테이블을 오래 잠그지 않고 적용합니다. 큰 테이블에서 확장과 축소의 DDL 자체가 길 때 함께 씁니다.",
    },
    {
      name: "스트랭글러 피그",
      slug: "strangler-fig",
      reason:
        "둘 다 옛것과 새것을 함께 돌리며 옮기지만, 확장 후 축소는 스키마나 인터페이스 단위이고 스트랭글러 피그는 시스템 단위입니다.",
    },
    {
      name: "견고성 원칙",
      slug: "postels-law",
      reason:
        "함께 봅니다. 확장 단계에서는 옛 버전과 새 버전이 함께 돌며 상대가 모르는 구조를 만납니다. RFC 9413은 프로토콜 확장에서 새 메시지나 파라미터의 처리를 수신자의 너그러움에 맡기지 말고 확장 규칙으로 명세에 정하라고 씁니다.",
    },
  ],
};
