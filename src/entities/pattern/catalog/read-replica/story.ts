import type { SceneId } from "@/entities/pattern/catalog/read-replica/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/read-replica.tsv (guide.ts와 같은 주장만 씁니다)
// split, max-lag, failover 장면은 research/verify/read-replica에서 PostgreSQL 17.12로 기록한 실행이고,
// single, cost 장면은 simulation.ts의 용량 모델입니다.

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
        term: "프라이머리",
        gloss: "쓰기를 받는 유일한 서버입니다. 복제본은 이 서버의 변경을 받아 재생합니다.",
      },
      {
        term: "읽기 복제본",
        gloss: "프라이머리의 변경을 비동기로 받아 재생하는 읽기 전용 사본입니다.",
      },
      {
        term: "복제 지연",
        gloss: "프라이머리에 커밋된 변경이 복제본에서 보이기까지 걸리는 시간입니다.",
        slug: "replication-lag",
      },
      {
        term: "지연 한도",
        gloss: "읽기를 보내도 되는 복제본의 최대 지연입니다. 넘은 복제본은 따라올 때까지 뺍니다.",
      },
      {
        term: "승격",
        gloss: "프라이머리가 죽었을 때 복제본을 새 프라이머리로 올려 쓰기를 받게 하는 일입니다.",
      },
      {
        term: "쓰기 재생",
        gloss: "복제본이 프라이머리의 쓰기를 모두 받아 다시 적용하는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "프라이머리",
        title: "한 서버에서 읽고 쓰기",
        scene: "single",
        body: [
          "가장 단순한 구성은 **프라이머리** 한 대가 모든 읽기와 쓰기를 처리하는 것입니다. 복제본이 없으니 복제 지연도 없고, 모든 읽기가 마지막 커밋을 봅니다.",
          "이 시뮬레이션에서 서버 한 대는 초당 100단위를 처리하고 읽기와 쓰기가 한 단위씩 씁니다. 쓰기가 초당 20건일 때 읽기가 20건에서 140건으로 늘면, 읽기가 80건을 넘는 순간부터 용량을 넘습니다.",
        ],
        note: {
          kind: "limit",
          text: "GitHub은 프라이머리가 하나뿐이라 처리할 수 있는 읽기에 한계가 있어, 프라이머리에서 읽기를 피해야 한다고 설명합니다. 그렇다면 같은 데이터를 가진 서버를 더 두고 읽기를 나누면 어떨까요?",
        },
      },
      {
        keyword: "읽기 복제본",
        title: "읽기를 복제본으로 나누기",
        scene: "split",
        body: [
          "**읽기 복제본**은 프라이머리의 변경을 비동기로 받아 재생하는 읽기 전용 사본입니다. Amazon RDS는 복제본으로 쿼리를 보내 프라이머리의 부하를 줄이고, 인스턴스 한 대의 용량을 넘어 읽기를 늘린다고 설명합니다. 쓰기는 프라이머리로, 읽기는 복제본으로 보내는 일은 앱이나 드라이버, 프록시가 맡습니다.",
          "libpq는 호스트 여러 개와 target_session_attrs=prefer-standby, load_balance_hosts=random으로 대기 서버 사이에 연결을 무작위로 나눕니다. 이 항목의 기록에서 연결 30번이 r1과 r2에 15번씩 갔습니다.",
          "이 장면은 이 항목의 TypeScript 라우터가 PostgreSQL 17.12 복제본 두 대에 읽기를 번갈아 보낸 기록입니다. r2는 recovery_min_apply_delay로 2초 늦게 재생해, r2에서 읽은 6번이 모두 프라이머리보다 주문 19건 뒤였습니다.",
        ],
        note: {
          kind: "limit",
          text: "복제본은 **복제 지연**만큼 옛 값을 돌려줍니다. 방금 쓴 사용자에게는 [자기 쓰기 읽기](read-your-writes)가 따로 필요합니다. 그렇다면 지연이 큰 복제본에는 읽기를 보내지 않으면 어떨까요?",
        },
      },
      {
        keyword: "지연 한도",
        title: "지연이 한도를 넘은 복제본 빼기",
        scene: "max-lag",
        body: [
          "라우터가 복제본의 지연을 주기적으로 재고, **지연 한도**를 넘은 복제본에는 읽기를 보내지 않습니다. GitLab은 보조 서버의 복제 상태를 확인해 max_replication_lag_time(기본 60초)이나 max_replication_difference(기본 8MB)를 넘으면 따라올 때까지 건너뜁니다. ProxySQL은 max_replication_lag(초)를 넘은 복제본을 따라올 때까지 SHUNNED 상태로 뺍니다.",
          "이 장면은 한도를 1000ms로 둔 기록입니다. r2의 replay_lag가 약 1.9초라 읽기 12번이 모두 r1로 갔습니다. 이어서 r1을 멈추자 쓸 수 있는 복제본이 없어 읽기가 프라이머리로 갔습니다. GitLab도 쓸 수 있는 보조 서버가 없으면 프라이머리에서 읽습니다.",
        ],
        note: {
          kind: "cost",
          text: "복제본이 모두 빠지면 읽기 부하가 고스란히 프라이머리로 돌아갑니다. 복제본이 아니라 프라이머리가 죽으면 어떻게 할까요? 복제본 하나를 새 프라이머리로 올립니다.",
        },
      },
      {
        keyword: "승격",
        title: "복제본을 승격해 장애 조치하기",
        scene: "failover",
        body: [
          "프라이머리가 죽으면 복제본 하나를 **승격**해 쓰기를 받게 합니다. PostgreSQL에서는 대기 서버에서 pg_promote()를 부릅니다. libpq에 모든 호스트와 target_session_attrs=read-write를 주면 쓰기를 받는 호스트를 찾아 연결하고, 이 항목의 기록에서도 r2를 승격한 뒤 같은 URL이 r2에 연결했습니다.",
          "이 장면은 r1이 WAL을 받지 못하는 동안 프라이머리에 주문 100건을 커밋하고 프라이머리를 멈춘 기록입니다. 2초 늦게 재생하던 r2는 WAL을 이미 받아 두었고, 승격하면 지연 없이 재생을 마쳐 159건을 모두 가졌습니다. r1은 59건으로 100건을 잃었습니다.",
        ],
        note: {
          kind: "cost",
          text: "PostgreSQL 문서는 비동기 복제에서 잃는 양이 장애 조치 시점의 복제 지연에 비례한다고 설명합니다. GitHub은 MySQL [반동기 복제](semi-sync-replication)로 변경이 복제본에 전달된 뒤에 커밋을 확인하고, 500ms 안에 답이 없으면 비동기로 돌아갑니다. 읽기는 이렇게 늘렸는데, 쓰기는 어떨까요?",
        },
      },
      {
        keyword: "쓰기 재생",
        title: "복제본마다 모든 쓰기를 재생하기",
        scene: "cost",
        body: [
          "복제본은 프라이머리의 쓰기를 모두 받아 다시 적용합니다(**쓰기 재생**). 복제본을 늘려도 쓰기는 나눠지지 않고, 쓰기가 늘면 복제본마다 재생할 일이 함께 늡니다. 이 시뮬레이션에서 복제본 두 대가 초당 읽기 120건을 나누는 동안 쓰기가 10건에서 70건으로 늘면, 쓰기가 40건을 넘는 순간 복제본이 용량을 넘습니다. 쓰기만 하는 프라이머리에는 아직 여유가 있습니다.",
          "복제본마다 비용도 듭니다. Amazon RDS는 읽기 복제본을 같은 인스턴스 클래스의 일반 DB 인스턴스와 같은 요금으로 청구합니다. 쓰기까지 나눠야 하면 데이터를 나눠 저장하는 [샤딩](sharding)을 봅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Primary",
        gloss: "The one server that accepts writes. Replicas receive and replay its changes.",
      },
      {
        term: "Read replica",
        gloss: "A read-only copy that receives and replays the primary's changes asynchronously.",
      },
      {
        term: "Replication lag",
        gloss:
          "The time between a commit on the primary and the change becoming visible on a replica.",
        slug: "replication-lag",
      },
      {
        term: "Lag limit",
        gloss:
          "The most lag a replica may have and still get reads. Replicas over it are skipped until they catch up.",
      },
      {
        term: "Promotion",
        gloss: "Turning a replica into the new primary when the primary fails, so it takes writes.",
      },
      {
        term: "Write replay",
        gloss: "A replica receiving every write of the primary and applying it again.",
      },
    ],
    chapters: [
      {
        keyword: "Primary",
        title: "Read and write on one server",
        scene: "single",
        body: [
          "The simplest setup has one **primary** handle every read and write. With no replicas there is no replication lag, and every read sees the latest commit.",
          "In this simulation a server does 100 units of work a second, and a read or a write costs one unit. With 20 writes a second and reads growing from 20 to 140 a second, the server goes over capacity once reads pass 80.",
        ],
        note: {
          kind: "limit",
          text: "GitHub notes that reads from the primary should generally be avoided: there is only one, and it can only serve so many reads. So what if more servers held the same data and shared the reads?",
        },
      },
      {
        keyword: "Read replica",
        title: "Send reads to replicas",
        scene: "split",
        body: [
          "A **read replica** is a read-only copy that receives and replays the primary's changes asynchronously. Amazon RDS describes routing queries to replicas to reduce load on the primary and scale reads beyond one instance's capacity. Sending writes to the primary and reads to replicas is up to the app, the driver or a proxy.",
          "libpq spreads connections over standbys at random with several hosts, target_session_attrs=prefer-standby and load_balance_hosts=random. In this entry's recording, 30 connections went 15 to r1 and 15 to r2.",
          "This scene records the entry's TypeScript router alternating reads between two PostgreSQL 17.12 replicas. r2 replays 2 s late (recovery_min_apply_delay), and all 6 reads on r2 were 19 orders behind the primary.",
        ],
        note: {
          kind: "limit",
          text: "A replica returns values as old as its **replication lag**. A user who just wrote also needs [read your writes](read-your-writes). So what if lagging replicas got no reads?",
        },
      },
      {
        keyword: "Lag limit",
        title: "Skip replicas over the lag limit",
        scene: "max-lag",
        body: [
          "The router measures replica lag on a timer and sends no reads to replicas over the **lag limit**. GitLab checks each secondary's replication status and skips it until it catches up when it is past max_replication_lag_time (60 s by default) or max_replication_difference (8 MB by default). ProxySQL shuns replicas over max_replication_lag (seconds) until they catch up.",
          "This scene records a 1000 ms limit. r2's replay_lag was about 1.9 s, so all 12 reads went to r1. When r1 was then stopped, no replica qualified and reads went to the primary. GitLab also falls back to the primary when no secondaries are available.",
        ],
        note: {
          kind: "cost",
          text: "With every replica out, the whole read load returns to the primary. And when the primary itself dies? A replica becomes the new primary.",
        },
      },
      {
        keyword: "Promotion",
        title: "Promote a replica in a failover",
        scene: "failover",
        body: [
          "When the primary fails, **promotion** turns a replica into the server that takes writes. In PostgreSQL, call pg_promote() on the standby. Given every host and target_session_attrs=read-write, libpq connects to the host that accepts writes; in this entry's recording the same URL reached r2 after r2 was promoted.",
          "This scene records 100 orders committed on the primary while r1 was not receiving WAL, then the primary stopped. r2, replaying 2 s late, had already received the WAL; once promoted it finished replay without waiting and had all 159 orders. r1 had 59 and lost 100.",
        ],
        note: {
          kind: "cost",
          text: "The PostgreSQL docs say the data lost with asynchronous replication is proportional to the replication delay at the time of failover. GitHub uses MySQL [semi-synchronous replication](semi-sync-replication), so a commit is acknowledged once the change has shipped to a replica, and falls back to asynchronous after a 500 ms timeout. Reads scale this way; what about writes?",
        },
      },
      {
        keyword: "Write replay",
        title: "Every replica replays every write",
        scene: "cost",
        body: [
          "A replica receives every write of the primary and applies it again (**write replay**). More replicas don't split writes, and as writes grow, every replica has more to replay. In this simulation, while two replicas share 120 reads a second and writes grow from 10 to 70 a second, the replicas go over capacity once writes pass 40. The primary, doing only writes, still has room.",
          "Each replica also costs money. Amazon RDS bills read replicas as standard DB instances at the same rates as their instance class. When writes must be split too, look at [sharding](sharding), which splits the data itself.",
        ],
      },
    ],
  },
};
