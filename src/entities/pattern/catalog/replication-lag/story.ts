import type { SceneId } from "@/entities/pattern/catalog/replication-lag/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/replication-lag.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 모두 research/verify/replication-lag에서 PostgreSQL 17.12, MySQL 8.4.13으로 기록한 실행입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded case the chapter's animation replays. */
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
        term: "복제 지연",
        gloss: "프라이머리에 커밋된 변경이 복제본에서 보이기까지 걸리는 시간입니다.",
      },
      {
        term: "WAL",
        gloss:
          "PostgreSQL이 데이터 파일보다 먼저 쓰는 변경 로그입니다. 스트리밍 복제는 이 로그를 대기 서버로 보냅니다.",
        slug: "write-ahead-log",
      },
      {
        term: "replay_lag",
        gloss:
          "프라이머리가 최근 WAL을 flush한 뒤 대기 서버가 그것을 재생했다는 응답을 받기까지의 시간입니다.",
      },
      {
        term: "Seconds_Behind_Source",
        gloss:
          "MySQL 복제본의 현재 시각과 적용 중인 이벤트의 소스 타임스탬프 차이(초)입니다. 적용할 것이 없으면 0입니다.",
      },
      {
        term: "복구 충돌",
        gloss:
          "PostgreSQL 대기 서버가 재생하려는 WAL이 그 서버에서 도는 쿼리와 부딪히는 일입니다. 재생이 기다리거나 쿼리가 취소됩니다.",
      },
      {
        term: "hot_standby_feedback",
        gloss:
          "대기 서버가 실행 중인 쿼리 정보를 프라이머리에 보내, VACUUM이 그 쿼리가 볼 행을 지우지 않게 하는 설정입니다.",
      },
      {
        term: "병렬 적용",
        gloss:
          "MySQL 복제본이 여러 워커 스레드로 트랜잭션을 나눠 적용하는 방식입니다. replica_parallel_workers로 워커 수를 정합니다.",
      },
    ],
    chapters: [
      {
        keyword: "복제 지연",
        title: "복제본이 WAL을 받아 재생하기",
        scene: "steady",
        body: [
          "**복제 지연**은 프라이머리에 커밋된 변경이 복제본에서 보이기까지 걸리는 시간입니다. PostgreSQL 프라이머리는 **WAL** 레코드를 만들어지는 대로 대기 서버로 보내고, 대기 서버는 받아 쓰고(write), 디스크에 내리고(flush), 재생(replay)합니다. pg_stat_replication의 write_lag, flush_lag, replay_lag가 각 단계까지 걸린 시간입니다. 비동기 대기 서버에서는 replay_lag가 최근 트랜잭션이 쿼리에 보이기까지의 지연에 가깝습니다.",
          "이 장면은 PostgreSQL 17.12 프라이머리에서 8초 동안 314번 커밋하며 대기 서버 r1의 세 값을 250ms마다 기록한 것입니다. 중앙값은 write_lag 0.2ms, flush_lag 0.9ms, replay_lag 1.0ms였고, replay_lag 최댓값은 6.2ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 값들은 WAL이 흐를 때만 잽니다. 그렇다면 쓰기가 멈추면 지연 값은 무엇을 보여 줄까요?",
        },
      },
      {
        keyword: "replay_lag",
        title: "쓰기가 멈추면 NULL이 되는 지연 값",
        scene: "idle",
        body: [
          "PostgreSQL 문서는 대기 서버가 다 따라왔고 새 WAL이 없으면 **replay_lag**가 마지막 측정값을 잠시 보여 주다 NULL이 된다고 설명합니다. 이 장면에서는 커밋이 멈추고 약 1초 뒤 replay_lag가 NULL이 됐습니다. 프라이머리는 다 재생했다는 같은 응답을 연달아 두 번 받으면 이 값을 지우고, 두 번째 응답은 보통 wal_receiver_status_interval(기본 10초, 이 실행은 1초)이 지나 옵니다. 그래서 NULL이 되는 시점은 설정과 실행에 따라 달라집니다. 재생하지 않은 WAL의 바이트 수는 내내 0이었습니다.",
          "같은 동안 대기 서버의 now() - pg_last_xact_replay_timestamp()는 계속 커져 12.0초가 됐습니다. 마지막으로 재생한 커밋이 오래됐을 뿐 뒤처진 것은 아닙니다. Amazon RDS for PostgreSQL의 ReplicaLag 지표가 이 식입니다.",
          "지금 뒤처졌는지는 프라이머리의 현재 WAL 위치와 대기 서버 재생 위치의 바이트 차이로 봅니다. 이 항목의 예제는 차이가 0이면 replay_lag와 관계없이 0으로 셉니다. GitHub은 프라이머리에 100ms마다 타임스탬프를 쓰는 pt-heartbeat로, 쓰기가 없어도 시간 지연을 잽니다.",
        ],
        note: {
          kind: "limit",
          text: "재는 방법을 정했으니 무엇이 지연을 키우는지 볼 차례입니다. 먼저 한 번에 많은 행을 바꾸는 트랜잭션은 어떨까요?",
        },
      },
      {
        keyword: "Seconds_Behind_Source",
        title: "커밋 뒤에야 적용을 시작하는 큰 트랜잭션",
        scene: "mysql-big-tx",
        body: [
          "MySQL은 트랜잭션의 변경을 모아 두었다가 커밋할 때 통째로 바이너리 로그에 씁니다. 복제본은 그 뒤에야 트랜잭션을 받아 적용합니다. **Seconds_Behind_Source**는 복제본의 현재 시각과 적용 중인 이벤트의 소스 타임스탬프 차이를 초로 보여 주고, 적용할 것이 없으면 0입니다.",
          "이 장면은 MySQL 8.4.13에서 300만 행 UPDATE를 기록한 것입니다. 소스가 3.6초 동안 실행하는 사이 Seconds_Behind_Source는 0이었습니다. 커밋 직후 4로 뛰었고 10까지 올랐다가, 복제본이 커밋 5.9초 뒤 적용을 마치자 0으로 돌아왔습니다.",
          "PostgreSQL은 WAL을 만들어지는 대로 보냅니다. 같은 기록에서 100만 행을 넣는 트랜잭션이 도는 동안 재생하지 않은 WAL이 최대 28.6MB, replay_lag가 최대 102ms였고, 커밋 뒤 0.2초 안에 다 따라왔습니다.",
        ],
        note: {
          kind: "limit",
          text: "GitHub은 이런 대량 변경을 작은 조각으로 나누고 지연을 보며 조각 사이에 쉽니다. 그렇다면 쓰기가 작아도 지연이 쌓이는 경우는 없을까요? 복제본에서 도는 쿼리가 재생을 막을 때입니다.",
        },
      },
      {
        keyword: "복구 충돌",
        title: "복제본 쿼리를 기다리느라 멈춘 재생",
        scene: "conflict",
        body: [
          "프라이머리의 VACUUM이 죽은 행을 지우면 그 정리도 WAL로 대기 서버에 갑니다. 대기 서버 쿼리가 아직 그 행을 볼 수 있으면 둘이 부딪히고(**복구 충돌**), 재생은 max_standby_streaming_delay(기본 30초)까지 기다린 뒤 쿼리를 취소합니다. 이 한도는 쿼리 시간이 아니라 받은 WAL을 적용하는 데 허용하는 시간입니다.",
          '이 장면의 r1은 한도를 5초로 뒀습니다. r1에서 15초 쿼리가 도는 동안 프라이머리가 5만 행을 지우고 VACUUM했습니다. replay_lag가 직선으로 5.1초까지 올랐고, 쿼리가 "canceling statement due to conflict with recovery"로 취소된 뒤 몇 ms로 돌아왔습니다.',
        ],
        note: {
          kind: "cost",
          text: "한도를 길게 두면 지연이 커지고, 짧게 두면 취소되는 쿼리가 늘어납니다. 그렇다면 대기 서버 쿼리가 볼 행을 프라이머리가 지우지 않게 하면 어떨까요?",
        },
      },
      {
        keyword: "hot_standby_feedback",
        title: "복제본 쿼리를 프라이머리에 알리기",
        scene: "feedback",
        body: [
          "**hot_standby_feedback**을 켜면 대기 서버가 실행 중인 쿼리 정보를 프라이머리에 보내고, 프라이머리의 VACUUM은 그 쿼리가 볼 수 있는 죽은 행을 남깁니다. 피드백은 wal_receiver_status_interval(기본 10초)보다 자주 가지 않습니다. 이 실행은 1초로 뒀습니다.",
          '이 장면의 r2는 이 설정을 켰습니다. r2에서 8초 쿼리가 도는 동안 VACUUM은 "0 removed, 50000 are dead but not yet removable"을 보고했고, replay_lag는 최대 9.3ms였습니다. 쿼리가 끝난 뒤 다시 돌린 VACUUM이 5만 행을 지웠습니다.',
        ],
        note: {
          kind: "cost",
          text: "문서는 이 설정이 프라이머리의 죽은 행 정리를 늦춰 테이블이 부풀 수 있다고 설명합니다. MySQL에는 또 다른 원인이 있습니다. 소스는 여러 연결이 동시에 커밋하는데 복제본이 한 스레드로 적용하면 어떻게 될까요?",
        },
      },
      {
        keyword: "병렬 적용",
        title: "적용 스레드 늘리기",
        scene: "workers",
        body: [
          "MySQL 8.4 복제본은 replica_parallel_workers(기본 4)개의 워커로 트랜잭션을 나눠 적용합니다(**병렬 적용**). 1이면 워커 하나가 차례로 적용합니다. replica_preserve_commit_order가 기본으로 켜져 있어 복제본의 커밋은 릴레이 로그 순서대로 보입니다.",
          "이 장면은 32개 연결이 각자 자기 행을 갱신하는 트랜잭션 48000개를 워커 수를 바꿔 세 번 적용한 기록입니다. 부하 시작부터 적용 끝까지 워커 1개는 26.1초, 4개는 15.8초, 16개는 9.4초가 걸렸고, Seconds_Behind_Source 최댓값은 21, 9, 2였습니다.",
          "소스의 커밋 속도도 실행마다 초당 8457, 6394, 5911건으로 달라, 세 수치의 차이가 모두 워커 수 때문은 아닙니다. 다만 워커 1개는 평균 초당 약 1840건만 적용해, 세 실행 중 가장 느린 소스보다도 느렸습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Replication lag",
        gloss:
          "The time between a commit on the primary and the change becoming visible on a replica.",
      },
      {
        term: "WAL",
        gloss:
          "The change log PostgreSQL writes before the data files. Streaming replication sends it to standbys.",
        slug: "write-ahead-log",
      },
      {
        term: "replay_lag",
        gloss:
          "Time between the primary flushing recent WAL and hearing that the standby has replayed it.",
      },
      {
        term: "Seconds_Behind_Source",
        gloss:
          "On a MySQL replica, the seconds between its clock and the source timestamp of the event being applied. It is 0 when nothing is being applied.",
      },
      {
        term: "Recovery conflict",
        gloss:
          "WAL a PostgreSQL standby is about to replay clashes with a query running there. Replay waits or the query is canceled.",
      },
      {
        term: "hot_standby_feedback",
        gloss:
          "A setting that makes a standby tell the primary about its running queries, so VACUUM keeps the rows they can see.",
      },
      {
        term: "Parallel apply",
        gloss:
          "A MySQL replica applies transactions on several worker threads; replica_parallel_workers sets how many.",
      },
    ],
    chapters: [
      {
        keyword: "Replication lag",
        title: "A standby receives and replays WAL",
        scene: "steady",
        body: [
          "**Replication lag** is the time between a commit on the primary and the change becoming visible on a replica. A PostgreSQL primary streams **WAL** records to standbys as they're generated, and a standby writes, flushes and replays them. write_lag, flush_lag and replay_lag in pg_stat_replication are the times to each step. For an asynchronous standby, replay_lag approximates the delay before recent transactions became visible to queries.",
          "This scene records standby r1's three values every 250 ms while a PostgreSQL 17.12 primary committed 314 times in 8 seconds. The medians were 0.2 ms write_lag, 0.9 ms flush_lag and 1.0 ms replay_lag; replay_lag peaked at 6.2 ms.",
        ],
        note: {
          kind: "limit",
          text: "These values are measured only while WAL flows. So what do they show once writes stop?",
        },
      },
      {
        keyword: "replay_lag",
        title: "The lag value turns NULL when writes stop",
        scene: "idle",
        body: [
          "The PostgreSQL docs say that once a standby has caught up and there is no more WAL activity, **replay_lag** shows the last measured value for a short time and then NULL. In this scene it turned NULL about 1 second after commits stopped. The primary clears the value after two consecutive replies report the same fully replayed position, and the second reply usually comes when wal_receiver_status_interval expires (10 s by default, 1 s in this run). So when it turns NULL depends on the setting and varies between runs. The WAL left to replay stayed at 0 bytes throughout.",
          "Meanwhile now() - pg_last_xact_replay_timestamp() on the standby kept growing, to 12.0 s. The last replayed commit was old; the standby was not behind. Amazon RDS for PostgreSQL reports this expression as its ReplicaLag metric.",
          "Whether a standby is behind now shows in the byte distance between the primary's current WAL position and the standby's replay position. This entry's example counts a standby with 0 bytes left as 0 behind, whatever replay_lag says. GitHub measures lag in time with pt-heartbeat, which writes a timestamp on the primary every 100 ms, so there is always something to measure.",
        ],
        note: {
          kind: "limit",
          text: "With a way to measure it, the next question is what makes lag grow. First, what about one transaction that changes many rows?",
        },
      },
      {
        keyword: "Seconds_Behind_Source",
        title: "A big transaction starts on the replica only after its commit",
        scene: "mysql-big-tx",
        body: [
          "MySQL caches a transaction's changes and writes the whole transaction to the binary log at COMMIT. Only then does the replica receive and apply it. **Seconds_Behind_Source** shows the seconds between the replica's clock and the source timestamp of the event being applied, and is 0 when nothing is being applied.",
          "This scene records a 3-million-row UPDATE on MySQL 8.4.13. While the source ran it for 3.6 s, Seconds_Behind_Source was 0. Right after the commit it jumped to 4, climbed to 10, and went back to 0 when the replica finished applying, 5.9 s after the commit.",
          "PostgreSQL streams WAL as it is generated. In the same recording, a transaction inserting 1 million rows left at most 28.6 MB of WAL unreplayed and replay_lag at most 102 ms while it ran, and the standby had caught up within 0.2 s of the commit.",
        ],
        note: {
          kind: "limit",
          text: "GitHub breaks such large changes into small segments and pauses between them while lag is high. So can lag build up even when writes are small? It can, when a query on the replica holds up replay.",
        },
      },
      {
        keyword: "Recovery conflict",
        title: "Replay stalls behind a query on the standby",
        scene: "conflict",
        body: [
          "When VACUUM on the primary removes dead rows, that cleanup reaches the standby as WAL too. If a standby query can still see those rows, the two clash (a **recovery conflict**), and replay waits up to max_standby_streaming_delay (30 s by default) before canceling the query. The limit is the total time allowed to apply WAL once received, not how long a query may run.",
          'Standby r1 in this scene had the limit at 5 s. While a 15 s query ran on r1, the primary deleted 50,000 rows and ran VACUUM. replay_lag climbed in a straight line to 5.1 s; the query was canceled with "canceling statement due to conflict with recovery" and replay_lag fell back to a few ms.',
        ],
        note: {
          kind: "cost",
          text: "A long limit means more lag; a short one means more canceled queries. So what if the primary didn't remove rows a standby query can still see?",
        },
      },
      {
        keyword: "hot_standby_feedback",
        title: "Tell the primary about standby queries",
        scene: "feedback",
        body: [
          "With **hot_standby_feedback** on, a standby sends information about its running queries to the primary, and VACUUM on the primary keeps the dead rows those queries can see. Feedback goes no more often than once per wal_receiver_status_interval (10 s by default); this run used 1 s.",
          'Standby r2 in this scene had it on. While an 8 s query ran on r2, VACUUM reported "0 removed, 50000 are dead but not yet removable" and replay_lag peaked at 9.3 ms. A VACUUM run again after the query ended removed the 50,000 rows.',
        ],
        note: {
          kind: "cost",
          text: "The docs warn that this delays cleanup of dead rows on the primary and can bloat tables. MySQL has one more cause. What happens when many connections commit on the source at once and the replica applies them on one thread?",
        },
      },
      {
        keyword: "Parallel apply",
        title: "Add applier threads",
        scene: "workers",
        body: [
          "A MySQL 8.4 replica spreads transactions over replica_parallel_workers worker threads (4 by default), which is **parallel apply**. With 1, a single worker applies them in sequence. replica_preserve_commit_order is on by default, so commits on the replica become visible in relay log order.",
          "This scene applies 48,000 transactions, from 32 connections each updating its own row, three times with a different worker count. From load start to fully applied took 26.1 s with 1 worker, 15.8 s with 4 and 9.4 s with 16; Seconds_Behind_Source peaked at 21, 9 and 2.",
          "The source's commit rate also differed between the runs, at 8,457, 6,394 and 5,911 a second, so not all of the difference comes from the worker count. Still, 1 worker applied only about 1,840 transactions a second on average, slower than the slowest source of the three runs.",
        ],
      },
    ],
  },
};
