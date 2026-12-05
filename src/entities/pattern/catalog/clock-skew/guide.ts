import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/clock-skew.tsv
// PostgreSQL, Redis, Python 동작은 research/verify/clock-skew의 실제 실행 결과입니다 (2026-12-05).
export const guide: PatternGuide = {
  whenToUse: [
    "다른 노드의 시계 값으로 쓰기의 승패를 정할 때. 타임스탬프가 큰 쓰기가 이기는 LWW에서는 늦은 시계로 나중에 쓴 값이 집니다. PostgreSQL 17.12에서 5초 늦은 시계로 1초 뒤에 쓴 값이 INSERT 0 0으로 버려졌습니다.",
    "TTL, 만료, 리스를 벽시계로 판단할 때. Redis 문서는 시계를 2000초 앞으로 옮기면 TTL 1000초짜리 키가 바로 만료된다고 설명합니다. Redis 7.4.12를 libfaketime 아래에서 실행해 시계를 120초 옮기자 EX 60 키가 바로 사라졌습니다.",
    "벽시계 두 값의 차로 경과 시간을 잴 때. 리눅스의 CLOCK_REALTIME은 시스템 시각의 불연속 점프 영향을 받습니다. 시계가 뒤로 가면 경과 시간이 음수가 됩니다.",
    "가상 머신이나 부하가 큰 서버의 시각을 믿을 때. VMware 문서는 인터럽트 수로 시각을 세는 게스트 OS가, 가상 머신이 실행되지 못한 동안 실제보다 늦어진다고 설명합니다. AWS Builders' Library는 부하가 큰 서버에서 시계가 갑자기 크게 어긋난 사례가 있다고 적었습니다.",
  ],
  whenNotToUse: [
    "한 노드 안에서 단조 시계로 경과 시간만 잴 때. CLOCK_MONOTONIC은 시스템 시각의 불연속 점프 영향을 받지 않습니다. Go의 time.Since처럼 단조 시계 값을 쓰는 API는 벽시계를 옮겨도 그대로입니다.",
    "시계는 맞는데 프로세스가 멈췄다 깨어날 때. GC 멈춤처럼 프로세스가 멈춘 사이 리스가 끝나는 경우입니다. 단조 시계로도 막지 못해, Kleppmann은 저장소가 오래된 펜싱 토큰의 쓰기를 거절하게 하라고 권합니다.",
    "순서만 필요하고 물리 시각은 필요 없을 때. 인과 순서는 논리 시계로 정할 수 있어 시계 오차와 상관없습니다.",
  ],
  cases: [
    {
      title: "Cloudflare DNS, 2017년 1월 1일 윤초",
      scenario:
        "윤초에 시각이 뒤로 가 응답 시간이 음수로 계산됐습니다. RRDNS는 두 시각의 차로 업스트림 응답 시간을 쟀고, 음수 값이 rand.Int63n에 들어가 패닉이 났습니다. 최대 DNS 질의의 약 0.2%가 영향을 받았습니다. 당시 Go는 단조 시계를 제공하지 않았습니다.",
      sourceLabel: "Cloudflare Blog: How and why the leap second affected Cloudflare DNS",
      sourceUrl: "https://blog.cloudflare.com/how-and-why-the-leap-second-affected-cloudflare-dns/",
    },
    {
      title: "Google Spanner: TrueTime과 커밋 대기",
      scenario:
        "시계 오차를 구간으로 드러내고 그만큼 기다려 순서를 지킵니다. TrueTime은 GPS와 원자 시계를 쓰는 타임 마스터에 맞추고, 오차 상한은 보통 1ms에서 7ms 사이입니다. 주파수가 허용 범위를 넘게 흔들리는 머신은 쫓아냅니다. 논문은 머신 통계에서 CPU 불량이 시계 불량보다 6배 흔했다고 적었습니다.",
      sourceLabel: "Corbett et al., Spanner: Google's Globally-Distributed Database (OSDI 2012)",
      sourceUrl: "https://www.usenix.org/system/files/conference/osdi12/osdi12-final-16.pdf",
    },
    {
      title: "Apache Cassandra: LWW와 시간 동기화",
      scenario:
        "타임스탬프가 큰 쓰기가 이기므로 노드 시계가 정확성을 좌우합니다. Cassandra는 컬럼마다 LWW로 동시 변경을 풀고, 타임스탬프는 클라이언트가 주지 않으면 코디네이터 노드의 시계에서 옵니다. 문서는 NTP 같은 시간 동기화를 돌리라고 합니다.",
      sourceLabel: "Apache Cassandra Documentation: Dynamo",
      sourceUrl: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    },
    {
      title: "Redlock 분석: 시계 점프로 겹치는 락",
      scenario:
        "Redis 노드 하나의 시계가 앞으로 뛰면 락이 일찍 풀립니다. Kleppmann은 이 경우 두 클라이언트가 모두 락을 쥐었다고 믿게 된다고 설명합니다. Redis가 키 만료를 단조 시계가 아니라 gettimeofday로 판단한다는 점도 지적합니다.",
      sourceLabel: "Martin Kleppmann: How to do distributed locking",
      sourceUrl: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html",
    },
  ],
  alternatives: [
    {
      name: "하이브리드 논리 시계",
      slug: "hybrid-logical-clock",
      reason:
        "물리 시각에 논리 카운터를 더해 인과 순서를 지킵니다. 받은 메시지의 시각보다 큰 값을 매기므로, 받는 쪽 시계가 늦어도 순서가 뒤집히지 않습니다.",
    },
    {
      name: "램포트 시계",
      slug: "lamport-clock",
      reason:
        "물리 시각 없이 카운터로 인과 순서만 지킵니다. 시계 오차의 영향을 받지 않지만 값으로 실제 시각을 알 수는 없습니다.",
    },
    {
      name: "펜싱 토큰",
      slug: "fencing-token",
      reason:
        "리스를 줄 때마다 커지는 번호를 함께 줍니다. 저장소가 더 작은 번호의 쓰기를 거절하므로, 만료를 늦게 안 옛 리더의 쓰기가 막힙니다.",
    },
  ],
};
