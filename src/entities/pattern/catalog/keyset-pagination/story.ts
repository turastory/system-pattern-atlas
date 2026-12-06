import type { SceneId } from "@/entities/pattern/catalog/keyset-pagination/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/keyset-pagination.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/keyset-pagination에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정, 호스트의 Node 24 클라이언트).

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
        term: "OFFSET",
        gloss:
          "정렬한 결과에서 앞의 n행을 건너뛰는 SQL 절입니다. 건너뛴 행도 서버가 읽고 버립니다.",
      },
      {
        term: "페이지 밀림",
        gloss:
          "페이지를 읽는 사이에 행이 추가되거나 지워져, 위치로 센 다음 페이지가 행을 중복하거나 빠뜨리는 현상입니다.",
      },
      {
        term: "행 값 비교",
        gloss: "(created_at, id) < ($1, $2)처럼 여러 컬럼을 왼쪽부터 차례로 비교하는 조건입니다.",
      },
      {
        term: "타이브레이커",
        gloss: "정렬 키가 같은 행의 순서를 정하려고 정렬 끝에 더하는 id 같은 고유 컬럼입니다.",
      },
      {
        term: "복합 인덱스",
        gloss: "여러 컬럼을 정한 순서로 묶어 정렬해 둔 인덱스입니다.",
        slug: "composite-index-order",
      },
    ],
    chapters: [
      {
        keyword: "OFFSET",
        title: "OFFSET으로 페이지 건너뛰기",
        scene: "offset",
        body: [
          "가장 쉬운 방법은 페이지 번호를 **OFFSET**으로 바꾸는 것입니다. ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET (20 × 페이지 번호)로 원하는 페이지를 읽습니다. PostgreSQL 문서는 건너뛴 행도 서버 안에서 계산해야 해서 큰 OFFSET은 비효율적일 수 있다고 설명합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12(기본 설정)에 events 100만 행과 (created_at, id) 인덱스를 두고 20행씩 읽었습니다. 첫 페이지는 20행을 읽어 0.015ms였고, 50만 행 뒤는 500,020행을 읽어 91ms, 마지막 페이지는 100만 행을 읽어 202ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "깊은 페이지일수록 버리는 행이 늘어납니다. 사용자가 페이지를 넘기는 사이에 행이 바뀌면 OFFSET은 어떤 행을 돌려줄까요?",
        },
      },
      {
        keyword: "페이지 밀림",
        title: "페이지 사이에 바뀐 행으로 생기는 중복과 누락",
        scene: "drift",
        body: [
          "OFFSET은 요청마다 위치를 처음부터 다시 셉니다. 1페이지를 읽은 뒤 맨 앞에 새 행이 들어오면 모든 행이 뒤로 밀리고, 행이 지워지면 앞으로 당겨집니다. 이것이 **페이지 밀림**입니다.",
          "1페이지 20행을 읽은 뒤 새 행 5개를 넣자, OFFSET 20인 2페이지의 첫 5행이 1페이지에서 본 행이었습니다. 1페이지의 5행을 지운 경우에는 2페이지가 5행 뒤에서 시작해, 그 사이 5행이 어느 페이지에도 나오지 않았습니다. Slack도 쓰기가 많으면 페이지 창이 결과를 건너뛰거나 중복해 돌려줄 수 있다고 적었습니다.",
        ],
        note: {
          kind: "limit",
          text: "위치로 세는 한 이 문제는 남습니다. 위치 대신 마지막으로 본 행을 기준으로 다음 페이지를 읽으면 어떨까요?",
        },
      },
      {
        keyword: "행 값 비교",
        title: "마지막으로 본 키 다음부터 읽기",
        scene: "keyset",
        body: [
          "키셋 페이지네이션은 앞 페이지의 마지막 행 값을 WHERE에 넣습니다. WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20처럼 씁니다. PostgreSQL의 **행 값 비교**는 원소를 왼쪽부터 비교해, 처음으로 다른 쌍에서 결과를 정합니다.",
          "같은 위치의 페이지를 키셋으로 읽자 깊이와 상관없이 20행을 읽었습니다. 50만 행 뒤도, 마지막 페이지도 0.013ms였고, 돌려준 행은 OFFSET과 같았습니다. 페이지 사이에 행을 넣거나 지워도 중복과 누락이 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "커서가 가리키는 위치가 하나로 정해져야 합니다. 같은 created_at을 가진 행이 여럿이면 어디서 끊어야 할까요?",
        },
      },
      {
        keyword: "타이브레이커",
        title: "같은 시각의 행을 id로 가르기",
        scene: "tiebreak",
        body: [
          "정렬 키가 겹치면 마지막 행의 바로 다음을 가리킬 수 없습니다. id 같은 고유 컬럼을 정렬 끝에 더해 순서를 하나로 정하는데, 이 컬럼이 **타이브레이커**입니다. GitLab의 키셋 라이브러리는 정렬 컬럼이 유일하지 않으면 기본 키를 더하고, Shopify는 정렬 값만 쓰면 행을 건너뛸 수 있다고 적었습니다.",
          "이 표는 1초에 3행씩 같은 created_at을 가집니다. WHERE created_at < $1만으로 50페이지(1,000행)를 넘기자, 50페이지를 통틀어 페이지 경계에 걸린 같은 시각의 행 48개가 빠졌습니다. (created_at, id)로 넘기면 빠진 행이 없었습니다.",
        ],
        note: {
          kind: "cost",
          text: "타이브레이커까지 정렬에 넣으면 인덱스도 그 순서를 따라야 합니다. 인덱스가 맞지 않으면 키셋 조회는 얼마나 읽을까요?",
        },
      },
      {
        keyword: "복합 인덱스",
        title: "정렬과 같은 순서의 인덱스 두기",
        scene: "index",
        body: [
          "키셋이 20행만 읽는 것은 (created_at, id) **복합 인덱스**에서 커서 다음 위치를 찾아 이어 읽기 때문입니다. PostgreSQL 문서는 ORDER BY와 맞는 인덱스가 있으면 LIMIT n의 첫 n행을 나머지를 읽지 않고 꺼내고, 인덱스를 거꾸로 읽어 DESC 정렬도 낸다고 설명합니다. 정렬된 출력을 내는 인덱스는 [B-트리 인덱스](b-tree-index)뿐입니다.",
          "50만 행 뒤 페이지를 키셋으로 읽었습니다. 인덱스가 없으면 Parallel Seq Scan으로 표 전체를 읽고 정렬해 버퍼 33,256개와 62ms가 들었습니다. (created_at) 인덱스만 있으면 Incremental Sort가 붙어 버퍼 9개와 0.018ms, (created_at, id) 인덱스는 버퍼 5개와 0.013ms였습니다. 이 표는 같은 초에 행이 3개뿐이라 (created_at) 인덱스와의 차이가 작았습니다.",
          "키셋은 임의 페이지로 건너뛸 수 없고, 클라이언트가 커서를 들고 다녀야 합니다. Slack은 커서를 base64로 감싼 불투명한 next_cursor로 주고, Stripe는 객체 id를 starting_after로 받습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "OFFSET",
        gloss:
          "The SQL clause that skips the first n rows of a sorted result. The server still reads the skipped rows and throws them away.",
      },
      {
        term: "Page drift",
        gloss:
          "Rows inserted or deleted between page reads make the next page counted by position repeat or miss rows.",
      },
      {
        term: "Row value comparison",
        gloss:
          "A condition such as (created_at, id) < ($1, $2) that compares several columns left to right.",
      },
      {
        term: "Tiebreaker",
        gloss:
          "A unique column such as id added at the end of the sort to order rows whose sort keys are equal.",
      },
      {
        term: "Composite index",
        gloss: "An index that keeps several columns sorted together in a fixed order.",
        slug: "composite-index-order",
      },
    ],
    chapters: [
      {
        keyword: "OFFSET",
        title: "Skip to a page with OFFSET",
        scene: "offset",
        body: [
          "The easiest way is to turn the page number into an **OFFSET**: ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET (20 × page number). The PostgreSQL docs say the rows skipped by OFFSET still have to be computed inside the server, so a large OFFSET might be inefficient.",
          "This scene is a local run recorded on one machine. PostgreSQL 17.12 in Docker (default settings) held 1,000,000 events with an index on (created_at, id), read 20 rows at a time. The first page read 20 rows in 0.015 ms, the page after 500,000 rows read 500,020 rows in 91 ms, and the last page read 1,000,000 rows in 202 ms.",
        ],
        note: {
          kind: "limit",
          text: "The deeper the page, the more rows are thrown away. And if rows change while the user turns pages, which rows does OFFSET return?",
        },
      },
      {
        keyword: "Page drift",
        title: "Duplicates and gaps from rows that changed between pages",
        scene: "drift",
        body: [
          "OFFSET counts the position from the start on every request. When a new row lands at the front after page 1, every row moves back; when a row is deleted, every row moves up. This is **page drift**.",
          "After reading page 1 (20 rows) and inserting five new rows, the first five rows of page 2 at OFFSET 20 were rows already seen on page 1. When five rows of page 1 were deleted instead, page 2 started five rows later, and the five rows in between appeared on neither page. Slack also wrote that under high write volume the page window can skip or return duplicate results.",
        ],
        note: {
          kind: "limit",
          text: "As long as pages are counted by position, the problem stays. What if the next page started from the last row seen instead?",
        },
      },
      {
        keyword: "Row value comparison",
        title: "Read on from the last key seen",
        scene: "keyset",
        body: [
          "Keyset pagination puts the last row of the previous page into the WHERE clause: WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20. A PostgreSQL **row value comparison** compares elements left to right and the first unequal pair decides the result.",
          "Reading the same pages with a cursor read 20 rows at every depth. The page after 500,000 rows and the last page both took 0.013 ms, and the rows matched OFFSET's. Inserting or deleting rows between pages caused no duplicates and no gaps.",
        ],
        note: {
          kind: "cost",
          text: "The cursor must point at exactly one place. If several rows share a created_at, where does the page end?",
        },
      },
      {
        keyword: "Tiebreaker",
        title: "Split rows of the same second by id",
        scene: "tiebreak",
        body: [
          "With equal sort keys, the row right after the last one cannot be pinned down. A unique column such as id at the end of the sort makes the order unique; that column is the **tiebreaker**. GitLab's keyset library adds the primary key when the order columns are not distinct, and Shopify wrote that a non-unique sort value alone can skip records.",
          "This table has three rows per second of created_at. Paging 50 pages (1,000 rows) with WHERE created_at < $1 alone missed 48 rows in total, rows of the same second that straddled page boundaries. Paging with (created_at, id) missed none.",
        ],
        note: {
          kind: "cost",
          text: "Once the tiebreaker is part of the sort, the index has to follow that order too. How much does a keyset query read when it doesn't?",
        },
      },
      {
        keyword: "Composite index",
        title: "Keep an index in the sort order",
        scene: "index",
        body: [
          "Keyset reads only 20 rows because it finds the place after the cursor in the (created_at, id) **composite index** and reads on from there. The PostgreSQL docs say that with an index matching ORDER BY, the first n rows of LIMIT n come straight out without scanning the rest, and that scanning the index backward gives DESC order. Only a [B-tree index](b-tree-index) produces sorted output.",
          "The page after 500,000 rows was read with a cursor. Without an index, a Parallel Seq Scan read and sorted the whole table, taking 33,256 buffers and 62 ms. With an index on (created_at) only, an Incremental Sort was added, taking 9 buffers and 0.018 ms; the (created_at, id) index took 5 buffers and 0.013 ms. With only three rows per second, the gap to the (created_at) index was small here.",
          "Keyset cannot jump to an arbitrary page, and the client has to carry the cursor. Slack hands out an opaque next_cursor wrapped in base64, and Stripe takes an object ID as starting_after.",
        ],
      },
    ],
  },
};
