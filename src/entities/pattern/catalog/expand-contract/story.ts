import type { SceneId } from "@/entities/pattern/catalog/expand-contract/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/expand-contract.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/expand-contract에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정과 스트리밍 복제본 하나, 호스트 Node 24 클라이언트).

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
        term: "롤링 업데이트",
        gloss:
          "인스턴스를 하나씩 새 버전으로 바꾸는 배포입니다. 바꾸는 동안 옛 버전과 새 버전이 함께 돕니다.",
        slug: "rolling-update",
      },
      {
        term: "확장",
        gloss:
          "옛 구조를 그대로 두고 그 옆에 새 구조를 더하는 첫 단계입니다. 새 버전은 두 구조에 함께 씁니다.",
      },
      {
        term: "백필",
        gloss: "새 구조가 비어 있는 기존 행에 옛 구조의 값을 복사해 채우는 작업입니다.",
      },
      {
        term: "배치 백필",
        gloss:
          "백필을 id 범위 같은 작은 단위로 나눠 단위마다 커밋하는 방식입니다. 한 번에 쥐는 잠금이 짧아집니다.",
      },
      {
        term: "이전",
        gloss: "읽기와 쓰기를 옛 구조에서 새 구조로 옮기는 두 번째 단계입니다.",
      },
      {
        term: "축소",
        gloss: "아무도 쓰지 않게 된 옛 구조를 지우는 마지막 단계입니다.",
      },
    ],
    chapters: [
      {
        keyword: "롤링 업데이트",
        title: "컬럼 이름을 한 번에 바꾸기",
        scene: "one-step",
        body: [
          "users.name을 full_name으로 바꾸려 합니다. 가장 단순한 방법은 RENAME COLUMN 한 문을 실행하고 새 코드를 배포하는 것입니다. PostgreSQL에서 RENAME은 저장된 데이터를 건드리지 않아 2ms 만에 끝났습니다. 문제는 배포가 한 순간에 끝나지 않는다는 점입니다. Kubernetes의 **롤링 업데이트**는 새 파드가 뜨기를 기다린 뒤 옛 파드를 지우므로, 그동안 옛 버전과 새 버전이 함께 돕니다.",
          '이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12에 사용자 10만 행을 두고, 앱 슬롯 4개가 초당 200건을 나눠 받습니다. 2초에 RENAME COLUMN을 실행하고 3초부터 1초마다 슬롯 하나씩 full_name만 아는 v4로 바꿨습니다. 2초에서 6초 사이 v1 요청 500건이 모두 column "name" does not exist로 실패했고, 전체 1,600건 중 500건이 실패했습니다. strong_migrations와 GitLab 문서도 쓰이는 컬럼의 이름을 그냥 바꾸면 오류나 다운타임이 생긴다고 적습니다.',
        ],
        note: {
          kind: "limit",
          text: "롤링하는 동안에는 옛 이름을 쓰는 버전과 새 이름을 쓰는 버전이 함께 돕니다. 두 이름이 함께 있는 스키마가 필요합니다. 옛 컬럼을 그대로 두고 새 컬럼을 먼저 더하면 어떨까요?",
        },
      },
      {
        keyword: "확장",
        title: "새 컬럼을 더하고 두 컬럼에 함께 쓰기",
        scene: "expand",
        body: [
          "Danilo Sato는 하위 호환되지 않는 변경을 세 단계로 나누는 패턴을 병행 변경이라 부르고, 확장 후 축소라고도 한다고 적었습니다. 첫 단계인 **확장**은 옛 구조 옆에 새 구조를 더합니다. full_name 컬럼을 더하고 name의 NOT NULL을 풀었습니다. 기본값 없는 ADD COLUMN은 테이블을 다시 쓰지 않아 두 문 모두 2ms였습니다.",
          "이어서 슬롯을 0.5초마다 하나씩 v2로 바꿨습니다. v2는 name을 읽고, 쓸 때는 name과 full_name에 함께 씁니다. v1과 v2가 함께 도는 동안에도 두 버전이 쓰는 컬럼이 모두 있어, 확장부터 백필 전까지 요청 501건 중 실패는 0건이었습니다. name의 NOT NULL을 미리 푼 것은 나중에 name을 쓰지 않는 v4도 행을 넣을 수 있게 하려는 것입니다.",
        ],
        note: {
          kind: "limit",
          text: "v2가 쓰기 전부터 있던 행은 full_name이 비어 있습니다. 이 행들은 언제, 어떻게 채워야 할까요?",
        },
      },
      {
        keyword: "백필",
        title: "옛 버전이 모두 내려간 뒤 옛 행 채우기",
        scene: "backfill",
        body: [
          "**백필**은 새 컬럼이 비어 있는 기존 행에 옛 컬럼 값을 복사하는 작업입니다. 10,000개 id씩 11배치로 99,958행을 166ms에 채웠습니다. v1이 모두 내려간 뒤에 돌리자 백필 직후 빈 full_name도, name과 다른 full_name도 0행이었습니다.",
          "같은 백필을 v1 슬롯이 셋 남았을 때 돌리면 결과가 다릅니다. 백필이 지나간 뒤에도 v1은 name만 고치고 full_name 없이 행을 넣습니다. 한 번 기록한 이 실행에서는 백필 직후 5행이 비고 4행이 달랐고, 롤아웃이 끝난 뒤에는 22행이 비고 49행이 달랐습니다. Sadalage와 Fowler는 컬럼 이름 변경에 트리거가 쓸모 있다고 적고, GitLab의 rename_column_concurrently도 두 컬럼의 데이터를 맞춥니다. Stripe는 복사가 끝난 뒤 목록 작업을 다시 돌려 빠진 것을 잡았습니다.",
        ],
        note: {
          kind: "cost",
          text: "백필은 테이블의 거의 모든 행을 고칩니다. 행이 100만 개라면 한 번에 고쳐도 될까요?",
        },
      },
      {
        keyword: "배치 백필",
        title: "백필을 작은 배치로 나눠 잠금을 짧게 쥐기",
        scene: "batch",
        body: [
          "PostgreSQL에서 잡은 잠금은 보통 트랜잭션이 끝날 때까지 유지되고, UPDATE 한 문은 고친 행을 커밋할 때까지 잠급니다. 사용자 100만 행에서 v2가 초당 200건씩 임의의 사용자를 고치는 동안 UPDATE 한 번으로 백필하자 1,489ms가 걸렸고, v2의 갱신 166건이 100ms를 넘었으며 가장 느린 갱신은 1,396ms였습니다. id 범위를 나눠 배치마다 커밋하는 **배치 백필**에서는 배치 10,000이 1,598ms, 가장 긴 배치가 28.6ms였고 100ms를 넘은 갱신은 0건이었습니다.",
          "배치를 작게 하면 잠금은 짧아지지만 전체 시간은 늘었습니다. 배치 1,000은 1,000번에 2,546ms였습니다. 스트리밍 복제본의 최대 지연은 UPDATE 한 번이 45.1MB와 146ms, 배치 10,000이 5.0MB와 21ms였습니다. 이 복제본은 같은 머신의 Docker에서 돌아 네트워크를 건너지 않았으므로, 이 지연 값은 이 실행의 것이고 다른 환경의 복제 지연으로 옮길 수 없습니다. 복제본이 늦어지는 일은 [복제 지연](replication-lag)에서 다룹니다. strong_migrations는 배치, 쉬어 가기, 트랜잭션 밖 실행을 안전한 백필의 세 가지로 꼽고, GitLab은 큰 테이블에 batched background migration을 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "데이터는 다 옮겼지만 앱은 아직 name을 읽습니다. 읽기는 언제, 어떻게 옮길까요?",
        },
      },
      {
        keyword: "이전",
        title: "읽기를 옮기고 되돌릴 길 남기기",
        scene: "migrate",
        body: [
          "두 번째 단계인 **이전**은 사용처를 새 구조로 옮깁니다. Sato는 이 단계를 점진적으로 할 수 있다고 하고, Stripe는 Scientist로 두 경로의 결과를 운영에서 비교해 같을 때 읽기를 옮겼습니다. 슬롯을 0.5초마다 v3로 바꿨습니다. v3는 full_name을 읽고, 쓸 때는 여전히 두 컬럼에 씁니다.",
          "v3가 name에도 계속 쓰므로 v2로 되돌려도 v2는 최신 값을 읽습니다. 모든 슬롯을 v2로 1초 되돌렸다가 다시 v3로 보냈고, 이전과 롤백 구간의 요청 800건 중 실패는 0건이었습니다. Kubernetes도 배포에 버전을 붙여 rollout undo로 이전 상태로 되돌립니다.",
        ],
        note: {
          kind: "limit",
          text: "옛 컬럼은 아직 남아 있고, 모든 쓰기를 두 번 합니다. 이 복잡함은 언제 걷어 낼 수 있을까요?",
        },
      },
      {
        keyword: "축소",
        title: "아무도 쓰지 않는 옛 컬럼 지우기",
        scene: "contract",
        body: [
          "마지막 단계인 **축소**는 옛 구조를 지웁니다. 먼저 슬롯을 v4로 바꿔 name에 쓰는 것을 멈추고, v3가 모두 내려간 뒤 DROP COLUMN name을 실행했습니다. PostgreSQL의 DROP COLUMN은 컬럼을 보이지 않게만 해 1ms였고, 축소 구간의 요청 704건 중 실패는 0건이었습니다. 끝난 뒤 full_name이 빈 사용자는 0명이었습니다.",
          "v4가 나간 뒤에는 되돌릴 수 있는 버전도 줄어듭니다. DROP 직전 v4가 고친 113행은 name에 옛 값이 남아 있어, 이때 v2로 되돌리면 옛 이름을 읽었을 것입니다. GitLab은 컬럼 삭제를 쉽게 되돌릴 수 없는 작업으로 보고 세 릴리스에 나누며, 무시와 삭제를 같은 릴리스에 하지 말라고 합니다. strong_migrations도 Active Record가 컬럼 목록을 캐시하므로 컬럼을 무시하는 코드를 먼저 배포하라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "RENAME 한 문이 마이그레이션 세 번과 앱 배포 세 번으로 늘었습니다. 그 대신 이 실행에서는 어느 단계에서도 요청이 실패하지 않았습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Rolling update",
        gloss:
          "A deploy that replaces instances with the new version one at a time, so old and new versions run together meanwhile.",
        slug: "rolling-update",
      },
      {
        term: "Expand",
        gloss:
          "The first phase: add the new structure next to the old one, left in place. The new version writes to both.",
      },
      {
        term: "Backfill",
        gloss:
          "Copying values from the old structure into existing rows where the new one is empty.",
      },
      {
        term: "Batched backfill",
        gloss:
          "A backfill split into small units such as id ranges, committing each, so each lock is held briefly.",
      },
      {
        term: "Migrate",
        gloss: "The second phase: move reads and writes from the old structure to the new one.",
      },
      {
        term: "Contract",
        gloss: "The last phase: remove the old structure once nothing uses it.",
      },
    ],
    chapters: [
      {
        keyword: "Rolling update",
        title: "Rename the column in one step",
        scene: "one-step",
        body: [
          "users.name is to become full_name. The simplest way is one RENAME COLUMN statement and a deploy of the new code. In PostgreSQL RENAME has no effect on the stored data, and it finished in 2 ms. The trouble is that a deploy does not finish in an instant. A Kubernetes **rolling update** waits for new Pods to start before removing old ones, so old and new versions run together meanwhile.",
          'This scene is a local run recorded on one machine. PostgreSQL 17.12 in Docker held 100,000 users, and four app slots shared 200 requests a second. RENAME COLUMN ran at 2 s, and from 3 s one slot a second moved to v4, which knows only full_name. Between 2 s and 6 s all 500 v1 requests failed with column "name" does not exist, 500 of 1,600 requests in all. strong_migrations and the GitLab docs also say that renaming a column in use causes errors or downtime.',
        ],
        note: {
          kind: "limit",
          text: "During the rollout, a version using the old name runs next to one using the new name. The schema needs both names at once. What if the old column stayed and the new one were added first?",
        },
      },
      {
        keyword: "Expand",
        title: "Add the new column and write to both",
        scene: "expand",
        body: [
          "Danilo Sato calls the pattern that splits a backward-incompatible change into three phases parallel change, also known as expand and contract. The first phase, **expand**, adds the new structure next to the old. full_name was added and name's NOT NULL dropped. ADD COLUMN without a default does not rewrite the table, and both statements took 2 ms.",
          "Then one slot every 0.5 s moved to v2, which reads name and writes both name and full_name. While v1 and v2 ran together, every column either used was there, and from the expand to the backfill 0 of 501 requests failed. name's NOT NULL was dropped early so that v4, which no longer writes name, can still insert rows later.",
        ],
        note: {
          kind: "limit",
          text: "Rows that existed before v2 wrote them have an empty full_name. When and how should they be filled?",
        },
      },
      {
        keyword: "Backfill",
        title: "Fill the old rows after the last old version is gone",
        scene: "backfill",
        body: [
          "A **backfill** copies the old column's values into existing rows whose new column is empty. Eleven batches of 10,000 ids filled 99,958 rows in 166 ms. Run after the last v1 was gone, it left 0 rows with an empty full_name and 0 with a full_name different from name.",
          "Run while three v1 slots were left, the same backfill ended differently. After it passed, v1 still changed only name and inserted rows without full_name. In this single recorded run, 5 rows were empty and 4 differed right after; once the rollout finished, 22 were empty and 49 differed. Sadalage and Fowler note that triggers are handy for renaming a column, and GitLab's rename_column_concurrently keeps the two columns in sync. Stripe ran its listing job again after copying to catch what was missed.",
        ],
        note: {
          kind: "cost",
          text: "A backfill changes nearly every row of the table. With a million rows, can it change them all at once?",
        },
      },
      {
        keyword: "Batched backfill",
        title: "Split the backfill into small batches to keep locks short",
        scene: "batch",
        body: [
          "PostgreSQL normally holds a lock until the transaction ends, so one UPDATE keeps the rows it changed locked until it commits. With 1,000,000 users and v2 updating random users 200 times a second, a backfill as one UPDATE took 1,489 ms; 166 of v2's updates took over 100 ms and the slowest 1,396 ms. A **batched backfill** commits per id range: batches of 10,000 took 1,598 ms in all, the longest batch 28.6 ms, with 0 updates over 100 ms.",
          "Smaller batches shortened the locks but lengthened the whole: batches of 1,000 took 2,546 ms over 1,000 runs. The streaming replica's lag peaked at 45.1 MB and 146 ms for one UPDATE and at 5.0 MB and 21 ms for batches of 10,000. This replica ran in Docker on the same machine, with no network in between, so these lag values belong to this run and do not carry over to replication lag elsewhere. Replicas falling behind are covered under [replication lag](replication-lag). strong_migrations names batching, throttling and running outside a transaction as the three keys to a safe backfill, and GitLab uses batched background migrations for large tables.",
        ],
        note: {
          kind: "limit",
          text: "The data has moved, but the app still reads name. When and how should reads move?",
        },
      },
      {
        keyword: "Migrate",
        title: "Move the reads and keep a way back",
        scene: "migrate",
        body: [
          "The second phase, **migrate**, moves the users of the structure over. Sato says it can be done incrementally, and Stripe moved reads only after Scientist showed both paths returning the same results in production. One slot every 0.5 s moved to v3, which reads full_name and still writes both columns.",
          "Because v3 keeps writing name, rolling back to v2 still reads current values. All slots went back to v2 for one second and then forward to v3, and 0 of the 800 requests in the migrate and rollback phases failed. Kubernetes likewise versions its deployments and reverts to the previous state with rollout undo.",
        ],
        note: {
          kind: "limit",
          text: "The old column is still there, and every write happens twice. When can this extra complexity go?",
        },
      },
      {
        keyword: "Contract",
        title: "Drop the old column nobody uses",
        scene: "contract",
        body: [
          "The last phase, **contract**, removes the old structure. First the slots moved to v4, which stops writing name, and once the last v3 was gone DROP COLUMN name ran. PostgreSQL's DROP COLUMN only makes the column invisible and took 1 ms, and 0 of 704 requests in the contract phase failed. Afterwards 0 users had an empty full_name.",
          "Once v4 is out, fewer versions are safe to roll back to. Just before the drop, 113 rows that v4 had changed still held the old value in name, so a rollback to v2 at that point would have read old names. GitLab treats dropping a column as hard to roll back and spreads it over three releases, never ignoring and dropping in the same one. strong_migrations likewise has code that ignores the column deployed first, because Active Record caches columns.",
        ],
        note: {
          kind: "cost",
          text: "One RENAME became three migrations and three app deploys. In exchange, no request failed in any phase of this run.",
        },
      },
    ],
  },
};
