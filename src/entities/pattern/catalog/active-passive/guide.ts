import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/active-passive.tsv
// 실행 기록: research/verify/active-passive (PostgreSQL 17.12, evidence/verify/active-passive)
export const guide: PatternGuide = {
  whenToUse: [
    "쓰기를 한 곳에서만 받아야 할 때. 액티브-패시브에서는 쓰기가 늘 주 쪽 한 곳으로만 가므로, 두 곳에서 같은 데이터를 고쳐 생기는 충돌이 없습니다. AWS는 active/passive 전략에서 쓰기가 주 리전에서만 일어난다고 설명합니다.",
    "장애 때 짧은 중단을 받아들일 수 있을 때. 넘겨받기 전에 감지와 승격, 재연결 시간이 듭니다. 이 항목의 기록에서는 1초 남짓 걸렸고(PostgreSQL 17.12), Amazon RDS Multi-AZ의 장애 조치는 보통 60초에서 120초, GitHub은 대부분 10초에서 13초였습니다.",
    "주 서버 하나의 장애나 가용 영역 하나의 장애에 대비할 때. Amazon RDS Multi-AZ는 다른 가용 영역에 동기 대기 인스턴스를 두고 자동으로 넘깁니다. AWS는 파일럿 라이트와 웜 스탠바이를 active/passive 형태의 재해 복구로 설명합니다.",
  ],
  whenNotToUse: [
    "중단 시간이 거의 없어야 할 때. 대기 쪽은 장애를 알아챈 뒤에야 일을 시작합니다. AWS는 여러 리전이 동시에 트래픽을 받는 multi-site active/active가 복구 시간을 0에 가깝게 줄일 수 있다고 설명합니다.",
    "대기 쪽의 용량과 장애 조치를 시험할 수 없을 때. 이 항목의 기록에서 CPU를 4분의 1로 줄인 대기 서버는 승격 뒤 초당 insert가 전 primary의 3분의 1이었습니다. AWS는 재해 복구 전략을 정기적으로 평가하고 시험하라고 설명합니다.",
    "주 쪽이 살아 있는지 알 수 없는 네트워크에서 자동으로 넘길 때. 옛 주 서버를 막는 장치 없이 승격하면 두 서버가 모두 쓰기를 받습니다. PostgreSQL 문서는 옛 primary에 더는 primary가 아님을 알리는 장치(STONITH)가 필요하다고 설명합니다.",
  ],
  cases: [
    {
      title: "Amazon RDS: Multi-AZ DB 인스턴스",
      scenario:
        "다른 가용 영역의 대기 인스턴스에 동기로 복제하고, 장애 때 자동으로 넘깁니다. 대기 인스턴스는 읽기를 받지 않습니다. 장애 조치는 DB 인스턴스의 DNS 레코드를 대기 쪽으로 바꾸고 보통 60초에서 120초 걸립니다.",
      sourceLabel: "Amazon RDS User Guide: Multi-AZ DB instance deployments",
      sourceUrl:
        "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html",
    },
    {
      title: "GitHub: orchestrator로 MySQL 장애 조치",
      scenario:
        "orchestrator가 장애를 감지하면 복제본 하나를 새 primary로 승격합니다. Consul에 변경을 알리면 HAProxy가 클라이언트 트래픽을 새 primary로 돌립니다. 전체 중단은 대부분 10초에서 13초였고, 극단적인 경우 25초까지 걸렸습니다. 같은 데이터센터 복제본에 반동기 복제를 켜 무손실 장애 조치를 기대합니다.",
      sourceLabel: "GitHub Blog: MySQL High Availability at GitHub",
      sourceUrl:
        "https://blog.github.com/engineering/infrastructure/mysql-high-availability-at-github/",
    },
    {
      title: "Patroni: PostgreSQL 자동 장애 조치",
      scenario:
        "리더 잠금에 ttl(기본 30초)을 두고, loop_wait(기본 10초)만큼 쉬며 루프를 돕니다. loop_wait + 2 * retry_timeout이 ttl 이하여야 하고, maximum_lag_on_failover 바이트보다 뒤처진 복제본은 리더 선출에 끼지 못합니다.",
      sourceLabel: "Patroni docs: Dynamic Configuration Settings",
      sourceUrl: "https://patroni.readthedocs.io/en/latest/dynamic_configuration.html",
    },
    {
      title: "Uber: Kafka 소비자의 active/passive 모드",
      scenario:
        "주 리전에서 이름이 같은 소비자 하나만 메시지를 읽습니다. 주 리전이 실패하면 소비자가 다른 리전으로 넘어가고, 오프셋 동기화 작업이 두 리전의 오프셋을 주기적으로 맞춰 둡니다.",
      sourceLabel: "Uber Engineering: Disaster Recovery for Multi-Region Kafka at Uber",
      sourceUrl: "https://www.uber.com/blog/kafka/",
    },
  ],
  alternatives: [
    {
      name: "액티브-액티브",
      slug: "active-active",
      reason:
        "대기 쪽도 평소에 일하게 할 때 씁니다. 장애 때 넘기는 시간이 없지만, 남은 쪽의 여유 용량과 쓰기 충돌을 따로 풀어야 합니다.",
    },
    {
      name: "반동기 복제",
      slug: "semi-sync-replication",
      reason:
        "승격 때 잃는 커밋을 줄이려고 함께 씁니다. 복제본 하나 이상이 받았다고 답할 때까지 커밋 응답을 늦춥니다.",
    },
    {
      name: "DNS 장애 조치",
      slug: "dns-failover",
      reason:
        "앱이 새 주 쪽을 찾게 할 때 함께 씁니다. 헬스 체크에 실패한 주소를 DNS 응답에서 빼고 대기 쪽 주소를 돌려줍니다.",
    },
    {
      name: "가상 IP 장애 조치",
      slug: "virtual-ip-failover",
      reason:
        "클라이언트 설정을 바꾸지 않고 넘길 때 함께 씁니다. 대기 장비가 가상 IP를 넘겨받습니다.",
    },
  ],
};
