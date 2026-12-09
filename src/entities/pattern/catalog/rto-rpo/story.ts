import type { SceneId } from "@/entities/pattern/catalog/rto-rpo/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/rto-rpo.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/rto-rpo에서 PostgreSQL 17.12로 기록한 로컬 실행을 다시 그립니다.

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
        term: "RTO",
        gloss:
          "복구 목표 시간입니다. 서비스가 멈춘 때부터 다시 살아날 때까지 허용하는 최대 지연이고, 조직이 정합니다.",
      },
      {
        term: "RPO",
        gloss:
          "복구 시점 목표입니다. 마지막 복구 지점부터 장애까지 잃어도 되는 데이터의 최대 시간 범위입니다.",
      },
      {
        term: "시점 복구",
        gloss:
          "베이스 백업에 보관해 둔 WAL을 재생해, 백업 뒤의 원하는 시점으로 데이터베이스를 되돌리는 복구입니다. PITR이라고도 부릅니다.",
      },
      {
        term: "비동기 복제",
        gloss:
          "주 서버가 커밋을 돌려준 뒤에 변경을 복제본으로 보내는 복제입니다. 장애 순간 복제본이 받지 못한 커밋은 사라집니다.",
      },
      {
        term: "동기 복제",
        gloss:
          "대기 서버가 변경을 받았다고 확인한 뒤에 커밋을 돌려주는 복제입니다. 커밋마다 왕복 지연이 더해집니다.",
      },
      {
        term: "비즈니스 영향 분석",
        gloss:
          "워크로드가 멈췄을 때 사업이 받는 영향을 수치로 따져, 복구 목표를 정하는 근거로 삼는 분석입니다.",
      },
    ],
    chapters: [
      {
        keyword: "RTO",
        title: "멈춘 시간을 RTO로 재기",
        scene: "rto",
        body: [
          "**RTO**(복구 목표 시간)는 서비스가 멈춘 때부터 다시 살아날 때까지 허용하는 최대 지연입니다. 몇 분이면 되는지, 몇 시간까지 괜찮은지는 조직이 정합니다.",
          "이 장면은 클라우드가 아니라 한 호스트에서 PostgreSQL 17.12 컨테이너 두 개로 region-a와 region-b를 흉내 낸 기록입니다. 두 데이터베이스 사이 연결에는 방향마다 40ms 지연을 넣었습니다. region-a에 초당 100건을 쓰다가 0초에 region-a를 네트워크에서 끊고 멈췄습니다. 헬스 체크가 1.05초에 장애로 판단했고, region-b에서 백업을 복원해 1.3초에 쓰기가 다시 성공했습니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스는 1.3초 만에 돌아왔지만, 복원한 백업에는 백업 뒤의 쓰기가 없습니다. 돌아온 시간과 별개로, 무엇을 잃었는지도 재야 하지 않을까요?",
        },
      },
      {
        keyword: "RPO",
        title: "잃은 데이터를 RPO로 재기",
        scene: "rpo",
        body: [
          "**RPO**(복구 시점 목표)는 마지막 복구 지점부터 장애까지 허용하는 최대 시간입니다. 잃는 데이터를 건수가 아니라 시간으로 잽니다. AWS는 백업을 얼마나 자주 하는지가 달성할 수 있는 복구 시점을 정한다고 설명합니다.",
          "같은 기록에서 백업은 10초마다 돌았고, 마지막 백업은 장애 7.1초 전에 시작했습니다. 확인을 받은 쓰기 1,780건 중 그 뒤의 680건을 잃었고, 시간으로 재면 RPO는 7.0초입니다.",
          "GitLab은 2017년 장애에서 6시간 전에 만든 LVM 스냅숏으로 복구했습니다. 그 사이에 만들어진 프로젝트 약 5,000개, 댓글 약 5,000개, 사용자 약 700명의 데이터를 잃었습니다.",
        ],
        note: {
          kind: "limit",
          text: "백업만 있으면 최악의 RPO는 백업 주기입니다. 백업을 더 자주 하면 RPO는 줄지만 매번 데이터 전체를 복사합니다. 백업 사이의 변경만 계속 모아 두면 어떨까요?",
        },
      },
      {
        keyword: "시점 복구",
        title: "WAL을 보관했다가 다시 재생하기",
        scene: "archive",
        body: [
          "PostgreSQL은 베이스 백업에 보관해 둔 WAL을 재생해, 베이스 백업 이후의 어느 시점으로든 되돌릴 수 있습니다(**시점 복구**, PITR). WAL은 다 찬 세그먼트 단위로 보관되므로, __archive_timeout__으로 세그먼트를 주기적으로 넘겨 보관되지 않은 데이터가 그보다 오래되지 않게 합니다.",
          "이 기록은 archive_timeout을 2초로 두었습니다. 잃은 쓰기는 188건, RPO는 2.0초였습니다. WAL 재생이 더해져 복원 단계가 0.52초 걸렸고, 백업만 복원한 기록의 0.26초보다 길었습니다. RTO는 1.7초였습니다.",
        ],
        note: {
          kind: "cost",
          text: "PostgreSQL 문서는 강제로 넘긴 세그먼트도 가득 찬 파일과 크기가 같아, 너무 짧은 archive_timeout은 보관 공간을 불린다고 설명하고 1분 정도를 적당한 값으로 듭니다. 베이스 백업 뒤로 WAL이 많이 쌓이면 재생도 오래 걸립니다. 변경을 쌓아 두지 말고 바로 다른 리전으로 보내면 어떨까요?",
        },
      },
      {
        keyword: "비동기 복제",
        title: "복제본을 승격해 넘기기",
        scene: "async",
        body: [
          "PostgreSQL 스트리밍 복제는 기본이 **비동기 복제**입니다. 주 서버는 커밋을 돌려준 뒤에 변경을 보내고, 대기 서버가 부하를 따라갈 만큼 강하면 그 지연은 보통 1초 아래입니다.",
          "이 기록에서 region-b의 복제본은 장애 직전 81ms 뒤처져 있었습니다(pg_stat_replication의 write_lag). 1.07초에 장애로 판단해 승격했고, 1.2초에 쓰기가 다시 성공했습니다. 확인을 받은 쓰기 796건 중 장애 92ms 전에 쓴 1건을 잃었습니다.",
          "Amazon Aurora global database도 리전 사이 복제가 비동기라, 계획하지 않은 장애 조치의 RPO가 보통 초 단위입니다. Aurora PostgreSQL은 rds.global_db_rpo로 정한 값을 모든 보조 클러스터의 RPO 지연이 넘으면 주 클러스터의 커밋을 막습니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL 문서는 잃는 데이터의 양이 장애 조치 순간의 [복제 지연](replication-lag)에 비례한다고 설명합니다. 지연이 커지면 잃는 쓰기도 늘어납니다. 복제본이 받을 때까지 커밋 확인을 미루면 어떨까요?",
        },
      },
      {
        keyword: "동기 복제",
        title: "복제본이 받은 뒤에 커밋 돌려주기",
        scene: "sync",
        body: [
          "PostgreSQL **동기 복제**에서 synchronous_commit이 on이면, 커밋은 주 서버와 대기 서버 모두 WAL을 디스크에 쓴 뒤에 돌아옵니다. 주 서버가 사라져도 확인을 받은 커밋은 대기 서버에 있습니다. MySQL에서는 [반동기 복제](semi-sync-replication)가 비슷한 보장을 줍니다.",
          "같은 지연을 넣은 연결로 기록했습니다. 잃은 쓰기는 0건이었고, 쓰기는 1.3초에 다시 성공했습니다. 대신 커밋 지연의 중앙값이 비동기의 3.7ms에서 86ms로 늘었고, 장애 전 같은 시간 동안 확인을 받은 쓰기가 796건에서 364건으로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "PostgreSQL 문서는 최소 대기 시간이 주 서버와 대기 서버 사이의 왕복 시간이라고 설명합니다. 동기 대기 서버가 멈추면 커밋이 끝나지 않을 수도 있습니다. 그렇다면 목표는 무엇에 맞춰 정해야 할까요?",
        },
      },
      {
        keyword: "비즈니스 영향 분석",
        title: "목표를 비용과 함께 정하기",
        scene: "compare",
        body: [
          "AWS는 **비즈니스 영향 분석**으로 장애가 사업에 주는 영향을 따져, 얼마나 빨리 되살려야 하고 데이터를 얼마나 잃어도 되는지 정하라고 합니다. 장애가 날 확률과 복구 비용도 함께 따집니다. Google Cloud는 RTO와 RPO가 작을수록 애플리케이션을 운영하는 비용이 커진다고 설명합니다.",
          "이 장면은 네 기록을 나란히 놓습니다. RPO는 7.0초, 2.0초, 92ms, 0으로 줄었고, 동기 복제는 그 대가로 커밋마다 왕복 지연을 냈습니다. RTO가 모두 2초 아래로 비슷한 것은 이 실습이 작은 데이터를 한 호스트 안에서 다뤄 복원이 빨랐기 때문입니다. GitHub은 2018년 장애에서 수 테라바이트를 백업에서 복원하느라 몇 시간이 걸렸습니다.",
          "RTO와 RPO는 미리 정한 목표이고, 실제 장애에서 잰 복구 시간의 평균은 MTTR([평균 복구 시간](mttr))이라고 부릅니다. 목표를 지키는지는 시험해 봐야 압니다. Google Cloud는 재해 복구 계획을 정기적으로 시험하고 고치라고 권합니다. 목표에 맞는 구성은 [재해 복구 전략](disaster-recovery-strategies)에서 고릅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "RTO",
        gloss:
          "Recovery time objective: the maximum acceptable delay between the interruption of service and its restoration, defined by the organization.",
      },
      {
        term: "RPO",
        gloss:
          "Recovery point objective: the maximum acceptable amount of time since the last data recovery point.",
      },
      {
        term: "Point-in-time recovery",
        gloss:
          "Restoring a base backup and replaying archived WAL to bring the database to any moment after the backup. Also called PITR.",
      },
      {
        term: "Asynchronous replication",
        gloss:
          "Replication that ships a change after the primary has confirmed the commit, so commits the replica has not received are lost with the primary.",
      },
      {
        term: "Synchronous replication",
        gloss:
          "Replication that confirms a commit only after the standby reports the change, adding a round trip to every commit.",
      },
      {
        term: "Business impact analysis",
        gloss:
          "Quantifying what a disruption of a workload costs the business, as the ground for its recovery objectives.",
      },
    ],
    chapters: [
      {
        keyword: "RTO",
        title: "Measure the downtime as RTO",
        scene: "rto",
        body: [
          "The **RTO** (recovery time objective) is the maximum acceptable delay between the interruption of service and its restoration. The organization decides whether that is minutes or hours.",
          "This scene is a local recording, not a cloud provider: two PostgreSQL 17.12 containers on one host stand in for region-a and region-b, with 40 ms of delay each way on the link between the databases. Writes went to region-a at 100 a second, and at 0 s region-a was cut off the network and stopped. The health check declared it lost at 1.05 s, a backup was restored in region-b, and writes succeeded again at 1.3 s.",
        ],
        note: {
          kind: "limit",
          text: "Service came back in 1.3 s, but the restored backup has none of the writes made after it. Apart from how soon it came back, shouldn't we also measure what was lost?",
        },
      },
      {
        keyword: "RPO",
        title: "Measure the data lost as RPO",
        scene: "rpo",
        body: [
          "The **RPO** (recovery point objective) is the maximum acceptable amount of time since the last data recovery point. It measures lost data in time, not in rows. AWS says how often you run your backup determines your achievable recovery point.",
          "In the same recording a backup ran every 10 s, and the last one started 7.1 s before the loss. Of 1,780 acknowledged writes, the 680 after it were lost: an RPO of 7.0 s.",
          "In its 2017 outage GitLab recovered from an LVM snapshot taken 6 hours earlier and lost the data created in between: roughly 5,000 projects, 5,000 comments and 700 user accounts.",
        ],
        note: {
          kind: "limit",
          text: "With backups alone the worst RPO is the backup interval. More frequent backups lower it, but each one copies all the data. What if we kept collecting just the changes between backups?",
        },
      },
      {
        keyword: "Point-in-time recovery",
        title: "Archive the WAL and replay it",
        scene: "archive",
        body: [
          "PostgreSQL can restore a base backup and replay the archived WAL to bring the database to its state at any time since that backup (**point-in-time recovery**, PITR). WAL is archived one completed segment at a time, so __archive_timeout__ forces a switch to a new segment periodically to limit how old unarchived data can be.",
          "This recording set archive_timeout to 2 s. It lost 188 writes, an RPO of 2.0 s. Replaying the WAL made the restore step take 0.52 s, against 0.26 s for the backup alone. The RTO was 1.7 s.",
        ],
        note: {
          kind: "cost",
          text: "The PostgreSQL docs say that segments closed early by a forced switch are still the same length as full ones, so a very short archive_timeout bloats the archive; a minute or so is usually reasonable. The more WAL piles up after the base backup, the longer the replay. What if the changes went to the other Region right away instead?",
        },
      },
      {
        keyword: "Asynchronous replication",
        title: "Promote a replica",
        scene: "async",
        body: [
          "PostgreSQL streaming replication is **asynchronous replication** by default: the primary confirms a commit and then ships the change, and the delay is typically under one second if the standby is powerful enough to keep up.",
          "In this recording the replica in region-b was 81 ms behind just before the loss (write_lag in pg_stat_replication). The loss was declared at 1.07 s, the replica promoted, and writes succeeded again at 1.2 s. Of 796 acknowledged writes, 1, written 92 ms before the loss, was lost.",
          "Amazon Aurora global database also replicates across Regions asynchronously, so the RPO of an unplanned failover is typically a few seconds. Aurora PostgreSQL blocks commits on the primary cluster while every secondary cluster's RPO lag exceeds the value set in rds.global_db_rpo.",
        ],
        note: {
          kind: "limit",
          text: "The PostgreSQL docs say the amount of data loss is proportional to the [replication lag](replication-lag) at the time of failover. More lag, more lost writes. What if the commit waited until the replica had the change?",
        },
      },
      {
        keyword: "Synchronous replication",
        title: "Confirm the commit after the replica has it",
        scene: "sync",
        body: [
          "With PostgreSQL **synchronous replication** and synchronous_commit on, a commit returns only after the WAL is on disk on both the primary and the standby. Commits that were confirmed survive the loss of the primary. In MySQL, [semi-synchronous replication](semi-sync-replication) gives a similar guarantee.",
          "The recording used the same delayed link. No write was lost, and writes succeeded again at 1.3 s. In exchange the median commit took 86 ms instead of 3.7 ms with asynchronous replication, and the acknowledged writes in the same time before the loss dropped from 796 to 364.",
        ],
        note: {
          kind: "cost",
          text: "The PostgreSQL docs say the minimum wait time is the round-trip time between primary and standby, and commits may never complete if the synchronous standby crashes. So what should the objectives be set against?",
        },
      },
      {
        keyword: "Business impact analysis",
        title: "Set the objectives together with the cost",
        scene: "compare",
        body: [
          "AWS says a **business impact analysis** should quantify the impact of a disruption and help determine how quickly the workload needs to be available and how much data loss can be tolerated, weighed against the probability of disruption and the cost of recovery. Google Cloud says the smaller the RTO and RPO, the more the application costs to run.",
          "This scene puts the four recordings side by side. The RPO fell from 7.0 s to 2.0 s, 92 ms and 0, and synchronous replication paid for it with a round trip on every commit. The RTOs were all under 2 s and close together because the lab handled little data on one host, so restores were quick. In its 2018 outage GitHub needed hours to restore multiple terabytes from backup.",
          "RTO and RPO are objectives set in advance; the mean of recovery times measured in real incidents is the [MTTR (mean time to recovery)](mttr). Only a test shows whether the objectives hold. Google Cloud says to test a DR plan regularly and adjust it. Setups that meet given objectives are the [disaster recovery strategies](disaster-recovery-strategies).",
        ],
      },
    ],
  },
};
