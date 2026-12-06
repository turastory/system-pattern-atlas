import type { SceneId } from "@/entities/pattern/catalog/sharding/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/sharding.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/sharding에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정 5대를 샤드로, 호스트 Node 24의 router.ts로 라우팅).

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
        term: "샤드 키",
        gloss: "행을 어느 샤드에 둘지 정하는 컬럼입니다. 라우터는 이 값만 보고 DB를 고릅니다.",
      },
      {
        term: "해시 샤딩",
        gloss:
          "샤드 키의 해시로 샤드를 정해, 순서대로 늘어나는 키도 샤드에 고르게 흩는 방식입니다.",
      },
      {
        term: "스캐터 개더",
        gloss:
          "샤드 키가 없는 조회를 모든 샤드에 보내고(scatter) 결과를 모아 합치는(gather) 방식입니다.",
      },
      {
        term: "리샤딩",
        gloss: "샤드 수가 바뀐 뒤 행을 새 배치에 맞게 다른 샤드로 옮기는 일입니다.",
      },
      {
        term: "일관 해싱",
        gloss: "노드와 키를 링에 놓아 노드가 늘거나 줄어도 일부 키만 옮기는 해싱입니다.",
        slug: "consistent-hashing",
      },
      {
        term: "논리 샤드",
        gloss: "키를 나누는 단위를 물리 DB보다 많이 고정해 두고, 표로 DB에 배치한 샤드입니다.",
      },
    ],
    chapters: [
      {
        keyword: "샤드 키",
        title: "샤드 키의 범위로 DB 나누기",
        scene: "range",
        body: [
          "DB 서버 한 대의 저장 공간, 연산, 네트워크에는 끝이 있습니다. 샤딩은 같은 스키마의 DB 여러 대에 행을 나눠 담고, 행마다 어느 DB에 둘지를 **샤드 키**로 정합니다. 가장 쉬운 방법은 id 1~50,000은 샤드 0, 그다음 50,000개는 샤드 1처럼 범위로 나누는 것입니다. Azure 샤딩 패턴은 범위 전략이 구현이 쉽고 범위 조회를 한 샤드에서 끝낸다고 설명합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12 네 대에 users 20만 행을 id 범위로 넣자 샤드마다 50,000행이었습니다. 이어서 가입한 새 사용자 2만 명은 id가 200001부터라 모두 샤드 3으로 갔습니다.",
        ],
        note: {
          kind: "limit",
          text: "id나 시각처럼 계속 커지는 키는 새 쓰기를 마지막 샤드 하나에 몰아줍니다. MongoDB 문서도 단조 증가하는 샤드 키는 그 샤드를 쓰기 병목으로 만든다고 적었습니다. 이웃한 키를 일부러 흩어 놓으면 어떨까요?",
        },
      },
      {
        keyword: "해시 샤딩",
        title: "샤드 키를 해시해 고르게 나누기",
        scene: "hash",
        body: [
          "샤드 키의 해시로 샤드를 정하면 연속된 id도 여러 샤드로 흩어집니다. 이것이 **해시 샤딩**입니다. Figma도 자동 증가나 시간 접두 ID가 한 샤드에 몰리지 않도록 샤드 키의 해시로 라우팅했습니다. 같은 20만 행을 id 해시로 넣자 샤드마다 49,606~50,398행이었고, 새 사용자 2만 명도 4,940~5,056명씩 나뉘었습니다.",
          "해시는 키를 고르게 나눌 뿐, 키 하나에 몰린 쓰기는 나누지 못합니다. 주문을 tenant로 샤딩하고 tenant t-1이 주문의 40%를 내게 하자, t-1이 있는 샤드 3이 4만 건 중 22,026건(평균의 2.20배)을 받았습니다. 이것이 [핫 파티션](hot-partition)입니다.",
        ],
        note: {
          kind: "limit",
          text: "해시는 가까운 키를 다른 샤드에 둡니다. Figma와 MongoDB 모두 샤드 키 범위 조회가 비효율적이 된다고 적었습니다. 샤드 키가 없는 조회는 어느 샤드에 물어야 할까요?",
        },
      },
      {
        keyword: "스캐터 개더",
        title: "샤드 키 없는 조회는 모든 샤드에 묻기",
        scene: "scatter",
        body: [
          "샤드 키가 없으면 라우터는 행이 어디 있는지 모릅니다. 모든 샤드에 같은 쿼리를 보내고 결과를 합치는 것이 **스캐터 개더**입니다. MongoDB는 이런 쿼리가 샤드를 늘려도 선형으로 확장되지 않는다고 설명하고, Figma는 DBProxy가 이 일을 맡습니다.",
          "id로 한 명을 찾으면 샤드 1개에 물어 중앙값 0.363ms, email로 찾으면 4개에 물어 0.481ms였습니다. 전체 최신 주문 20건은 샤드마다 20건씩 80행을 받아 20행만 남겼습니다. 샤드 2가 쿼리마다 pg_sleep으로 20ms를 쉬게 하자 email 조회는 중앙값 25.6ms가 됐고, id 조회는 중앙값 2.0ms에 p95만 27.2ms였습니다. 모든 샤드와 클라이언트가 호스트 한 대에서 돈 한 번의 실행이라 시간은 이 머신의 값입니다. 샤드 2를 거치지 않는 tenant 조회도 중앙값이 0.393ms에서 1.8ms로 올랐습니다. Azure 샤딩 패턴의 설명대로 병렬로 보내도 가장 느린 샤드가 전체 지연을 정합니다.",
          "PostgreSQL 안에서도 같은 일이 보입니다. postgres_fdw foreign table을 해시 파티션으로 묶은 코디네이터에서 id = 42 조회는 Foreign Scan 하나였고, email 조회는 Append 아래 Async Foreign Scan 4개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "샤드 키가 없는 조회는 모든 샤드의 일이 되고, 가장 느린 샤드를 기다립니다. 지금까지 샤드는 4개로 고정이었습니다. 샤드를 하나 더하면 행은 얼마나 옮겨야 할까요?",
        },
      },
      {
        keyword: "리샤딩",
        title: "샤드를 늘리면 옮겨야 할 행",
        scene: "reshard",
        body: [
          "샤드 수를 바꿔 행을 다시 배치하는 일이 리샤딩입니다. hash mod 4를 hash mod 5로 바꾸자 20만 행 중 159,980행(80.0%)이 다른 샤드로 가야 했고, 새 샤드에 복사하고 옛 샤드에서 지우는 데 771ms가 걸렸습니다. Azure 샤딩 패턴도 hash(key) mod N은 샤드를 더하거나 빼면 대부분의 키를 다시 배정한다고 설명합니다.",
          "**일관 해싱**은 샤드를 해시 링에 놓아 새 샤드가 자기 앞 구간의 키만 가져가게 합니다. 샤드마다 점 100개를 둔 링에서는 40,140행(20.1%)만 옮겨 223ms가 걸렸습니다. 옮긴 뒤 샤드별 행 수는 두 경우 모두 새 라우터의 계산과 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "옮길 행은 줄었지만 어느 행이 떠날지 알려면 샤드마다 모든 행의 키를 다시 해시해야 합니다. 이 실행도 네 샤드의 20만 행을 모두 읽었습니다. 행 대신 더 큰 묶음을 옮기면 어떨까요?",
        },
      },
      {
        keyword: "논리 샤드",
        title: "논리 샤드를 DB에 묶어 옮기기",
        scene: "logical",
        body: [
          "키를 물리 DB 수보다 많은 고정 개수의 **논리 샤드**로 나누고, 어느 DB가 어느 논리 샤드를 가질지는 표로 정합니다. DB를 더하면 키를 다시 해시하지 않고 논리 샤드 몇 개를 통째로 옮긴 뒤 표만 바꿉니다. Instagram은 수천 개의 논리 샤드를, Notion은 논리 샤드 480개를 DB 32대에 두고 논리 샤드마다 Postgres 스키마를 씁니다.",
          "논리 샤드 64개를 DB 4대에 16개씩 두었다가 DB 하나를 더하자, 논리 샤드 12개가 새 DB로 가며 37,756행(18.9%)을 224ms에 옮겼습니다. Notion이 480을 고른 것도 나누는 수가 많아 32, 40, 48대로 늘려도 고르게 배치되기 때문입니다.",
          "남는 비용은 샤드를 넘는 트랜잭션입니다. Azure 샤딩 패턴은 대부분의 샤딩 시스템이 분산 트랜잭션을 피한다고 설명하고, Figma는 원자적 샤드 간 트랜잭션 없이 부분 실패를 제품 로직에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Shard key",
        gloss:
          "The column that decides which shard holds a row. The router picks the database from this value alone.",
      },
      {
        term: "Hash sharding",
        gloss:
          "Picks the shard by a hash of the shard key, so even keys that grow in order spread evenly over the shards.",
      },
      {
        term: "Scatter-gather",
        gloss:
          "Sends a query without the shard key to every shard (scatter) and merges the results (gather).",
      },
      {
        term: "Resharding",
        gloss:
          "Moving rows to other shards to match the new placement after the shard count changes.",
      },
      {
        term: "Consistent hashing",
        gloss:
          "Hashing that places nodes and keys on a ring so adding or removing a node moves only some of the keys.",
        slug: "consistent-hashing",
      },
      {
        term: "Logical shard",
        gloss:
          "A unit of keys fixed in a number larger than the physical databases and placed on them by a table.",
      },
    ],
    chapters: [
      {
        keyword: "Shard key",
        title: "Split databases by ranges of the shard key",
        scene: "range",
        body: [
          "One database server has finite storage, compute and network. Sharding spreads rows over several databases with the same schema, and the **shard key** decides which database holds each row. The easiest way is ranges: ids 1 to 50,000 on shard 0, the next 50,000 on shard 1, and so on. The Azure sharding pattern says the range strategy is easy to implement and answers range queries from one shard.",
          "This scene is a local run recorded on one machine. 200,000 users went into four PostgreSQL 17.12 containers in Docker by id range, 50,000 rows per shard. The next 20,000 users to sign up had ids from 200001, so all of them went to shard 3.",
        ],
        note: {
          kind: "limit",
          text: "Keys that keep growing, such as ids or timestamps, send every new write to the last shard. The MongoDB docs also say a monotonically increasing shard key makes that shard the write bottleneck. What if neighbouring keys were scattered on purpose?",
        },
      },
      {
        keyword: "Hash sharding",
        title: "Hash the shard key to spread rows evenly",
        scene: "hash",
        body: [
          "Picking the shard by a hash of the shard key scatters consecutive ids over the shards. This is **hash sharding**. Figma also routed by a hash of the shard key so auto-incrementing or timestamp-prefixed IDs would not pile up on one shard. The same 200,000 rows by hash of the id gave 49,606 to 50,398 rows per shard, and the 20,000 new users split 4,940 to 5,056 per shard.",
          "Hashing divides keys evenly, but not the writes of one key. With orders sharded by tenant and tenant t-1 placing 40% of them, shard 3, which holds t-1, got 22,026 of 40,000 orders (2.20 times the mean). That is a [hot partition](hot-partition).",
        ],
        note: {
          kind: "limit",
          text: "Hashing puts neighbouring keys on different shards. Figma and MongoDB both note that range scans on the shard key become less efficient. Which shard should answer a query without the shard key?",
        },
      },
      {
        keyword: "Scatter-gather",
        title: "Ask every shard when the query has no shard key",
        scene: "scatter",
        body: [
          "Without the shard key, the router does not know where the row is. Sending the same query to every shard and merging the results is **scatter-gather**. MongoDB says such queries do not scale linearly as shards are added, and at Figma, DBProxy does this work.",
          "Finding one user by id asked one shard, with a median of 0.363 ms; by email it asked four, 0.481 ms. The newest 20 orders of all fetched 20 rows from each shard, 80 in all, and kept 20. With shard 2 sleeping 20 ms (pg_sleep) before every query, the email lookup's median became 25.6 ms, while the id lookup kept a median of 2.0 ms and only its p95 rose to 27.2 ms. All shards and the client shared one host in a single run, so the times are this machine's. The tenant lookup, which never touches shard 2, also rose from a median of 0.393 ms to 1.8 ms. As the Azure sharding pattern says, even in parallel the slowest shard sets the latency.",
          "The same shows inside PostgreSQL. On a coordinator that joins postgres_fdw foreign tables as hash partitions, the id = 42 lookup was one Foreign Scan and the email lookup was four Async Foreign Scans under an Append.",
        ],
        note: {
          kind: "cost",
          text: "A query without the shard key becomes work for every shard and waits for the slowest one. So far there were always four shards. How many rows must move when one more is added?",
        },
      },
      {
        keyword: "Resharding",
        title: "Rows that move when shards are added",
        scene: "reshard",
        body: [
          "Placing rows again after the shard count changes is resharding. Changing hash mod 4 to hash mod 5 sent 159,980 of 200,000 rows (80.0%) to another shard, and copying them to the new shard and deleting them from the old took 771 ms. The Azure sharding pattern also says hash(key) mod N reassigns most keys when a shard is added or removed.",
          "**Consistent hashing** puts the shards on a hash ring, so a new shard takes only the keys on the arc before it. With 100 points per shard, only 40,140 rows (20.1%) moved, in 223 ms. In both cases rows per shard afterwards matched the new router.",
        ],
        note: {
          kind: "cost",
          text: "Fewer rows move, but finding which rows leave still means rehashing every row's key on every shard. This run read all 200,000 rows of the four shards too. What if a bigger unit than a row moved instead?",
        },
      },
      {
        keyword: "Logical shard",
        title: "Move logical shards as whole units",
        scene: "logical",
        body: [
          "Keys are split into a fixed number of **logical shards**, more than there are physical databases, and a table says which database holds which logical shard. Adding a database moves a few logical shards whole and changes only the table, with no rehashing of keys. Instagram keeps several thousand logical shards and Notion 480 on 32 databases, each logical shard a Postgres schema.",
          "64 logical shards started at 16 per database on four databases. Adding a fifth moved 12 logical shards to it, 37,756 rows (18.9%) in 224 ms. Notion chose 480 for the same reason: it is divisible by many numbers, so 32, 40 or 48 hosts all get an even share.",
          "What remains costly is a transaction across shards. The Azure sharding pattern says most sharded systems avoid distributed transactions, and Figma handles partial failures in product logic without atomic cross-shard transactions.",
        ],
      },
    ],
  },
};
