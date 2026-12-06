import type { SceneId } from "@/entities/pattern/catalog/batching/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/batching.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/batching에서 한 머신으로 기록한 로컬 실행입니다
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
        term: "왕복",
        gloss:
          "클라이언트가 문장을 보내고 서버의 응답을 받을 때까지 네트워크를 오가는 한 번입니다.",
      },
      {
        term: "자동 커밋",
        gloss: "BEGIN 없이 보낸 문장을 그 문장 하나짜리 트랜잭션으로 바로 커밋하는 동작입니다.",
      },
      {
        term: "여러 행 INSERT",
        gloss: "INSERT 한 문장의 VALUES에 행을 여러 개 적어 한 번에 넣는 문법입니다.",
      },
      {
        term: "COPY",
        gloss:
          "PostgreSQL에서 많은 행을 명령 하나로 싣는 명령입니다. INSERT보다 덜 유연하지만 부담이 훨씬 적습니다.",
      },
      {
        term: "DataLoader",
        gloss:
          "한 실행 프레임 안의 개별 load를 모아 배치 함수 한 번으로 보내는 JavaScript 라이브러리입니다.",
      },
      {
        term: "배치 창",
        gloss: "배치의 첫 요청이 다른 요청을 기다리는 최대 시간입니다. 크기 상한과 함께 정합니다.",
      },
    ],
    chapters: [
      {
        keyword: "왕복",
        title: "한 행씩 보내고 커밋하기",
        scene: "rowAutocommit",
        body: [
          "가장 단순한 코드는 행마다 INSERT를 보내고 응답을 기다립니다. 문장마다 클라이언트와 서버 사이를 한 번 오가는 **왕복**이 들고, BEGIN이 없으면 문장마다 커밋도 합니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Docker의 PostgreSQL 17.12(기본 설정)에 호스트의 Node 클라이언트가 5000행을 넣었습니다. SELECT 1의 왕복은 약 0.6ms였습니다.",
          "행마다 INSERT를 보내자 문장 5000개, 커밋 5000번이 들었고 4.8초가 걸렸습니다. 같은 동안 서버 전체의 WAL 동기화(pg_stat_wal의 wal_sync)는 5000번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "행마다 커밋을 기다리는 시간이 쌓입니다. 커밋만 한 번으로 줄이면 얼마나 빨라질까요?",
        },
      },
      {
        keyword: "자동 커밋",
        title: "트랜잭션 하나로 묶기",
        scene: "rowTx",
        body: [
          "BEGIN 없이 보낸 문장은 **자동 커밋**으로 하나씩 커밋됩니다. PostgreSQL 문서는 INSERT를 여러 번 할 때 자동 커밋을 끄고 끝에 한 번만 커밋하라고 권합니다. 행마다 커밋하면 행마다 할 일이 많고, 한 트랜잭션이면 도중에 실패할 때 앞의 행도 함께 되돌아가 반만 실린 데이터가 남지 않습니다.",
          "같은 5000행을 BEGIN과 COMMIT 사이에 넣자 2.9초가 걸렸습니다. 같은 동안 서버 전체의 WAL 동기화는 16번이었습니다.",
          "문장 수는 그대로 5002개입니다. 프록시를 거쳐 왕복을 늘린 실행(측정한 p50 4.3에서 5.0ms)에서는 행마다 커밋이 24.5초, 한 트랜잭션이 21.2초로 차이가 작아졌습니다. 시간 대부분이 왕복에 들었습니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋을 줄여도 왕복은 행 수만큼 남습니다. 한 번의 왕복에 여러 행을 실으면 어떨까요?",
        },
      },
      {
        keyword: "여러 행 INSERT",
        title: "한 문장에 여러 행 담기",
        scene: "multi",
        body: [
          "PostgreSQL의 INSERT는 VALUES에 행을 여러 개 받습니다. **여러 행 INSERT**로 100행씩 묶자 문장이 50개로 줄었습니다.",
          "같은 5000행이 121ms에 들어갔습니다. 왕복을 늘린 실행에서도 273ms였습니다. 행마다 보낸 실행보다 문장 수가 1/100이 됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "한 문장은 함께 성공하거나 함께 실패합니다. 4000번째 행에 잘못된 값을 넣은 실행에서는 그 행이 든 문장의 100행이 모두 빠져 4900행만 들어갔습니다. 행을 모두 명령 하나로 보내면 더 빨라질까요?",
        },
      },
      {
        keyword: "COPY",
        title: "명령 하나로 모두 싣기",
        scene: "copy",
        body: [
          "PostgreSQL 문서는 많은 행을 실을 때 INSERT 여러 번 대신 **COPY** 한 번을 쓰라고 권합니다. COPY는 INSERT보다 덜 유연하지만 대량 적재의 부담이 훨씬 적고, 명령 하나라서 자동 커밋을 끌 필요도 없습니다. 문서는 INSERT를 한 트랜잭션에 모으고 PREPARE를 써도 COPY가 거의 항상 빠르다고 적습니다.",
          "같은 5000행을 COPY 한 번으로 보내자 19ms가 걸렸습니다. 왕복을 늘린 실행에서는 37ms였습니다.",
        ],
        note: {
          kind: "cost",
          text: "COPY는 기본적으로 오류가 나면 실패합니다. 잘못된 행 하나가 든 COPY는 0행을 남겼습니다. PostgreSQL 17의 ON_ERROR ignore를 주자 그 행만 버리고 4999행이 들어갔습니다. 여기까지는 한 프로그램이 행을 모두 들고 있을 때입니다. 요청마다 키가 하나씩 따로 들어오면 어떻게 모을까요?",
        },
      },
      {
        keyword: "DataLoader",
        title: "한 실행 프레임의 조회 모으기",
        scene: "nPlusOne",
        body: [
          "목록을 그린 뒤 항목마다 쿼리를 하나씩 더 보내는 [N+1 쿼리](n-plus-one)는 왕복이 항목 수만큼 듭니다. **DataLoader**는 한 실행 프레임 안의 개별 load를 모아 배치 함수 한 번으로 보냅니다. 배치 함수는 키 배열과 같은 길이, 같은 순서의 값 배열을 돌려줘야 합니다.",
          "이 장면부터는 같은 프록시를 거쳐 연결 하나로 id를 조회했습니다(측정한 왕복 p50 2.9에서 4.1ms). 한 루프에서 load 100개를 부르자, 조회마다 쿼리를 보내면 쿼리 100개가 한 연결에 줄을 서 417ms가 걸렸습니다. 이 페이지의 __Batcher__를 거치자 IN 조건 쿼리 1개로 6.6ms가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 프레임에서 부른 load만 모입니다. 1ms마다 따로 들어온 조회 1000개를 maxWaitMs 0으로 보내자 쿼리가 1000개 그대로였습니다. 서로 다른 요청의 조회는 어떻게 만나게 할까요?",
        },
      },
      {
        keyword: "배치 창",
        title: "잠깐 기다려 모으기",
        scene: "window",
        body: [
          "**배치 창**은 배치의 첫 요청이 다른 요청을 기다리는 시간입니다. 크기 상한을 함께 둬 창이 끝나기 전이라도 배치가 차면 보냅니다. Kafka 프로듀서의 linger.ms와 batch.size가 이 두 값이고, linger.ms의 기본값은 Kafka 4.0에서 0에서 5ms로 바뀌었습니다.",
          "1ms마다 들어온 조회 1000개를 maxBatchSize 100으로 보냈습니다. 배칭이 없으면 쿼리 1000개가 연결 하나에 줄을 서 p50 지연이 1.5초였습니다. 이 값은 연결 하나에서 잰 것이라 연결 풀에는 그대로 옮길 수 없습니다. maxWaitMs 2에서는 쿼리 316개에 p50 202ms, maxWaitMs 10에서는 쿼리 87개에 p50 11ms였습니다.",
          "창은 요청이 드물 때 지연만 더합니다. 20ms마다 하나씩 온 조회 100개는 배칭 없이 p50 4.8ms였고, maxWaitMs 10에서는 배치 크기가 1인 채로 p50이 17ms였습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Round trip",
        gloss:
          "One trip across the network from sending a statement to receiving the server's answer.",
      },
      {
        term: "Autocommit",
        gloss: "A statement sent without BEGIN is committed at once as its own transaction.",
      },
      {
        term: "Multi-row INSERT",
        gloss: "One INSERT whose VALUES list holds several rows, loaded at once.",
      },
      {
        term: "COPY",
        gloss:
          "The PostgreSQL command that loads many rows in one command; less flexible than INSERT, with far less overhead.",
      },
      {
        term: "DataLoader",
        gloss:
          "The JavaScript library that coalesces individual loads within a single frame of execution into one call of a batch function.",
      },
      {
        term: "Batch window",
        gloss:
          "The longest time the first request of a batch waits for others, set together with a size limit.",
      },
    ],
    chapters: [
      {
        keyword: "Round trip",
        title: "Send and commit one row at a time",
        scene: "rowAutocommit",
        body: [
          "The simplest code sends an INSERT per row and waits for the answer. Each statement costs one **round trip** between client and server, and without BEGIN each one also commits.",
          "This scene is a local run recorded on one machine: a Node client on the host loaded 5000 rows into PostgreSQL 17.12 (default settings) in Docker. A SELECT 1 round trip took about 0.6 ms.",
          "An INSERT per row took 5000 statements and 5000 commits, and 4.8 s. Meanwhile the server-wide WAL sync count (wal_sync in pg_stat_wal) went up by 5000.",
        ],
        note: {
          kind: "limit",
          text: "Waiting for a commit on every row adds up. How much faster is it with a single commit?",
        },
      },
      {
        keyword: "Autocommit",
        title: "Wrap the rows in one transaction",
        scene: "rowTx",
        body: [
          "A statement sent without BEGIN is committed on its own under **autocommit**. The PostgreSQL docs say to turn autocommit off for many INSERTs and commit once at the end. Committing each row separately makes PostgreSQL do a lot of work for every row, and in one transaction a failure rolls back the earlier rows too, so no partially loaded data is left.",
          "The same 5000 rows between BEGIN and COMMIT took 2.9 s. Meanwhile the server-wide WAL sync count went up by 16.",
          "The statement count stays at 5002. In runs where a proxy lengthened the round trip (measured p50 4.3 to 5.0 ms), a commit per row took 24.5 s and one transaction 21.2 s, a much smaller gap. Most of the time went into round trips.",
        ],
        note: {
          kind: "limit",
          text: "Fewer commits still leave one round trip per row. What if one round trip carried many rows?",
        },
      },
      {
        keyword: "Multi-row INSERT",
        title: "Put many rows in one statement",
        scene: "multi",
        body: [
          "A PostgreSQL INSERT takes several rows in its VALUES list. A **multi-row INSERT** of 100 rows each cut the statements to 50.",
          "The same 5000 rows went in in 121 ms, and in 273 ms with the longer round trip. That is 1/100 of the statements of the row-per-statement runs.",
        ],
        note: {
          kind: "cost",
          text: "A statement succeeds or fails as a whole. In a run with a bad value in row 4000, all 100 rows of that statement were lost and 4900 rows went in. Would sending every row in one command be faster still?",
        },
      },
      {
        keyword: "COPY",
        title: "Load everything in one command",
        scene: "copy",
        body: [
          "The PostgreSQL docs say to load many rows with one **COPY** instead of a series of INSERTs. COPY is less flexible than INSERT but has far less overhead for large loads, and as a single command it needs no change to autocommit. The docs add that COPY is almost always faster than INSERT, even with PREPARE and the inserts batched into one transaction.",
          "The same 5000 rows in one COPY took 19 ms, and 37 ms with the longer round trip.",
        ],
        note: {
          kind: "cost",
          text: "By default COPY fails on an error. A COPY with one bad row left 0 rows. With PostgreSQL 17's ON_ERROR ignore it discarded that row alone and loaded 4999. So far one program held all the rows. How do you gather keys that arrive one per request?",
        },
      },
      {
        keyword: "DataLoader",
        title: "Gather the loads of one frame",
        scene: "nPlusOne",
        body: [
          "An [N+1 query](n-plus-one), one more query per item after loading a list, costs as many round trips as there are items. **DataLoader** coalesces the individual loads within a single frame of execution into one call of a batch function. The batch function must return an array of values the same length and in the same order as the keys.",
          "From this scene on, reads by id went through the same proxy over one connection (measured round trip p50 2.9 to 4.1 ms). A loop calling load 100 times took 417 ms with a query per load, 100 queries queued on one connection. Through this page's __Batcher__ it was one IN query in 6.6 ms.",
        ],
        note: {
          kind: "limit",
          text: "Only loads called in the same frame meet. 1000 loads arriving one per ms with maxWaitMs 0 still made 1000 queries. How do loads from different requests meet?",
        },
      },
      {
        keyword: "Batch window",
        title: "Wait a little to gather",
        scene: "window",
        body: [
          "A **batch window** is how long the first request of a batch waits for others. A size limit goes with it, so a full batch goes out before the window ends. In a Kafka producer these are linger.ms and batch.size, and the linger.ms default changed from 0 to 5 ms in Kafka 4.0.",
          "1000 loads arriving one per ms went out with maxBatchSize 100. Without batching, 1000 queries queued on the one connection and the p50 latency was 1.5 s. That figure is for one connection and does not carry over to a pool. With maxWaitMs 2 it was 316 queries and a p50 of 202 ms; with maxWaitMs 10, 87 queries and a p50 of 11 ms.",
          "When requests are rare, the window only adds latency. 100 loads arriving every 20 ms had a p50 of 4.8 ms without batching, and 17 ms with maxWaitMs 10, every batch holding one key.",
        ],
      },
    ],
  },
};
