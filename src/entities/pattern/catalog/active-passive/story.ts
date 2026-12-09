import type { SceneId } from "@/entities/pattern/catalog/active-passive/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/active-passive.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/active-passive에서 PostgreSQL 17.12로 기록한 장애 조치입니다.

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
        term: "콜드 스탠바이",
        gloss:
          "대기 서버를 띄워 두지 않고 백업만 두었다가, 장애 때 백업으로 새 서버를 만드는 구성입니다.",
      },
      {
        term: "하트비트",
        gloss: "주 서버에 주기적으로 보내는 생존 확인입니다. 정해진 횟수만큼 끊기면 장애로 봅니다.",
        slug: "heartbeat",
      },
      {
        term: "스플릿 브레인",
        gloss: "두 서버가 모두 자기가 주 서버라고 여기고 쓰기를 받아 데이터가 갈라지는 장애입니다.",
        slug: "split-brain",
      },
      {
        term: "승격",
        gloss:
          "대기 서버를 쓰기를 받는 새 주 서버로 바꾸는 일입니다. PostgreSQL에서는 pg_promote()입니다.",
      },
      {
        term: "핫 스탠바이",
        gloss: "운영 부하를 그대로 받을 용량으로 늘 떠 있으면서 변경을 계속 받는 대기 서버입니다.",
      },
      {
        term: "RPO",
        gloss:
          "복구 시점 목표입니다. 마지막 복구 지점부터 장애까지 잃어도 되는 데이터의 최대 범위입니다.",
        slug: "rto-rpo",
      },
      {
        term: "웜 스탠바이",
        gloss: "운영 환경을 작게 줄였지만 바로 요청을 받을 수 있게 떠 있는 사본입니다.",
        slug: "disaster-recovery-strategies",
      },
    ],
    chapters: [
      {
        keyword: "콜드 스탠바이",
        title: "장애가 나면 백업에서 새 서버 띄우기",
        scene: "cold",
        body: [
          "가장 단순한 대비는 대기 서버를 띄워 두지 않고 백업만 두는 것입니다(**콜드 스탠바이**). 주 서버가 죽으면 백업으로 새 서버를 만들어 일을 넘깁니다. AWS 재해 복구 백서의 backup and restore 전략에 해당합니다. AWS는 백업 주기가 달성할 수 있는 복구 시점을 정하고, 백업으로 둔 데이터는 장애 조치 때 복원해야 한다고 설명합니다.",
          "이 장면은 PostgreSQL 17.12 primary를 docker kill로 멈추고, 미리 떠 둔 pg_basebackup으로 새 서버를 띄운 기록입니다. 모니터가 0.94초에 장애로 판단했고, 복원한 서버는 1.18초에 응답했습니다. 이 기록은 데이터가 작아 복원이 빨랐습니다. 대신 primary가 확인한 쓰기 17578건 중 백업 뒤에 들어온 13165건을 잃었습니다.",
        ],
        note: {
          kind: "limit",
          text: "백업 뒤의 쓰기는 모두 잃습니다. 그렇다면 대기 서버에 변경을 계속 보내 두고, 주 서버가 죽은 것을 곧바로 알아채면 어떨까요?",
        },
      },
      {
        keyword: "하트비트",
        title: "끊긴 응답으로 장애 알아채기",
        scene: "detect",
        body: [
          "PostgreSQL은 primary의 장애를 알아채 대기 서버에 알리는 기능을 갖고 있지 않습니다. 바깥의 도구가 주 서버에 주기적으로 생존 확인을 보내고(**하트비트**), 응답이 정해진 횟수만큼 끊기면 장애로 판단합니다.",
          "이 장면의 모니터는 이 항목의 TypeScript 코드입니다. 500ms마다 SELECT 1을 보내고 3번 연속 실패하면 장애로 봅니다. 핫 스탠바이 기록에서 primary를 멈춘 뒤 0.90초에 장애로 판단했습니다. Patroni는 리더 잠금에 ttl(기본 30초)을 두고, loop_wait + 2 * retry_timeout이 ttl 이하여야 합니다.",
        ],
        note: {
          kind: "cost",
          text: "간격과 횟수를 줄이면 빨리 넘기지만, 느릴 뿐 살아 있는 주 서버도 죽었다고 판단합니다. AWS는 [헬스 체크](health-check)에 따른 자동 장애 조치를 조심해서 쓰라고 하고, 그래서 수동으로 시작하는 장애 조치를 흔히 쓴다고 설명합니다. 옛 primary가 다시 쓰기를 받으면 **스플릿 브레인**이 됩니다. PostgreSQL 문서는 옛 primary에 더는 primary가 아님을 알리는 장치(STONITH)가 필요하다고 설명합니다. 장애를 알아챘다면, 대기 서버는 어떻게 일을 넘겨받을까요?",
        },
      },
      {
        keyword: "승격",
        title: "대기 서버를 승격해 쓰기 넘기기",
        scene: "promote",
        body: [
          "대기 서버가 primary의 WAL을 계속 받아 재생하고 있으면, 장애 때 **승격**만 하면 됩니다. PostgreSQL에서는 대기 서버에서 pg_promote()를 부릅니다. 운영 부하를 그대로 받을 용량으로 늘 떠 있는 대기 서버를 AWS는 **핫 스탠바이**라고 부릅니다. PostgreSQL 문서의 hot standby는 읽기 쿼리를 받는 대기 서버라는 뜻이라 맥락을 확인합니다.",
          "이 장면에서 모니터는 0.90초에 장애로 판단하고 pg_promote()를 불러 1.01초에 승격을 마쳤습니다. 앱의 쓰기는 1.06초에 새 primary에서 다시 성공했고, primary가 확인한 쓰기 14087건 중 잃은 것은 없었습니다.",
          "앱이 새 주 서버를 찾는 방법도 필요합니다. Amazon RDS Multi-AZ는 장애 조치 때 DB 인스턴스의 [DNS 레코드를 대기 쪽으로 바꾸고](dns-failover), 기존 연결은 다시 맺어야 합니다. 그 장애 조치는 보통 60초에서 120초 걸립니다.",
        ],
        note: {
          kind: "limit",
          text: "이 기록에서는 잃은 쓰기가 없었지만, 비동기 복제는 이를 보장하지 않습니다. 장애 순간 대기 서버가 받지 못한 커밋은 사라집니다. 얼마까지 잃어도 될까요?",
        },
      },
      {
        keyword: "RPO",
        title: "승격 때 잃을 수 있는 쓰기 정하기",
        scene: "loss",
        body: [
          "**RPO**(복구 시점 목표)는 마지막 복구 지점부터 장애까지 잃어도 되는 데이터의 최대 범위입니다. PostgreSQL 스트리밍 복제는 기본이 비동기라, primary가 죽으면 복제되지 않은 커밋을 잃고 그 양은 장애 조치 시점의 [복제 지연](replication-lag)에 비례합니다.",
          "이 장면은 세 기록을 비교합니다. 콜드는 백업 뒤의 13165건을 잃었고, 웜과 핫은 0건이었습니다. 두 서버가 같은 호스트에 있었고, primary가 멈춘 순간까지 확인된 커밋이 모두 대기 서버에 닿아 있었기 때문입니다. PostgreSQL 문서는 대기 서버가 부하를 따라갈 만큼 강하면 이 지연이 보통 1초 아래라고 설명합니다. 지연이 길어지면 0건이 보장되지 않습니다. [읽기 복제본](read-replica)의 기록에서 WAL을 받지 못하던 복제본은 승격 뒤 100건을 잃었습니다.",
          "잃는 범위를 줄이려면 커밋이 대기 서버에 닿은 뒤에 확인을 돌려줍니다. Amazon RDS Multi-AZ는 [다른 가용 영역](multi-az)의 대기 인스턴스에 동기로 복제합니다. GitHub은 같은 데이터센터의 복제본에 [반동기 복제](semi-sync-replication)를 켜 무손실 장애 조치를 기대합니다. Patroni는 maximum_lag_on_failover 바이트보다 뒤처진 복제본을 [리더 선출](leader-election)에서 뺍니다.",
        ],
        note: {
          kind: "cost",
          text: "동기 복제는 쓰기마다 대기 서버의 확인을 기다립니다. Amazon RDS는 Multi-AZ 인스턴스가 단일 AZ보다 쓰기와 커밋 지연이 늘 수 있다고 설명합니다. 데이터를 지켰다면, 넘겨받은 대기 서버는 부하를 감당할 수 있을까요?",
        },
      },
      {
        keyword: "웜 스탠바이",
        title: "작게 띄워 둔 대기 서버로 넘겨받기",
        scene: "capacity",
        body: [
          "**웜 스탠바이**는 운영 환경을 작게 줄였지만 바로 요청을 받을 수 있게 떠 있는 사본입니다. AWS는 웜 스탠바이가 줄어든 용량으로 곧바로 트래픽을 받고, 장애 때는 용량을 늘리는 일만 남는다고 설명합니다. 용량을 늘리는 Auto Scaling은 제어 영역 작업이라, 이에 기대면 복구 전략의 회복력이 낮아집니다.",
          "이 장면은 대기 서버의 CPU만 다르게 둔 두 기록입니다. --cpus 0.25인 웜 대기 서버는 승격 뒤 초당 insert가 3407건으로, 전 primary의 10358건보다 적었습니다. --cpus 1인 핫 대기 서버는 13940건을 처리했습니다. 감지와 승격에 걸린 시간은 둘이 거의 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "핫 스탠바이는 평소 일하지 않는 서버에 운영과 같은 비용을 냅니다. AWS는 두 번째 리전에 전체 환경을 세운다면 active/active로 쓰는 편이 낫다고 보는 고객이 많다고 설명합니다. 대기 쪽도 평소에 일하게 하는 구성이 [액티브-액티브](active-active)입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cold standby",
        gloss: "No standby server runs; on a failure a new server is built from a backup.",
      },
      {
        term: "Heartbeat",
        gloss:
          "A periodic liveness check on the active server. A set number of misses in a row counts as a failure.",
        slug: "heartbeat",
      },
      {
        term: "Split brain",
        gloss: "Two servers both act as the primary and take writes, so the data diverges.",
        slug: "split-brain",
      },
      {
        term: "Promotion",
        gloss:
          "Turning the standby into the new primary that takes writes. In PostgreSQL, pg_promote().",
      },
      {
        term: "Hot standby",
        gloss:
          "A standby that always runs with enough capacity for the full production load and keeps receiving changes.",
      },
      {
        term: "RPO",
        gloss:
          "Recovery point objective: the most data, counted back from the failure to the last recovery point, you accept losing.",
        slug: "rto-rpo",
      },
      {
        term: "Warm standby",
        gloss: "A scaled-down copy of production that runs and can take requests right away.",
        slug: "disaster-recovery-strategies",
      },
    ],
    chapters: [
      {
        keyword: "Cold standby",
        title: "Build a new server from a backup after a failure",
        scene: "cold",
        body: [
          "The simplest preparation runs no standby and keeps only backups (a **cold standby**). When the active server dies, a new one is built from the backup and takes over. In the AWS disaster recovery whitepaper this is the backup and restore strategy. AWS says how often you back up determines your achievable recovery point, and data kept as backups must be restored at the time of failover.",
          "This scene records a PostgreSQL 17.12 primary stopped with docker kill and a new server started from a pg_basebackup taken earlier. The monitor called the failure at 0.94 s and the restored server answered at 1.18 s. The data was small, so the restore was quick. Of the 17578 writes the primary acknowledged, the 13165 made after the backup were lost.",
        ],
        note: {
          kind: "limit",
          text: "Every write after the backup is lost. So what if a standby kept receiving the changes, and the failure were noticed right away?",
        },
      },
      {
        keyword: "Heartbeat",
        title: "Notice a failure from missed answers",
        scene: "detect",
        body: [
          "PostgreSQL does not provide the software to identify a failure on the primary and notify the standby. A tool outside it checks the active server on a timer (a **heartbeat**) and calls a failure after a set number of misses.",
          "The monitor in this scene is this entry's TypeScript code. It sends SELECT 1 every 500 ms and calls a failure after 3 misses in a row. In the hot standby recording it called the failure 0.90 s after the primary stopped. Patroni gives the leader lock a ttl (30 s by default), and loop_wait + 2 * retry_timeout must not exceed ttl.",
        ],
        note: {
          kind: "cost",
          text: "A shorter interval or threshold fails over sooner, and also declares a slow but living primary dead. AWS says automatically initiated failover based on [health checks](health-check) should be used with caution, so manually initiated failover is often used. If the old primary takes writes again, that is **split brain**. The PostgreSQL docs say the old primary must be told it is no longer the primary (STONITH). Once the failure is noticed, how does the standby take over?",
        },
      },
      {
        keyword: "Promotion",
        title: "Promote the standby and move the writes",
        scene: "promote",
        body: [
          "A standby that keeps receiving and replaying the primary's WAL needs only **promotion** at a failure. In PostgreSQL, call pg_promote() on the standby. AWS calls a standby that always runs with enough capacity for the full production load a **hot standby**. In the PostgreSQL docs, a hot standby is one that serves read-only queries, so check which meaning is in use.",
          "In this scene the monitor called the failure at 0.90 s, called pg_promote(), and promotion finished at 1.01 s. The app's writes succeeded on the new primary again at 1.06 s, and none of the 14087 writes the primary acknowledged were lost.",
          "The app also needs a way to find the new primary. Amazon RDS Multi-AZ changes the DB instance's [DNS record to point at the standby](dns-failover), and existing connections must be re-established. That failover typically takes 60 to 120 seconds.",
        ],
        note: {
          kind: "limit",
          text: "No write was lost in this recording, but asynchronous replication does not promise that. Commits the standby had not received at the moment of failure are gone. How much loss is acceptable?",
        },
      },
      {
        keyword: "RPO",
        title: "Decide how many writes a promotion may lose",
        scene: "loss",
        body: [
          "The **RPO** (recovery point objective) is the most data, from the last recovery point to the failure, you accept losing. PostgreSQL streaming replication is asynchronous by default: when the primary crashes, commits not yet replicated are lost, in proportion to the [replication delay](replication-lag) at the time of failover.",
          "This scene compares the three recordings. Cold lost the 13165 writes after its backup; warm and hot lost none. Both servers ran on the same host, and every acknowledged commit had reached the standby by the moment the primary stopped. The PostgreSQL docs say this delay is typically under one second, assuming the standby is powerful enough to keep up with the load. With a longer delay, zero is not guaranteed. In the [read replica](read-replica) recording, a replica that was not receiving WAL lost 100 orders after promotion.",
          "To lose less, acknowledge a commit only after it reached the standby. Amazon RDS Multi-AZ replicates synchronously to a standby in another [Availability Zone](multi-az). GitHub enables [semi-synchronous replication](semi-sync-replication) on replicas in the local data center and expects lossless failovers. Patroni keeps a follower lagging more than maximum_lag_on_failover bytes out of the [leader election](leader-election).",
        ],
        note: {
          kind: "cost",
          text: "Synchronous replication makes every write wait for the standby. Amazon RDS says Multi-AZ instances can have higher write and commit latency than a Single-AZ deployment. With the data kept, can the standby carry the load it takes over?",
        },
      },
      {
        keyword: "Warm standby",
        title: "Take over on a scaled-down standby",
        scene: "capacity",
        body: [
          "A **warm standby** is a scaled-down but fully functional copy of production. AWS says a warm standby can handle traffic at reduced capacity right away and only needs to scale up at a failure. Scaling up with Auto Scaling is a control plane activity, and depending on it lowers the resiliency of the recovery strategy.",
          "This scene compares two recordings that differ only in the standby's CPU. The warm standby with --cpus 0.25 did 3407 inserts a second after promotion, against 10358 on the old primary. The hot standby with --cpus 1 did 13940. Detection and promotion took about the same time on both.",
        ],
        note: {
          kind: "cost",
          text: "A hot standby costs as much as production for a server that does no work. AWS says most customers find that if they stand up a full environment in a second Region, it makes sense to use it active/active. Letting the standby side work too is [active-active](active-active).",
        },
      },
    ],
  },
};
