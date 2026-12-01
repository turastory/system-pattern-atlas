import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/connection-pool-exhaustion.tsv
// 실측: research/verify/connection-pool-exhaustion/results.tsv (HikariCP 7.1.0, PostgreSQL 17.12)
export const guide: PatternGuide = {
  whenToUse: [
    "쿼리는 빠른데 응답이 느려집니다. 커넥션을 기다린 시간이 응답 지연에 더해진 것입니다. HikariCP는 풀이 maximumPoolSize(기본 10)에 이르고 유휴 커넥션이 없으면 getConnection()을 connectionTimeout(기본 30000ms)까지 기다리게 합니다. 이 시뮬레이션에서 /reports 쿼리가 8초로 느려지자, 쿼리가 20ms인 /orders의 평균 지연이 약 4초가 됩니다.",
    "커넥션을 얻지 못했다는 오류가 납니다. HikariCP는 connectionTimeout을 넘기면 SQLTransientConnectionException을 던지고 메시지에 풀 상태를 적습니다. 실측에서 maximumPoolSize=2, connectionTimeout=1000일 때 메시지에는 풀 이름 뒤에 'Connection is not available, request timed out after 1001ms (total=2, active=2, idle=0, waiting=0)'가 찍혔습니다. active가 total과 같으면 풀이 바닥난 것입니다.",
    "DB는 한가한데 풀에 남은 커넥션이 없습니다. 닫지 않은 커넥션은 PostgreSQL에서 idle 세션으로 보이지만, 풀은 빌려준 것으로 셉니다. 실측에서 커넥션 2개를 닫지 않자 pg_stat_activity는 두 세션을 모두 idle로 보였고, 다음 요청은 1000ms 뒤 실패했습니다.",
    "DB가 새 연결을 거절합니다. 인스턴스마다 풀이 따로 있으므로 인스턴스 수와 maximumPoolSize의 곱이 서버 한도를 넘으면 연결부터 실패합니다. PostgreSQL max_connections 기본값은 보통 100이고, 그중 superuser_reserved_connections(기본 3)개는 슈퍼유저만 씁니다. 실측에서 max_connections=8이면 일반 롤은 예약분 3개를 뺀 5개까지 열렸고, 6번째는 SQLSTATE 53300으로 거절됐습니다. 슈퍼유저는 그 뒤에도 접속했습니다.",
  ],
  whenNotToUse: [
    "DB가 포화됐다면 풀은 원인이 아닙니다. CPU나 디스크가 한계면 커넥션을 늘려도 대기가 DB 안으로 옮겨 갈 뿐입니다. HikariCP 위키는 PostgreSQL 벤치마크에서 TPS가 커넥션 약 50개에서 평평해졌다고 설명하고, 시작점으로 (코어 수 × 2) + 유효 스핀들 수를 제시합니다.",
    "커넥션을 기다리는 스레드 자체는 정상입니다. HikariCP 위키는 작은 풀에 커넥션을 기다리는 스레드가 늘 있는 상태를 권합니다. 대기가 connectionTimeout이나 호출하는 쪽의 타임아웃을 넘을 때가 고갈입니다.",
    "새 연결을 맺지 못해도 같은 타임아웃이 납니다. 네트워크, 인증, 서버 장애로 연결이 안 되면 풀이 비어 있어도 getConnection()이 connectionTimeout 뒤 실패합니다. HikariCP는 이때 마지막 연결 실패를 타임아웃 예외의 원인으로 붙이므로, 원인 예외부터 확인합니다.",
  ],
  tradeoffs: [
    "커넥션을 쥐는 시간에 상한을 둡니다. PostgreSQL statement_timeout(기본 0, 꺼짐)은 그보다 오래 걸리는 문장을 취소하고, 취소된 커넥션은 풀로 돌아갑니다. 실측에서 statement_timeout=1000이면 3초짜리 쿼리가 1000ms에 SQLSTATE 57014로 취소됐고, 기다리던 요청은 800ms 뒤 커넥션을 받았습니다. 이 시뮬레이션에서 statement_timeout을 2000으로 두면 /reports만 실패하고 /orders는 20ms를 유지합니다.",
    "connectionTimeout 기본값은 30초입니다. 기본값이면 요청이 커넥션을 최대 30초 기다리고, 0으로 두면 사실상 무한히 기다립니다. HikariCP는 250ms보다 작은 값을 거부합니다. 이 시뮬레이션에서 1000으로 두면 /orders는 1초 만에 HikariCP와 같은 메시지로 실패합니다.",
    "오래 걸리는 작업은 풀을 나눕니다. HikariCP 위키는 긴 트랜잭션과 짧은 트랜잭션이 섞인 시스템에서 풀을 두 개(긴 작업용, 실시간 쿼리용) 두는 방법을 권합니다. 이 시뮬레이션에서 /reports에 커넥션 3개짜리 풀을 따로 주면 /orders는 20ms를 유지하고 /reports만 줄을 섭니다.",
    "누수 감지는 경고만 남깁니다. leakDetectionThreshold(기본 0, 꺼짐)는 커넥션이 그 시간보다 오래 나가 있으면 빌려 간 코드의 스택 트레이스를 WARN으로 남깁니다. 2000ms보다 작게 주면 경고와 함께 꺼집니다. 커넥션은 돌려받지 않으므로, 빌린 쪽이 finally나 try-with-resources로 반드시 닫아야 합니다. 실측에서 경고는 빌린 지 약 2000ms 뒤에 찍혔고, 풀은 그 뒤에도 비어 있었습니다.",
    "풀을 키우기 전에 DB 한도를 계산합니다. 모든 인스턴스의 maximumPoolSize 합이 max_connections에서 예약분을 뺀 값보다 작아야 합니다. 인스턴스가 많으면 PgBouncer 같은 풀러를 앞에 둡니다. PgBouncer pool_mode=transaction은 트랜잭션이 끝나면 서버 커넥션을 다른 클라이언트에 넘기고, default_pool_size(기본 20)는 사용자와 DB 쌍마다 여는 서버 커넥션의 최대 수입니다.",
    "시뮬레이션은 단순화한 모델입니다. 앱 인스턴스 하나가 HikariCP 풀 하나로 /orders(초당 100건, 20ms)와 /reports(초당 2건, 200ms)를 처리합니다. 돌려받은 커넥션은 가장 오래 기다린 요청에 넘깁니다. HikariCP도 기다리는 스레드에는 공정(FIFO) 큐로 넘기지만, 막 빌리러 온 스레드가 유휴 커넥션을 먼저 가져갈 수 있습니다. DB는 동시에 몇 개를 실행해도 쿼리 시간이 같다고 둡니다.",
  ],
  cases: [
    {
      title: "GitHub, 2023년 5월 4일",
      scenario:
        "DB 프록시 계층의 커넥션 풀이 바닥났습니다. Git 작업, API, 이슈, 풀 리퀘스트, Actions 등 여러 서비스의 성능이 30분 동안 떨어졌습니다. 앞서 바꾼 프록시 계층 풀 설정이 일관되게 적용되지 않은 것이 원인이었습니다. GitHub는 저장소 DB 클러스터를 페일오버해 복구한 뒤 풀 설정을 점검해 고치고, 설정 자동화를 바꿨습니다.",
      sourceLabel: "GitHub Blog: GitHub Availability Report: May 2023",
      sourceUrl:
        "https://github.blog/news-insights/company-news/github-availability-report-may-2023/",
    },
    {
      title: "GitHub, 2020년 2월 25일",
      scenario:
        "커넥션 풀링 계층의 활성 커넥션이 임계치를 넘었습니다. 커넥션 풀링을 맡은 ProxySQL의 활성 DB 커넥션이 조치 뒤에도 임계치 위에 머물러, mysql1 클러스터 쓰기가 멈추고 2시간 12분 동안 서비스가 저하됐습니다. GitHub는 앞선 조사에서 ProxySQL 노드의 파일 디스크립터 한도가 의도보다 훨씬 낮아 높은 부하에서 처리량을 유지하기에 부족했다고 밝혔습니다. 프로세스 관리자가 LimitNOFILE을 1073741824에서 65536으로 조용히 낮춘 탓이었습니다.",
      sourceLabel: "GitHub Blog: February service disruptions post-incident analysis",
      sourceUrl:
        "https://github.blog/news-insights/company-news/february-service-disruptions-post-incident-analysis/",
    },
    {
      title: "Buttondown, 2026년 3월 31일",
      scenario:
        "DB는 건강했지만 연결 수 한도에 닿았습니다. 쿼리, CPU, 메모리는 정상이었고 새 요청이 커넥션을 얻지 못해 실패했습니다. 두 번째 장애에서는 쿼리를 죽이려는 운영 도구도 커넥션을 얻지 못해 DB를 재시작했습니다. 헬스 체크는 이미 커넥션을 쥔 워커에 닿아 대체로 200을 돌려줬습니다. Buttondown은 관리용 예약 커넥션, 최대치 대비 연결 수 알림, 쿼리를 실행하는 헬스 체크를 후속 조치로 꼽았습니다.",
      sourceLabel: "Buttondown: Database connection exhaustion",
      sourceUrl: "https://buttondown.com/blog/incident-0024",
    },
  ],
  alternatives: [
    {
      name: "타임아웃",
      slug: "timeout",
      reason:
        "쿼리와 커넥션 획득에 상한을 둡니다. 커넥션이 오래 묶이지 않고, 기다리는 요청도 정해진 시간에 포기합니다.",
    },
    {
      name: "벌크헤드",
      slug: "bulkhead",
      reason: "용도마다 풀을 나눕니다. 느린 작업 하나가 모든 커넥션을 차지하지 못합니다.",
    },
    {
      name: "연쇄 장애",
      slug: "cascading-failure",
      reason:
        "풀 고갈이 호출하는 쪽으로 번지는 경우입니다. 커넥션을 기다리는 요청이 스레드를 쥐어, 이 서비스를 부르는 쪽까지 느려지고 실패합니다.",
    },
    {
      name: "리틀의 법칙",
      reason:
        "필요한 커넥션 수를 계산합니다. 동시에 쓰이는 커넥션은 초당 쿼리 수와 쿼리 시간의 곱이므로, 쿼리가 느려지면 같은 트래픽에도 풀이 모자랍니다.",
    },
  ],
};
