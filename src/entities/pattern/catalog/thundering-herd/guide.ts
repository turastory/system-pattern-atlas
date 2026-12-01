import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/thundering-herd.tsv
// report-upload.timer는 research/verify/thundering-herd/run.sh가 systemd 257의
// systemd-analyze verify로 읽어 봅니다.
export const guide: PatternGuide = {
  whenToUse: [
    "부하가 정해진 순간에 치솟았다가 금방 빠집니다. 정각, 배포 직후, 장애 복구 직후처럼 계기가 분명합니다. 평균 부하는 용량 안인데 그 순간에만 거절과 타임아웃이 납니다.",
    "여러 호스트나 팀이 같은 일정을 씁니다. Google SRE 책은 많은 사람이 일일 cron 작업을 자정에 잡는다고 말합니다. 작업 하나가 워커 수천 개의 MapReduce를 띄울 수 있어, 같은 데이터센터에서 여러 팀이 그렇게 하면 사용량이 크게 튑니다.",
    "장애 뒤 클라이언트의 주기가 서로 맞춰집니다. Google CRE 글의 예에서 15분마다 동기화하고 실패하면 60초 뒤 다시 시도하는 앱은, 백엔드가 1분 멈추면 사용자의 2/15가 같은 동기화 일정에 묶입니다. 멈춘 시간이 길수록 묶이는 사용자가 늘어납니다.",
    "같은 자원을 기다리던 프로세스가 한꺼번에 깨어납니다. Linux epoll은 여러 epoll 인스턴스가 같은 파일 디스크립터를 보고 있으면 기본으로 모두에게 이벤트를 줍니다. nginx 문서는 accept_mutex를 끄면 모든 워커가 새 연결 알림을 받고, 새 연결이 적을 때 일부 워커는 자원만 쓴다고 적습니다.",
  ],
  whenNotToUse: [
    "재시도로 요청 수가 불어나면 재시도 폭주입니다. 썬더링 허드는 같은 수의 요청이 한순간에 몰리는 문제입니다. 실패한 요청이 다시 와서 총량이 몇 배가 되면 재시도 예산으로 재시도 비율부터 묶습니다.",
    "인기 캐시 키 하나의 만료가 계기면 캐시 스탬피드입니다. 만료된 키를 많은 요청이 함께 다시 계산하는 경우로, 잠금이나 만료 값 응답처럼 따로 막는 방법이 있습니다. Facebook의 memcache 논문은 쓰기로 자주 무효화되는 키에 읽기가 몰리는 경우를 thundering herd라 부릅니다.",
    "고르게 와도 용량을 넘으면 단순 과부하입니다. 요청을 시간에 펴는 것은 순간 최고치만 낮춥니다. 펼친 뒤의 초당 요청도 용량을 넘으면 용량을 늘리거나 부하를 차단합니다.",
  ],
  tradeoffs: [
    "흩으면 일이 늦게 끝납니다. RandomizedDelaySec=15min이면 마지막 호스트는 정각보다 최대 15분 늦게 실행합니다. 이 시뮬레이션에서 호스트 200개는 지연 없이 정각부터 2초 만에 끝나지만 160개가 거절되고, RandomizedDelaySec=10이면 모두 성공하는 대신 10.3초가 걸립니다. 펼친 뒤 초당 도착 수가 처리량 아래로 내려가야 하므로, 폭은 호스트 수를 초당 처리량으로 나눈 값보다 넓게 잡습니다.",
    "systemd의 AccuracySec는 실행을 오히려 모읍니다. AccuracySec는 깨어나는 시각을 모아 전력을 아끼는 설정이고 기본값이 1분입니다. RandomizedDelaySec는 반대로 실행을 넓은 구간에 펴서 부하 급증을 줄입니다. systemd 문서는 펴려면 AccuracySec=1us와 큰 RandomizedDelaySec를 함께 쓰라고 권합니다.",
    "지연을 호스트마다 고정할 수 있습니다. FixedRandomDelay=true(systemd 247부터)는 지연을 머신 ID, 사용자, 유닛 이름에서 정해 매번 같게 둡니다. systemd 문서는 RandomizedDelaySec=를 한 시스템 안의 자원 혼잡을 막는 설정으로 설명하고, 여러 클라이언트가 원격 서비스에 몰리는 경우에는 systemd 258의 RandomizedOffsetSec=가 가장 쓸모 있다고 적습니다. RandomizedOffsetSec=는 OnCalendar 타이머에만 적용되고, 매니저 시작 시각과 상관없이 오프셋을 더해 매니저가 재시작해도 주기를 지킵니다. Google cron은 작업 설정을 해시해 실행 시각을 고릅니다.",
    "커널과 서버 설정으로 깨우는 수를 줄입니다. Linux 4.5부터 EPOLLEXCLUSIVE로 등록하면 같은 대상에 묶인 epoll 인스턴스 중 하나 이상만 이벤트를 받습니다. nginx는 1.11.3부터 accept_mutex 기본값이 off이고, EPOLLEXCLUSIVE를 지원하는 시스템이나 reuseport에서는 accept_mutex가 필요 없다고 적습니다.",
    "시뮬레이션은 단순화한 모델입니다. 호스트마다 호출을 한 번 보내고, 서비스는 초당 capacity/s건을 도착 순서대로 처리합니다. 대기열이 queue limit에 차 있으면 새 호출을 바로 거절하고, 거절된 호출은 다시 보내지 않습니다.",
  ],
  cases: [
    {
      title: "Google 분산 cron",
      scenario:
        "자정에 몰리는 cron 작업을 해시로 흩었습니다. 많은 팀이 일일 작업을 자정에 잡으면 데이터센터 사용량이 크게 튈 수 있었습니다. Google은 crontab 형식에 아무 값이나 괜찮다는 뜻의 물음표를 더하고, 작업 설정을 해시해 허용 범위 안에서 실행 시각을 고르게 했습니다.",
      sourceLabel: "Google SRE book: Distributed Periodic Scheduling with Cron",
      sourceUrl: "https://sre.google/sre-book/distributed-periodic-scheduling/",
    },
    {
      title: "Google 폴링 시스템",
      scenario:
        "짧은 장애 뒤 폴링 클라이언트가 같은 시각으로 맞춰졌습니다. 무작위 시각에 폴링하던 클라이언트가 짧은 장애나 성능 저하 중에 점점 동기화돼, 최고 부하가 평균의 3배를 쉽게 넘었습니다. 재시도마다 ±1분(20%)의 무작위 값을 더하자 트래픽이 거의 바로 평평해졌습니다.",
      sourceLabel:
        "Google Cloud Blog: How to avoid a self-inflicted DDoS attack (CRE life lessons)",
      sourceUrl:
        "https://cloud.google.com/blog/products/gcp/how-to-avoid-a-self-inflicted-ddos-attack-cre-life-lessons",
    },
    {
      title: "Clerk, 2025년 9월",
      scenario:
        "컨테이너들이 15분마다 DB 연결을 한꺼번에 갱신했습니다. 9월 14일 DB 자동 마이너 업그레이드 뒤 만료된 연결이 함께 다시 만들어졌고, 이후 연결 재생성 시각이 맞춰져 15분마다 부하가 튀었습니다. 9월 18일 연결 풀 전략에 지터를 넣자 DB 부하가 장애 전보다 낮아졌습니다.",
      sourceLabel: "Clerk: Postmortem of the database incident, September 2025",
      sourceUrl: "https://clerk.com/blog/2025-09-18-database-incident-postmortem",
    },
    {
      title: "Convex, T3 Chat, 2025년 6월 1일",
      scenario:
        "끊긴 클라이언트가 바로 다시 연결해 같은 쿼리를 보냈습니다. 검색 인덱스 compaction이 구독을 무효화해 쿼리가 몰리자 서버가 WebSocket 연결을 끊었습니다. 클라이언트는 연결에 성공하면 백오프를 초기화했기 때문에 연결, 비싼 쿼리, 끊김이 되풀이됐습니다. Convex는 이를 thundering herd라 부르고, 백오프를 보강한 클라이언트 라이브러리를 조치 항목으로 잡았습니다.",
      sourceLabel: "Convex: How Convex took down T3 Chat, June 1 2025 postmortem",
      sourceUrl: "https://news.convex.dev/how-convex-took-down-t3-chat-june-1-2025-postmortem/",
    },
  ],
  alternatives: [
    {
      name: "지터",
      slug: "jitter",
      reason:
        "실행, 재연결, 연결 교체 시각에 무작위 값을 더합니다. 같은 계기로 깨어난 클라이언트가 한 시각에 몰리지 않습니다. systemd RandomizedDelaySec와 pgxpool의 MaxConnLifetimeJitter가 그 예입니다.",
    },
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "실패한 연결과 요청의 다음 시도를 점점 늦춥니다. 장애 뒤 다시 몰리는 횟수가 줄어듭니다. 지터 없이 쓰면 같은 순간 실패한 클라이언트는 같은 시각에 다시 옵니다.",
    },
    {
      name: "요청 합치기",
      reason:
        "같은 자원을 향한 동시 요청을 하나로 합칩니다. 깨어난 요청이 많아도 원본에는 한 번만 갑니다. 캐시 앞에서 쓰는 형태는 캐시 스탬피드에서 다룹니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "처리하지 못할 요청을 일찍 거절합니다. 몰린 순간에도 받은 요청의 응답 시간을 지킵니다. 몰림 자체는 줄지 않으므로 흩는 방법과 함께 씁니다.",
    },
  ],
};
