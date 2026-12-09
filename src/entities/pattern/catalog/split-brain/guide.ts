import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/split-brain.tsv
// Redis, etcd, PostgreSQL 동작은 research/verify/split-brain의 실제 실행 결과입니다
// (redis:7.4.12, quay.io/coreos/etcd:v3.6.6, postgres:17.12).
export const guide: PatternGuide = {
  whenToUse: [
    "자동 장애 조치로 마스터나 리더를 바꾸는 시스템을 운영할 때. Alquraan 등(OSDI 2018)이 분석한 네트워크 분할 장애에서 리더 선출이 40%에 관여했고, 가장 흔한 결함은 리더 둘이 동시에 있는 것이었습니다. 기록한 Redis Sentinel 실행에서는 끊긴 옛 마스터와 새 마스터가 약 11초 동안 함께 쓰기를 받았습니다.",
    "분할이 풀린 뒤 한쪽 데이터를 버리거나 손으로 맞춰야 할 때. Redis Sentinel 문서는 옛 마스터가 복제본으로 바뀌면서 분할 중에 받은 쓰기를 잃는다고 설명합니다. 기록한 실행에서 옛 마스터가 OK를 돌려준 쓰기 55건이 모두 사라졌습니다.",
    "잠금이나 리스로 한 번에 한 클라이언트만 쓰게 할 때. Kleppmann은 GC 일시 정지가 리스보다 길어지면 클라이언트가 만료를 모른 채 공유 저장소에 쓸 수 있다고 설명합니다. 기록한 실행에서 5초 멈췄던 클라이언트가 2초 리스가 끝난 뒤 새 잠금 보유자의 쓰기를 덮었습니다.",
    "두 노드가 가상 IP나 공유 디스크를 넘겨받는 고가용성 쌍을 쓸 때. Pacemaker 문서는 같은 IP 주소가 두 호스트에 올라오면 그 IP를 쓸 수 없게 되고, 데이터베이스는 손상되거나 갈라질 수 있어 펜싱이 필요하다고 설명합니다. Linode에서는 Heartbeat로 묶은 VM 두 대가 서로 죽었다고 보고 공유 IP를 각자 가져간 사례가 있습니다.",
  ],
  whenNotToUse: [
    "과반 쿼럼으로 커밋하는 저장소 안에서 리더가 바뀔 때. 기록한 etcd 실행에서 끊긴 리더로 보낸 쓰기는 모두 타임아웃이었고, 확인을 받고 사라진 쓰기는 없었습니다. 이때 볼 것은 타임아웃 뒤 실제로 반영된 쓰기입니다.",
    "쓰기는 한쪽에서만 받고 다른 쪽이 옛 값을 읽을 때. 데이터가 갈라진 것이 아니라 읽기가 늦은 것이므로 복제 지연이나 선형화 가능성 문제로 봅니다.",
  ],
  cases: [
    {
      title: "GitHub, 2018년 10월 21일",
      scenario:
        "43초 동안의 네트워크 분할 중 Orchestrator가 MySQL 주 서버를 미국 서부 데이터센터로 옮겼습니다. 분할이 풀렸을 때 미국 동부와 서부 데이터센터 모두에 서로에게 없는 쓰기가 있었습니다. GitHub는 백업에서 복원하고 양쪽 복제본을 다시 맞추느라 24시간 11분 동안 서비스를 저하된 상태로 운영했고, 갈라진 쓰기는 binlog를 따로 남겨 분석했습니다.",
      sourceLabel: "GitHub Blog: October 21 post-incident analysis (2018)",
      sourceUrl: "https://blog.github.com/news-insights/company-news/oct21-post-incident-analysis/",
    },
    {
      title: "GitHub, 2012년 12월 22일",
      scenario:
        "90초 동안의 네트워크 분할 때문에 Pacemaker와 DRBD로 장애 조치를 하던 파일 서버 쌍이 서로 죽었다고 판단했습니다. 두 노드가 모두 자신이 활성 노드라고 믿었고, 서로를 강제로 종료했습니다. 복구에 5시간이 걸렸습니다.",
      sourceLabel: "Kingsbury and Bailis, The network is reliable (2013)",
      sourceUrl: "https://aphyr.com/posts/288-the-network-is-reliable",
    },
    {
      title: "Elasticsearch 주 노드 둘",
      scenario:
        "여러 운영 사례에서 Elasticsearch가 분할이나 GC 압박 중에 주 노드 둘을 동시에 뽑아 데이터 불일치와 중단으로 이어졌습니다. 현재 Elasticsearch 문서는 마스터 선출에 과반 쿼럼을 써서 스플릿 브레인을 막는다고 설명합니다.",
      sourceLabel: "Kingsbury and Bailis, The network is reliable (2013)",
      sourceUrl: "https://aphyr.com/posts/288-the-network-is-reliable",
    },
  ],
  alternatives: [
    {
      name: "네트워크 파티션",
      slug: "network-partition",
      reason:
        "스플릿 브레인의 흔한 원인입니다. 분할이 어떻게 생기고 클라이언트에게 어떻게 보이는지는 그 항목에서 다룹니다.",
    },
    {
      name: "쿼럼",
      slug: "quorum",
      reason:
        "과반의 확인을 받아야 쓰기를 커밋하게 해 두 무리가 동시에 결정하지 못하게 합니다. 소수 쪽은 쓰기를 받지 못합니다.",
    },
    {
      name: "펜싱 토큰",
      slug: "fencing-token",
      reason:
        "잠금을 내줄 때마다 커지는 번호를 저장소가 확인해 옛 보유자의 쓰기를 거절합니다. 저장소가 번호를 비교할 수 있어야 합니다.",
    },
    {
      name: "시계 오차",
      slug: "clock-skew",
      reason:
        "리스 만료를 시계로 판단하면 시계가 어긋날 때 두 클라이언트가 같은 잠금을 쥘 수 있습니다. Kleppmann의 예에서 Redis 노드 하나의 시계가 앞으로 뛰자 잠금이 일찍 만료돼 두 클라이언트가 모두 잠금을 쥐었다고 믿습니다. Redlock은 시계 드리프트가 잠금 유효 시간보다 작다고 가정합니다.",
    },
    {
      name: "선형화 가능성",
      slug: "linearizability",
      reason:
        "리더가 둘이면 두 클라이언트가 서로 다른 최신 값을 봅니다. 선형화 가능성을 지키려면 리더를 하나로 유지해야 합니다.",
    },
  ],
};
