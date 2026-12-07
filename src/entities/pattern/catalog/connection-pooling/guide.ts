import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/connection-pooling.tsv
// 수치는 research/verify/connection-pooling에서 한 머신으로 기록한 로컬 실행입니다
// (Docker의 postgres:17.12 기본 설정, 같은 이미지의 PgBouncer 1.26, 호스트의 Node 24 클라이언트).
export const guide: PatternGuide = {
  whenToUse: [
    "연결을 여는 시간이 쿼리보다 길 때. PostgreSQL은 연결마다 백엔드 프로세스를 새로 띄웁니다. 기록한 실행의 로그인은 PostgreSQL 17의 기본 비밀번호 방식인 SCRAM-SHA-256 인증을 거쳤습니다. 기록한 로컬 실행에서 연결 열기는 p50 2.9ms, SELECT 1은 p50 0.4ms였고, 요청 200개는 요청마다 연결하면 969ms, 풀로는 91ms였습니다.",
    "DB까지 왕복이 길 때. 연결을 여는 동안 왕복이 여러 번 오갑니다. 기록한 로컬 실행에서 왕복을 약 3~4ms로 늘리자 연결 열기가 p50 16ms가 됐고, 요청 200개는 요청마다 연결하면 4.4초, 풀로는 962ms였습니다.",
    "요청이 몰려도 DB 연결 수를 묶어 두고 싶을 때. 풀은 max로 연결 수의 상한을 정합니다. 기록한 로컬 실행에서 워커 50개가 요청 2000개를 보내자, 요청마다 연결하면 백엔드가 최대 33개까지 늘었고 풀(max 10)은 백엔드 10개로 끝냈습니다.",
  ],
  whenNotToUse: [
    "연결을 한 번만 쓰고 끝나는 프로세스. 풀은 다음 요청이 같은 연결을 다시 쓸 때만 이득입니다. 이 페이지의 Pool도 첫 요청에서는 연결을 엽니다. 기록한 로컬 실행에서 풀의 첫 요청은 10.7ms, 그다음 요청은 1ms 안팎이었습니다.",
    "세션 상태에 기대는 코드가 트랜잭션 풀링을 거칠 때. PgBouncer 문서는 트랜잭션 풀링에서 SET/RESET, LISTEN, SQL PREPARE, 세션 advisory lock을 쓸 수 없다고 적습니다. 기록한 로컬 실행에서 한 클라이언트가 PgBouncer를 거쳐 SET한 값을 다른 클라이언트가 같은 서버 프로세스에서 읽었습니다.",
    "풀을 키워 DB 포화를 풀려 할 때. 연결을 늘려도 DB 서버의 CPU 코어와 디스크는 그대로입니다. HikariCP 위키는 커넥션을 기다리는 스레드가 늘 있는 작은 풀을 권하고, Oracle 시연에서 연결을 2048개에서 96개로 줄이자 응답 시간이 약 100ms에서 약 2ms로 줄었다고 소개합니다.",
  ],
  cases: [
    {
      title: "Amazon RDS Proxy",
      scenario:
        "애플리케이션과 RDS DB 사이에서 연결 풀을 두고 연결을 다시 씁니다. 연결을 새로 열 때마다 드는 메모리와 CPU 부담을 피하고, DB 연결 수를 정해 둡니다. 풀에서 바로 내줄 수 없는 연결은 줄 세우거나 늦추고, 정한 한도를 넘으면 거절합니다.",
      sourceLabel: "Amazon RDS User Guide: Amazon RDS Proxy",
      sourceUrl: "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html",
    },
    {
      title: "GitLab과 PgBouncer",
      scenario:
        "GitLab은 PgBouncer를 트랜잭션 풀링 모드로 돌리도록 요구합니다. Rails에서 PgBouncer로 오는 연결(max_client_conn, 기본 2048)과 PgBouncer에서 DB로 가는 연결(default_pool_size, 기본 100)을 따로 정합니다.",
      sourceLabel: "GitLab Docs: Working with the bundled PgBouncer service",
      sourceUrl: "https://docs.gitlab.com/administration/postgresql/pgbouncer/",
    },
    {
      title: "Heroku Postgres 연결 풀링",
      scenario:
        "PgBouncer의 트랜잭션 풀링 모드로 앱 연결을 받습니다. 앱은 풀러에 동시 연결 10,000개까지 열 수 있고, 풀러는 DB 플랜 연결 한도의 75%까지만 DB에 엽니다. SQL PREPARE와 advisory lock은 이 경로에서 쓸 수 없습니다.",
      sourceLabel: "Heroku Dev Center: Postgres Connection Pooling",
      sourceUrl: "https://devcenter.heroku.com/articles/postgres-connection-pooling",
    },
    {
      title: "node-postgres pg.Pool",
      scenario:
        "Node 앱이 클라이언트를 빌려 쿼리하고 돌려줍니다. 문서는 새 클라이언트 연결의 핸드셰이크가 20~30ms 걸릴 수 있다고 설명합니다. 풀이 가득 차 모든 클라이언트를 빌려 갔으면 요청은 FIFO 큐에서 기다리고, max 기본값은 10입니다.",
      sourceLabel: "node-postgres docs: Pooling, pg.Pool",
      sourceUrl: "https://node-postgres.com/apis/pool",
    },
  ],
  alternatives: [
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "풀이 바닥났을 때의 장애입니다. 느린 쿼리나 돌려주지 않은 연결이 풀을 다 쥐면 다른 요청이 연결을 기다리다 늦어지거나 실패합니다.",
    },
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "풀에서 연결을 기다리는 시간에 상한을 둡니다. 상한이 없으면 풀이 바닥났을 때 요청이 끝없이 쌓입니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason:
        "용도나 의존 대상마다 풀을 나눕니다. HikariCP 위키는 긴 작업과 아주 짧은 트랜잭션이 섞인 시스템에서 풀을 둘 두는 방법이 잘 맞을 수 있다고 적습니다.",
    },
    {
      name: "HTTP 연결 재사용",
      slug: "http-keep-alive",
      reason:
        "HTTP 클라이언트도 같은 원리로 연결을 다시 씁니다. HTTP/1.1은 기본으로 지속 연결을 써서 연결 하나로 요청과 응답을 여러 번 주고받습니다.",
    },
  ],
};
