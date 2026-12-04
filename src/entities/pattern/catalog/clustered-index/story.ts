import type { Scenario } from "@/entities/pattern/catalog/clustered-index/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/clustered-index.tsv (guide.ts와 같은 주장만 씁니다)
// "innodb" 장면은 research/verify/clustered-index에서 mysql:8.4.13으로 기록한 실행이고, 나머지는 모델입니다.

/** A model scenario, or the recorded InnoDB run. */
export type StoryScene = Scenario | "innodb";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: StoryScene;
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
        term: "힙",
        gloss:
          "행을 정해진 순서 없이 넣은 대로 쌓는 테이블 저장 구조입니다. PostgreSQL 테이블 본체가 힙입니다.",
      },
      {
        term: "클러스터드 인덱스",
        gloss:
          "잎 페이지에 행 전체를 키 순서로 담는 인덱스입니다. InnoDB에서는 기본 키 인덱스가 테이블 자체입니다.",
      },
      {
        term: "보조 인덱스",
        gloss:
          "클러스터드 인덱스가 아닌 인덱스입니다. InnoDB 보조 인덱스 레코드는 자기 컬럼과 기본 키를 담습니다.",
      },
      {
        term: "페이지 분할",
        gloss: "꽉 찬 B-tree 페이지에 키가 들어올 때 페이지를 둘로 나누는 일입니다.",
      },
      {
        term: "GEN_CLUST_INDEX",
        gloss:
          "기본 키도, NOT NULL인 UNIQUE 인덱스도 없을 때 InnoDB가 6바이트 행 ID로 만드는 숨은 클러스터드 인덱스입니다.",
      },
      {
        term: "CLUSTER",
        gloss: "PostgreSQL 테이블을 지정한 인덱스 순서로 한 번 다시 쓰는 명령입니다.",
      },
      {
        term: "correlation",
        gloss:
          "pg_stats의 컬럼으로, 행의 물리 순서와 컬럼 값 순서가 얼마나 맞는지를 -1에서 1 사이로 나타냅니다.",
      },
    ],
    chapters: [
      {
        keyword: "힙",
        title: "넣은 순서대로 힙에 쌓기",
        scene: "heap-range",
        body: [
          "가장 단순한 저장 방식은 행을 넣은 순서대로 페이지에 쌓는 것입니다. PostgreSQL은 테이블 본체를 **힙**이라 부르고, 모든 인덱스를 힙과 따로 저장되는 보조 인덱스로 둡니다. 기본 키 인덱스 orders_pkey도 행이 있는 힙 위치를 가리킵니다.",
          "MySQL 실행을 그린 다섯째 장면을 빼면 장면은 실제 DB가 아니라 시뮬레이션 모델이고, 페이지 하나에 행 4개가 들어갑니다. 이 시뮬레이션에서 id 5, 6, 7을 찾으면 인덱스를 읽은 뒤 힙 3쪽을 하나씩 읽어 모두 4번 읽습니다. 실행 기록에서 id 5, 3, 1, 4, 2 순서로 넣은 행을 ORDER BY 없이 읽자 PostgreSQL 17.12는 넣은 순서대로 돌려줬고, 힙 위치는 (0,1)부터 (0,5)까지였습니다.",
        ],
        note: {
          kind: "limit",
          text: "키가 가까운 행도 넣은 시점이 다르면 다른 페이지에 놓입니다. 그렇다면 행 자체를 키 순서로 저장하면 어떨까요? 이 방식이 **클러스터드 인덱스**입니다.",
        },
      },
      {
        keyword: "클러스터드 인덱스",
        title: "행을 기본 키 순서로 잎에 두기",
        scene: "clustered-range",
        body: [
          "MySQL InnoDB는 기본 키 [B-tree](b-tree-index)를 **클러스터드 인덱스**로 쓰고, 그 잎 페이지에 행 데이터를 둡니다. 인덱스를 따라 내려가면 바로 행이 있는 페이지에 닿습니다. SQL Server 문서는 행이 한 순서로만 저장될 수 있으므로 클러스터드 인덱스는 테이블마다 하나뿐이라고 설명합니다.",
          "이 시뮬레이션에서 같은 행을 같은 순서로 넣어도 잎에는 id 순서로 놓입니다. id 5, 6, 7은 루트와 잎 1쪽, 모두 2번에 읽습니다. 실행 기록에서 MySQL 8.4.13 InnoDB는 같은 다섯 행을 Table scan으로 읽어 1, 2, 3, 4, 5 순서로 돌려줬습니다.",
        ],
        note: {
          kind: "cost",
          text: "행은 기본 키 순서로만 놓이므로, 다른 컬럼으로 찾으려면 인덱스를 따로 둬야 합니다. 그렇다면 그 인덱스는 행을 어떻게 가리킬까요?",
        },
      },
      {
        keyword: "보조 인덱스",
        title: "보조 인덱스에서 기본 키로 다시 찾기",
        scene: "secondary",
        body: [
          "InnoDB의 **보조 인덱스** 레코드는 자기 컬럼과 그 행의 기본 키 컬럼을 담습니다. 행을 읽으려면 이 기본 키 값으로 클러스터드 인덱스를 다시 찾습니다. SQL Server도 클러스터드 테이블의 보조 인덱스는 행 위치 대신 클러스터드 인덱스 키를 담습니다.",
          "이 시뮬레이션에서 고객 B의 amount를 읽으면 customer 인덱스를 읽고, id 4개마다 PRIMARY 루트와 잎을 읽어 모두 9번 읽습니다. SELECT id처럼 보조 인덱스 레코드만으로 답할 수 있으면 다시 찾지 않습니다. 이렇게 인덱스만으로 답하는 것을 [커버링 인덱스](covering-index)라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "기본 키가 모든 보조 인덱스 레코드에 들어가므로, 키가 길면 보조 인덱스가 모두 커집니다. MySQL 문서는 그래서 짧은 기본 키가 유리하다고 설명합니다. 키의 길이 말고 넣는 순서도 문제가 될까요?",
        },
      },
      {
        keyword: "페이지 분할",
        title: "뒤섞인 키로 잎이 나뉘기",
        scene: "insert",
        body: [
          "늘어나는 키는 늘 마지막 잎 끝에 붙습니다. 키가 뒤섞여 들어오면 꽉 찬 잎 가운데로 들어가 그 잎을 둘로 나누고, 이를 **페이지 분할**이라고 합니다. MySQL 문서는 순서대로 넣은 인덱스 페이지는 약 15/16이 차고, 무작위 순서로 넣으면 1/2에서 15/16 사이로 찬다고 설명합니다.",
          "이 시뮬레이션은 꽉 찬 잎을 반으로 나누고, 마지막 잎 끝을 넘는 키에는 새 잎을 엽니다. 이 시뮬레이션에서 id 12개를 뒤섞어 넣으면 잎 4개에 칸이 75%만 찹니다. 무작위 UUID 대신 앞자리가 늘어나는 키를 만드는 방법은 [시간순 ID](time-ordered-id)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "모델은 페이지에 행 4개만 담습니다. 그렇다면 실제 InnoDB에서는 다시 찾는 비용과 키의 길이, 넣는 순서가 얼마나 차이 날까요?",
        },
      },
      {
        keyword: "GEN_CLUST_INDEX",
        title: "MySQL 8.4 InnoDB에서 재기",
        scene: "innodb",
        body: [
          "이 장면은 mysql:8.4.13으로 기록한 실행입니다. 고객 2,000명이 100행씩 가진 행 20만 개에서 고객 1명의 행을 customer 인덱스로 읽자, SELECT id는 EXPLAIN에 Using index가 붙고 버퍼 풀 페이지 요청이 8번이었습니다. SELECT amount는 행마다 클러스터드 인덱스를 다시 찾아 408번이었습니다. 요청 수는 서버 전역 카운터 Innodb_buffer_pool_read_requests를 조회 앞뒤로 읽은 차이라 다른 작업이 섞이면 늘 수 있어, 자릿수 차이로 봅니다.",
          "같은 행을 기본 키만 바꿔 넣자 customer 인덱스 잎은 BIGINT 키에서 286쪽, CHAR(36) UUID 키에서 741쪽이었습니다. BIGINT 키를 오름차순으로 넣은 PRIMARY 잎은 1,853쪽, 뒤섞인 순서로 넣은 것은 2,255쪽이었습니다.",
          "기본 키가 없으면 InnoDB는 모든 키 컬럼이 NOT NULL인 첫 UNIQUE 인덱스를 클러스터드 인덱스로 쓰고, 그것도 없으면 6바이트 행 ID로 숨은 **GEN_CLUST_INDEX**를 만듭니다. 실행 기록의 information_schema.INNODB_INDEXES에서 기본 키와 NOT NULL UNIQUE 인덱스는 TYPE 3(클러스터드), GEN_CLUST_INDEX는 TYPE 1이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "PostgreSQL 테이블은 힙이라 이런 클러스터드 인덱스가 없습니다. 그렇다면 PostgreSQL에서 함께 읽는 행을 한곳에 모으려면 어떻게 할까요?",
        },
      },
      {
        keyword: "CLUSTER",
        title: "PostgreSQL CLUSTER로 한 번 정렬하기",
        scene: "cluster",
        body: [
          "PostgreSQL의 **CLUSTER**는 테이블을 지정한 인덱스 순서로 다시 씁니다. 문서는 이를 한 번만 하는 작업이라 하고, 이후 바뀌는 행은 그 순서를 따르지 않는다고 설명합니다. 다시 쓰는 동안 ACCESS EXCLUSIVE 잠금으로 읽기와 쓰기를 모두 막고, 테이블과 인덱스 크기를 합한 만큼 이상의 빈 디스크가 필요합니다. 이 시뮬레이션에서 고객 B의 행은 힙 2쪽에 흩어져 있다가 CLUSTER 뒤 1쪽에 모이고, 새 행 14가 끝 페이지에 붙어 다시 2쪽이 됩니다.",
          "실행 기록(postgres:17.12)에서 행 20만 개의 customer_id **correlation**은 0.0022였고, 고객 1명의 100행을 읽는 Bitmap Heap Scan은 102쪽을 읽었습니다. CLUSTER 뒤 correlation은 1.0, 같은 조회는 Index Scan으로 5쪽이었습니다. 새 행 2만 개를 넣고 2만 행을 고치자 correlation은 0.674, 같은 고객의 110행은 15쪽이 됐습니다. CLUSTER를 다시 하자 1.0과 5쪽으로 돌아왔습니다.",
        ],
        note: {
          kind: "cost",
          text: "정렬을 유지하려면 CLUSTER를 다시 해야 하고, 그동안 테이블을 쓸 수 없습니다. 문서는 fillfactor를 100% 아래로 두면 고친 행이 같은 페이지에 남아 순서가 덜 흐트러진다고 설명합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Heap",
        gloss:
          "A table storage structure where rows are stored in no particular order, as they arrive. A PostgreSQL table's main data area is a heap.",
      },
      {
        term: "Clustered index",
        gloss:
          "An index whose leaf pages hold the whole rows in key order. In InnoDB the primary key index is the table itself.",
      },
      {
        term: "Secondary index",
        gloss:
          "Any index other than the clustered index. An InnoDB secondary index record holds its own columns and the primary key.",
      },
      {
        term: "Page split",
        gloss: "Dividing a full B-tree page in two when a key arrives for it.",
      },
      {
        term: "GEN_CLUST_INDEX",
        gloss:
          "The hidden clustered index InnoDB builds on a 6-byte row ID when a table has neither a primary key nor a UNIQUE index on NOT NULL columns.",
      },
      {
        term: "CLUSTER",
        gloss: "The PostgreSQL command that rewrites a table once in the order of an index.",
      },
      {
        term: "correlation",
        gloss:
          "A pg_stats column, from -1 to 1, for how well the physical row order matches the order of a column's values.",
      },
    ],
    chapters: [
      {
        keyword: "Heap",
        title: "Pile rows into a heap as they arrive",
        scene: "heap-range",
        body: [
          "The simplest storage puts rows on pages in the order they are inserted. PostgreSQL calls a table's main data area the **heap**, and every index is a secondary index stored separately from it. Even the primary key index orders_pkey points at each row's place in the heap.",
          "Except for the fifth, which draws a MySQL run, the scenes are a simulation model, not a real database, and a page holds four rows. In this simulation finding ids 5, 6 and 7 reads the index, then three heap pages one by one, four reads in all. In the recorded run, five rows inserted with ids 5, 3, 1, 4, 2 and read with no ORDER BY came back from PostgreSQL 17.12 in insert order, at heap positions (0,1) to (0,5).",
        ],
        note: {
          kind: "limit",
          text: "Rows with nearby keys land on different pages when they arrive at different times. So what if the rows themselves were stored in key order? That is a **clustered index**.",
        },
      },
      {
        keyword: "Clustered index",
        title: "Keep rows in the leaves in primary key order",
        scene: "clustered-range",
        body: [
          "MySQL InnoDB uses the primary key [B-tree](b-tree-index) as the **clustered index** and keeps the row data in its leaf pages. The index search leads directly to the page that holds the row. The SQL Server docs explain that a table can have only one clustered index, because the rows can be stored in only one order.",
          "In this simulation the same rows inserted in the same order sit in the leaves by id. Ids 5, 6 and 7 take two reads: the root and one leaf. In the recorded run, MySQL 8.4.13 InnoDB read the same five rows with a Table scan and returned them as 1, 2, 3, 4, 5.",
        ],
        note: {
          kind: "cost",
          text: "Rows sit only in primary key order, so finding them by another column needs a separate index. So how does that index point at a row?",
        },
      },
      {
        keyword: "Secondary index",
        title: "Look the row up again by primary key",
        scene: "secondary",
        body: [
          "An InnoDB **secondary index** record holds its own columns and the row's primary key columns. To read the row, InnoDB searches the clustered index again with that primary key value. In SQL Server too, a secondary index on a clustered table holds the clustered index key instead of a row pointer.",
          "In this simulation reading customer B's amount reads the customer index, then the PRIMARY root and a leaf for each of four ids, nine reads in all. When the secondary index record alone answers, as for SELECT id, there is no second search. Answering from the index alone like this is a [covering index](covering-index).",
        ],
        note: {
          kind: "cost",
          text: "Every secondary index record carries the primary key, so a long key makes every secondary index larger. That is why the MySQL docs call a short primary key advantageous. Does the order keys arrive in matter too?",
        },
      },
      {
        keyword: "Page split",
        title: "Scrambled keys split leaves",
        scene: "insert",
        body: [
          "An increasing key always goes at the end of the last leaf. A scrambled key goes into the middle of a full leaf and divides it in two, a **page split**. The MySQL docs explain that index pages are about 15/16 full when records are inserted in sequential order, and from 1/2 to 15/16 full when inserted in random order.",
          "This simulation splits a full leaf in half, and starts a new leaf for a key past the end of the last one. In this simulation twelve ids inserted out of order leave four leaves 75% full. Making keys whose leading part increases, instead of random UUIDs, is covered under [time-ordered ID](time-ordered-id).",
        ],
        note: {
          kind: "limit",
          text: "The model puts only four rows on a page. So how large are the second lookup, the key width and the insert order on real InnoDB?",
        },
      },
      {
        keyword: "GEN_CLUST_INDEX",
        title: "Measure it on MySQL 8.4 InnoDB",
        scene: "innodb",
        body: [
          "This scene was recorded on mysql:8.4.13. With 200,000 rows, 100 for each of 2,000 customers, reading one customer's rows through the customer index took 8 buffer pool page requests for SELECT id, which EXPLAIN marked Using index. SELECT amount looked each row up again in the clustered index and took 408. The counts are differences of the server-wide Innodb_buffer_pool_read_requests counter read before and after each query, so other work can add to them; read them as orders of magnitude.",
          "Loading the same rows with only the primary key changed, the customer index had 286 leaf pages with a BIGINT key and 741 with a CHAR(36) UUID key. With BIGINT keys inserted ascending, PRIMARY had 1,853 leaf pages; inserted scrambled, 2,255.",
          "Without a primary key, InnoDB uses the first UNIQUE index whose key columns are all NOT NULL as the clustered index, and without that it builds a hidden **GEN_CLUST_INDEX** on a 6-byte row ID. In the run's information_schema.INNODB_INDEXES, the primary key and the NOT NULL UNIQUE index were TYPE 3 (clustered) and GEN_CLUST_INDEX was TYPE 1.",
        ],
        note: {
          kind: "limit",
          text: "A PostgreSQL table is a heap and has no such clustered index. So how do you keep rows that are read together in one place on PostgreSQL?",
        },
      },
      {
        keyword: "CLUSTER",
        title: "Sort once with PostgreSQL CLUSTER",
        scene: "cluster",
        body: [
          "PostgreSQL's **CLUSTER** rewrites a table in the order of an index. The docs call it a one-time operation: later changes to the table are not clustered. While it runs, an ACCESS EXCLUSIVE lock blocks both reads and writes, and it needs free disk space at least equal to the table and index sizes. In this simulation customer B's rows are spread over two heap pages, sit on one after CLUSTER, and new row 14 goes to the last page, making two again.",
          "In the recorded run on postgres:17.12, customer_id had a **correlation** of 0.0022 over 200,000 rows, and a Bitmap Heap Scan for one customer's 100 rows read 102 pages. After CLUSTER, correlation was 1.0 and the same query was an Index Scan over 5 pages. After inserting 20,000 rows and updating 20,000, correlation was 0.674 and the customer's 110 rows took 15 pages. Running CLUSTER again brought back 1.0 and 5 pages.",
        ],
        note: {
          kind: "cost",
          text: "Keeping the order means running CLUSTER again, and the table can't be used meanwhile. The docs explain that a fillfactor below 100% keeps updated rows on the same page when there is room, which helps preserve the order.",
        },
      },
    ],
  },
};
