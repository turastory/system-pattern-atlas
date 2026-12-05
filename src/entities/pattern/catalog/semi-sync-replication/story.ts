import type { SceneId } from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/semi-sync-replication.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/semi-sync-replication에서 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "비동기 복제",
        gloss:
          "source가 커밋을 클라이언트에 돌려준 뒤 복제본이 변경을 가져가는 방식입니다. MySQL과 PostgreSQL 복제의 기본입니다.",
      },
      {
        term: "AFTER_SYNC",
        gloss:
          "바이너리 로그를 디스크에 동기화한 뒤, 스토리지 엔진 커밋 전에 복제본 확인을 기다리는 MySQL 기본 대기 위치입니다.",
      },
      {
        term: "AFTER_COMMIT",
        gloss:
          "스토리지 엔진에 커밋한 뒤 복제본 확인을 기다리는 MySQL 대기 위치입니다. 기다리는 동안 다른 세션이 그 트랜잭션을 볼 수 있습니다.",
      },
      {
        term: "rpl_semi_sync_source_timeout",
        gloss:
          "커밋이 복제본 확인을 기다리는 최대 시간입니다. 넘으면 source가 비동기 복제로 내려갑니다. 기본값은 10000ms입니다.",
      },
      {
        term: "rpl_semi_sync_source_wait_for_replica_count",
        gloss: "커밋마다 받아야 하는 복제본 확인 수입니다. 기본값은 1입니다.",
      },
      {
        term: "synchronous_commit",
        gloss:
          "PostgreSQL 커밋이 성공을 돌려주기 전에 WAL 처리가 어디까지 끝나야 하는지 정하는 설정입니다.",
      },
      {
        term: "synchronous_standby_names",
        gloss:
          "PostgreSQL에서 커밋이 기다릴 동기 standby 목록입니다. 비어 있으면 동기 복제를 하지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "비동기 복제",
        title: "커밋을 돌려준 뒤 복제본에 보내기",
        scene: "asyncCut",
        body: [
          "**비동기 복제**에서 source는 커밋을 클라이언트에 돌려준 뒤 복제본이 변경을 가져갑니다. MySQL 문서는 source가 죽으면 커밋한 트랜잭션이 어느 복제본에도 전달되지 않았을 수 있다고 설명합니다. PostgreSQL 문서는 이때 잃는 양이 장애 조치 시점의 복제 지연에 비례한다고 적습니다.",
          "이 장면은 mysql:8.4.13 source와 복제본 둘로 기록한 실행입니다. 복제본 둘을 네트워크에서 떼어 낸 뒤 커밋 5개를 보냈고, 모두 바로 응답을 받았습니다. source를 강제 종료한 뒤 두 복제본에는 그 행이 하나도 없었습니다.",
        ],
        note: {
          kind: "limit",
          text: "클라이언트가 성공으로 받은 커밋이 승격할 [읽기 복제본](read-replica)에 없습니다. 그렇다면 복제본이 받았다고 답할 때까지 커밋 응답을 늦추면 어떨까요?",
        },
      },
      {
        keyword: "AFTER_SYNC",
        title: "복제본 수신 확인까지 커밋 응답 늦추기",
        scene: "afterSyncCut",
        body: [
          "반동기 복제에서 source는 복제본 하나 이상이 트랜잭션을 받았다고 확인할 때까지 커밋 응답을 늦춥니다. 복제본은 이벤트를 릴레이 로그에 쓰고 디스크에 flush한 뒤에 확인을 보냅니다. 기본 대기 위치 **AFTER_SYNC**는 바이너리 로그를 디스크에 동기화한 뒤, 스토리지 엔진 커밋 전에 기다립니다.",
          "같은 실험을 AFTER_SYNC로 기록하자 커밋은 응답 없이 기다렸고, source를 종료하자 클라이언트는 연결 끊김을 받았습니다. 복제본에는 그 행이 없었으니 응답한 커밋을 잃지는 않았습니다. 연결을 끊지 않고 클라이언트 4개가 계속 쓰는 중에 source를 종료한 실행에서도, 응답한 커밋 1,869개가 모두 두 복제본에 있었습니다. 같은 조건의 비동기 실행에서도 응답한 커밋 1,491개가 모두 있었습니다. 비동기 복제는 언제나 잃는 것이 아니라, source가 죽는 순간 복제본에 아직 전달되지 않은 커밋을 잃습니다.",
          "종료한 옛 source를 다시 띄우자 응답하지 못한 그 행이 남아 있었습니다. MySQL 문서는 이 source의 바이너리 로그에 어느 복제본도 확인하지 않은 트랜잭션이 있을 수 있어, 다시 쓰지 말고 버려야 한다고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "커밋마다 적어도 복제본까지 왕복하는 시간만큼 느려집니다. 확인은 받았다는 뜻일 뿐 적용했다는 뜻이 아니라, 커밋 직후 복제본을 읽은 50번이 모두 이전 값이었습니다. 이 차이는 [복제 지연](replication-lag)이 다룹니다. 그런데 기다리는 동안 source의 다른 세션은 이 행을 볼까요?",
        },
      },
      {
        keyword: "AFTER_COMMIT",
        title: "엔진 커밋 뒤에 확인 기다리기",
        scene: "afterCommit",
        body: [
          "**AFTER_COMMIT**은 스토리지 엔진에 커밋한 뒤 복제본 확인을 기다립니다. MySQL 문서는 이 사이에 다른 클라이언트가 커밋한 클라이언트보다 먼저 트랜잭션을 볼 수 있다고 설명합니다. AFTER_SYNC에서는 확인을 받고 엔진에 커밋한 뒤에야 모든 클라이언트가 함께 봅니다.",
          "이 장면은 복제본 둘을 일시 정지한 채 기록한 실행입니다. A의 INSERT가 확인을 기다리는 동안 0.5초 뒤 B가 source에서 그 행을 읽었고, 행이 보였습니다. 같은 실험을 AFTER_SYNC로 하자 B는 행을 보지 못했습니다. A는 두 경우 모두 복제본을 다시 움직인 뒤에 응답을 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "B가 본 행은 아직 어느 복제본도 받지 않은 행입니다. MySQL 문서는 이때 source가 죽고 장애 조치하면 이런 클라이언트가 source에서 본 데이터를 잃을 수 있다고 설명합니다. 그런데 복제본이 끝내 답하지 않으면 커밋은 언제까지 기다릴까요?",
        },
      },
      {
        keyword: "rpl_semi_sync_source_timeout",
        title: "시간 초과 뒤 비동기로 내려가기",
        scene: "timeout",
        body: [
          "커밋은 **rpl_semi_sync_source_timeout**까지만 기다립니다. 기본값은 10000ms입니다. 시간 안에 확인이 없으면 source는 비동기 복제로 내려가고, 반동기 복제본 하나가 따라잡으면 다시 반동기로 돌아옵니다. __Rpl_semi_sync_source_status__가 OFF로 바뀌고 확인 없이 돌아간 커밋은 __Rpl_semi_sync_source_no_tx__에 셉니다.",
          "이 장면은 timeout을 2000ms로 두고 복제본 둘을 일시 정지한 실행입니다. 첫 커밋은 2002.9ms 뒤에 돌아왔고 상태는 OFF가 됐습니다. 그다음 커밋 셋은 기다리지 않고 수 ms에 돌아왔고, no_tx는 커밋마다 1씩 늘었습니다. 복제본을 다시 움직이자 2ms 뒤 상태가 ON으로 돌아왔습니다.",
          "GitHub은 이 값을 500ms로 둡니다. 확인이 실패할 때 쓰기가 잠깐만 막히도록 고른 값입니다.",
        ],
        note: {
          kind: "limit",
          text: "비동기로 내려간 동안의 커밋은 다시 유실될 수 있습니다. timeout을 1000ms로 두고 복제본을 떼어 낸 실행에서, 응답한 커밋 5개가 source 종료 뒤 두 복제본 어디에도 없었습니다. 그렇다면 복제본이 여럿일 때 몇 개의 확인을 기다려야 할까요?",
        },
      },
      {
        keyword: "rpl_semi_sync_source_wait_for_replica_count",
        title: "확인받을 복제본 수 정하기",
        scene: "mysqlDelayed",
        body: [
          "**rpl_semi_sync_source_wait_for_replica_count**는 커밋마다 받아야 하는 확인 수입니다. 기본값은 1이고, MySQL 문서는 작은 값일 때 성능이 가장 좋다고 설명합니다. 2로 두면 복제본 둘이 timeout 안에 확인해야 반동기로 남습니다.",
          "이 장면은 tc netem으로 r1에서 나가는 패킷을 5ms, r2에서 나가는 패킷을 10ms 늦춰 확인이 그만큼 늦게 오게 한 실행입니다. 커밋 시간 중앙값은 비동기 1.2ms, 1개 대기 7.0ms, 2개 대기 12.4ms였습니다. 커밋은 기다리는 확인 중 가장 늦은 것만큼 늦어집니다. 지연을 넣지 않은 같은 측정에서는 세 경우 모두 1.0에서 1.1ms 사이로 차이가 잡음보다 작았습니다.",
        ],
        note: {
          kind: "cost",
          text: "기다리는 수만큼 복제본이 살아 있어야 합니다. count를 2로 두고 r2만 일시 정지하자 커밋이 2002.3ms 기다린 뒤 비동기로 내려갔고, count가 1일 때는 같은 상황에서 1.4ms였습니다. Amazon RDS Multi-AZ DB 클러스터는 reader 둘 중 하나의 확인을 기다립니다. PostgreSQL은 같은 기다림을 어떻게 고를까요?",
        },
      },
      {
        keyword: "synchronous_commit",
        title: "PostgreSQL에서 기다릴 단계 고르기",
        scene: "pgDelayed",
        body: [
          "PostgreSQL은 __synchronous_standby_names__에 standby를 적으면 **synchronous_commit**으로 기다릴 단계를 고릅니다. remote_write는 standby가 커밋 레코드를 받아 파일 시스템에 쓴 것을, on은 디스크에 flush한 것을, remote_apply는 재생해 standby 쿼리에 보이게 된 것을 기다립니다. MySQL 문서는 반동기 확인이 릴레이 로그에 쓰고 flush한 뒤에 온다고 설명해 on과 비슷해 보입니다. 다만 복제본이 릴레이 로그를 fdatasync로 디스크에 동기화하는 주기는 __sync_relay_log__가 정하고 기본값은 10000 이벤트라, 기본 설정의 확인은 on처럼 standby 디스크 동기화를 보장하지 않습니다.",
          "이 장면은 postgres:17.12에서 tc netem으로 standby s1에서 나가는 패킷을 5ms 늦춘 실행입니다. 커밋 시간 중앙값은 비동기 0.5ms, remote_write 7.2ms, on 7.3ms, remote_apply 8.3ms였습니다. PostgreSQL 문서는 최소 대기 시간이 primary와 standby 사이 왕복 시간이라고 설명합니다.",
        ],
        note: {
          kind: "cost",
          text: "remote_apply는 재생까지 기다려 다른 단계보다 커밋이 더 늦어집니다. 대신 [선형화 가능성](linearizability) 항목처럼 커밋 직후 그 standby를 읽어도 새 값을 봅니다. 그런데 동기 standby가 답하지 않으면 PostgreSQL도 MySQL처럼 비동기로 내려갈까요?",
        },
      },
      {
        keyword: "synchronous_standby_names",
        title: "동기 standby가 멈추면 함께 멈추는 커밋",
        scene: "pgHang",
        body: [
          "PostgreSQL에는 MySQL의 timeout 같은 자동 전환이 없습니다. **synchronous_standby_names**에 적은 동기 standby가 죽으면 커밋은 끝나지 않을 수 있다고 문서는 설명합니다. 이 장면에서 s1을 일시 정지하자 커밋은 wait_event SyncRep으로 기다렸고, 5초 뒤 s1을 다시 움직이자 돌아왔습니다.",
          "기다리는 커밋을 pg_cancel_backend로 취소하자 WARNING이 왔습니다. 트랜잭션이 이미 로컬에서 커밋됐지만 standby에 복제되지 않았을 수 있다는 내용이고, 다른 세션은 primary에서 그 행을 봤습니다. 취소는 기다림만 끝낼 뿐 커밋을 되돌리지 않습니다.",
          "문서는 동기 standby 후보를 여럿 적으라고 권합니다. ANY 1 (s1, s2)로 두고 s1을 일시 정지한 실행에서 커밋은 s2의 확인으로 2.8ms에 돌아왔습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Asynchronous replication",
        gloss:
          "The source returns the commit to the client and replicas fetch the change afterwards. It is the default for MySQL and PostgreSQL replication.",
      },
      {
        term: "AFTER_SYNC",
        gloss:
          "MySQL's default wait point: the source waits for a replica acknowledgment after syncing the binary log and before committing to the storage engine.",
      },
      {
        term: "AFTER_COMMIT",
        gloss:
          "The MySQL wait point that commits to the storage engine first, then waits for the acknowledgment. Other sessions can see the transaction meanwhile.",
      },
      {
        term: "rpl_semi_sync_source_timeout",
        gloss:
          "How long a commit waits for a replica acknowledgment before the source reverts to asynchronous replication. The default is 10000 ms.",
      },
      {
        term: "rpl_semi_sync_source_wait_for_replica_count",
        gloss: "The number of replica acknowledgments each commit needs. The default is 1.",
      },
      {
        term: "synchronous_commit",
        gloss:
          "The PostgreSQL setting for how much WAL processing must complete before a commit reports success.",
      },
      {
        term: "synchronous_standby_names",
        gloss:
          "The PostgreSQL list of synchronous standbys commits wait for. When empty, synchronous replication is off.",
      },
    ],
    chapters: [
      {
        keyword: "Asynchronous replication",
        title: "Return the commit, then ship it to replicas",
        scene: "asyncCut",
        body: [
          "With **asynchronous replication** the source returns the commit to the client and replicas fetch the change afterwards. The MySQL docs say that if the source crashes, transactions it has committed might not have been transmitted to any replica. The PostgreSQL docs say the amount lost is proportional to the replication delay at the time of failover.",
          "This scene was recorded on a mysql:8.4.13 source with two replicas. Both replicas were cut off the network, then 5 commits were sent and all returned at once. After the source was killed, neither replica had any of those rows.",
        ],
        note: {
          kind: "limit",
          text: "Commits the client received as successful are missing from the [read replica](read-replica) that would be promoted. So what if the commit returned only after a replica said it had received it?",
        },
      },
      {
        keyword: "AFTER_SYNC",
        title: "Hold the commit until a replica acknowledges receipt",
        scene: "afterSyncCut",
        body: [
          "With semisynchronous replication the source holds the commit until at least one replica acknowledges receiving the transaction. A replica acknowledges only after the events are written to its relay log and flushed to disk. The default wait point, **AFTER_SYNC**, waits after syncing the binary log and before committing to the storage engine.",
          "The same experiment recorded with AFTER_SYNC left the commit waiting with no answer; when the source was killed, the client got a lost connection. The replicas didn't have the row, so no acknowledged commit was lost. In a run where four clients kept writing over a connected network until the source was killed, all 1,869 acknowledged commits were on both replicas. The same run with asynchronous replication also had all 1,491 acknowledged commits on both. Asynchronous replication doesn't always lose commits; it loses the ones not yet transmitted to a replica when the source dies.",
          "When the killed source was started again, the row that never got an answer was there. The MySQL docs say such a source can hold transactions no replica acknowledged, so it should not be reused and must be discarded.",
        ],
        note: {
          kind: "cost",
          text: "Each commit slows down by at least the round trip to a replica. An acknowledgment means received, not applied: all 50 replica reads right after a commit returned the old value. That gap is [replication lag](replication-lag). While the commit waits, do other sessions on the source see the row?",
        },
      },
      {
        keyword: "AFTER_COMMIT",
        title: "Wait for the ack after the engine commit",
        scene: "afterCommit",
        body: [
          "**AFTER_COMMIT** commits to the storage engine, then waits for the replica acknowledgment. The MySQL docs say other clients can see the transaction in between, before the committing client does. With AFTER_SYNC all clients see it at the same time, after the acknowledgment and the engine commit.",
          "This scene was recorded with both replicas paused. While A's INSERT waited for an acknowledgment, B read that row on the source 0.5 s later and saw it. In the same experiment with AFTER_SYNC, B did not see the row. In both cases A got its answer only after the replicas were resumed.",
        ],
        note: {
          kind: "limit",
          text: "The row B saw had not reached any replica yet. The MySQL docs say that if the source then exits and fails over, such clients can lose data they saw on the source. And if a replica never answers, how long does the commit wait?",
        },
      },
      {
        keyword: "rpl_semi_sync_source_timeout",
        title: "Revert to asynchronous after a timeout",
        scene: "timeout",
        body: [
          "A commit waits only up to **rpl_semi_sync_source_timeout**, 10000 ms by default. With no acknowledgment in time the source reverts to asynchronous replication, and returns to semisynchronous once a semisynchronous replica catches up. __Rpl_semi_sync_source_status__ turns OFF, and commits that returned unacknowledged are counted in __Rpl_semi_sync_source_no_tx__.",
          "This scene was recorded with the timeout at 2000 ms and both replicas paused. The first commit returned after 2002.9 ms and the status turned OFF. The next three commits didn't wait and returned within milliseconds, and no_tx went up by one each time. When the replicas resumed, the status was ON again 2 ms later.",
          "GitHub sets this value to 500 ms, so writes stall only briefly when acknowledgments fail.",
        ],
        note: {
          kind: "limit",
          text: "Commits made while asynchronous can be lost again. In a run with the timeout at 1000 ms and the replicas cut off, 5 acknowledged commits were on neither replica after the source was killed. With several replicas, how many acknowledgments should a commit wait for?",
        },
      },
      {
        keyword: "rpl_semi_sync_source_wait_for_replica_count",
        title: "Choose how many replicas must acknowledge",
        scene: "mysqlDelayed",
        body: [
          "**rpl_semi_sync_source_wait_for_replica_count** is the number of acknowledgments each commit needs. The default is 1, and the MySQL docs say performance is best for small values. With 2, two replicas must acknowledge within the timeout for semisynchronous replication to continue.",
          "This scene was recorded with tc netem delaying packets leaving r1 by 5 ms and those leaving r2 by 10 ms, so their acknowledgments arrived that much later. Median commit times were 1.2 ms asynchronous, 7.0 ms waiting for one and 12.4 ms waiting for two. A commit is as late as the slowest acknowledgment it waits for. Without the added delay, all three were between 1.0 and 1.1 ms and the difference was below the noise.",
        ],
        note: {
          kind: "cost",
          text: "As many replicas as you wait for must be up. With the count at 2 and only r2 paused, a commit waited 2002.3 ms and the source went asynchronous; with the count at 1 the same situation took 1.4 ms. Amazon RDS Multi-AZ DB clusters wait for one of their two readers. How does PostgreSQL choose the same wait?",
        },
      },
      {
        keyword: "synchronous_commit",
        title: "Choose what to wait for in PostgreSQL",
        scene: "pgDelayed",
        body: [
          "Once standbys are listed in __synchronous_standby_names__, PostgreSQL's **synchronous_commit** picks what a commit waits for. remote_write waits until the standby has received the commit record and written it to its file system, on until it has flushed it to durable storage, and remote_apply until it has replayed it so it is visible to queries there. The MySQL docs say a semisync acknowledgment comes after the relay log write and flush, which looks like on. But how often a replica syncs its relay log to disk with fdatasync is set by __sync_relay_log__, 10000 events by default, so with default settings the acknowledgment doesn't guarantee a disk sync on the replica the way on does.",
          "This scene was recorded on postgres:17.12 with tc netem delaying packets leaving standby s1 by 5 ms. Median commit times were 0.5 ms asynchronous, 7.2 ms remote_write, 7.3 ms on and 8.3 ms remote_apply. The PostgreSQL docs say the minimum wait is the round trip between primary and standby.",
        ],
        note: {
          kind: "cost",
          text: "remote_apply waits for replay, so commits are later than at the other levels. In return a read on that standby right after the commit sees the new value, as the [linearizability](linearizability) entry shows. And if the synchronous standby stops answering, does PostgreSQL revert to asynchronous like MySQL?",
        },
      },
      {
        keyword: "synchronous_standby_names",
        title: "Commits stop when the synchronous standby stops",
        scene: "pgHang",
        body: [
          "PostgreSQL has no automatic switch like MySQL's timeout. The docs say commits may never complete if a synchronous standby listed in **synchronous_standby_names** crashes. In this scene s1 was paused, the commit waited with wait_event SyncRep, and it returned once s1 was resumed 5 s later.",
          "Cancelling the waiting commit with pg_cancel_backend produced a WARNING: the transaction had already committed locally but might not have been replicated to the standby. Another session saw the row on the primary. Cancelling ends the wait; it does not undo the commit.",
          "The docs recommend naming several potential synchronous standbys. With ANY 1 (s1, s2) and s1 paused, a commit returned in 2.8 ms on s2's reply.",
        ],
      },
    ],
  },
};
