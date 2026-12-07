import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dns-failover.tsv
// 실행 기록: research/verify/dns-failover (BIND 9.20, Unbound 1.26, Go 1.26 로컬 실행;
// evidence/verify/dns-failover)
export const guide: PatternGuide = {
  whenToUse: [
    "서로 다른 데이터센터나 리전으로 통째로 넘겨야 할 때. Route 53은 여러 데이터센터에 있는 서버의 상태를 확인하고 정상인 서버로만 DNS 질의에 답할 수 있습니다. 장애 조치 레코드는 기본 레코드가 정상이면 기본으로, 기본이 비정상이고 보조가 정상이면 보조로 답합니다.",
    "클라이언트가 이름으로 접속하고 몇십 초의 전환 지연을 견딜 수 있을 때. 클라이언트가 옮겨 가는 시점은 헬스 체크가 실패를 확정한 뒤 리졸버의 캐시가 만료될 때입니다. 이 항목의 로컬 실행에서 레코드는 3.06초에 바뀌었고, 클라이언트는 TTL 5초에서 5.43초, TTL 30초에서 25.11초에 b로 옮겼습니다.",
    "장비 사이에서 IP를 옮길 수 없는 환경일 때. VRRP는 한 LAN 안의 라우터 사이에서 가상 라우터를 맡을 장비를 고릅니다. 네트워크가 다른 엔드포인트 사이는 이름이 가리키는 주소를 바꿔 넘깁니다.",
  ],
  whenNotToUse: [
    "몇 초 안에 모든 클라이언트를 옮겨야 할 때. Azure Traffic Manager 문서는 엔드포인트를 DNS 응답에서 뺀 뒤에도 리졸버와 클라이언트가 캐시한 응답으로 캐시가 만료될 때까지 그 엔드포인트를 쓴다고 설명합니다. 같은 LAN 안이라면 가상 IP 장애 조치가 캐시를 기다리지 않습니다.",
    "클라이언트가 TTL을 따르지 않을 때. JVM은 DNS 조회 결과를 자체 캐시에 두고, AWS SDK for Java 문서는 일부 설정에서 JVM이 재시작할 때까지 DNS 항목을 갱신하지 않는다고 경고합니다. 이 항목의 로컬 실행에서 시작할 때 한 번만 조회한 클라이언트는 리졸버가 b를 준 뒤에도 a로 보내 137건이 모두 실패했습니다.",
    "이미 맺은 연결까지 옮겨야 할 때. DNS 수준에서 동작하는 Traffic Manager는 기존 연결에 영향을 줄 수 없고, 새 연결만 다른 엔드포인트로 보냅니다. 기존 연결은 세션이 끝날 때까지 옛 엔드포인트로 갈 수 있습니다.",
  ],
  cases: [
    {
      title: "Amazon Route 53: 장애 조치 레코드",
      scenario:
        "Route 53은 PRIMARY와 SECONDARY 레코드 한 쌍으로 넘깁니다. 기본이 정상이면 기본으로, 기본이 비정상이고 보조가 정상이면 보조로, 둘 다 비정상이면 기본으로 답합니다. 보조 레코드에 헬스 체크가 없으면 기본이 비정상일 때 보조의 상태와 상관없이 보조로 답합니다.",
      sourceLabel: "Route 53 docs: How Route 53 chooses records when health checking is configured",
      sourceUrl:
        "https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html",
    },
    {
      title: "Amazon Route 53: 여러 지역의 헬스 체커",
      scenario:
        "Route 53은 세계 여러 곳의 헬스 체커로 엔드포인트를 확인합니다. 간격은 10초나 30초입니다. 헬스 체커의 18%보다 많이 정상이라고 보고하면 정상으로 봅니다. 일부 지역에서만 네트워크가 끊겨 엔드포인트가 비정상으로 판정되는 일을 막기 위한 값입니다.",
      sourceLabel: "Route 53 docs: How Route 53 determines whether a health check is healthy",
      sourceUrl:
        "https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html",
    },
    {
      title: "Azure Traffic Manager: 우선순위 라우팅과 DNS 캐시",
      scenario:
        "Traffic Manager는 비정상인 엔드포인트를 DNS 응답에서 빼고 다음 우선순위 엔드포인트를 돌려줍니다. 문서의 예시는 30초 간격, 허용 실패 3번, timeout 10초, TTL 30초이고, 네 번째 연속 실패에 Degraded로 바꿉니다. 모든 엔드포인트가 Degraded이면 모두 정상인 것처럼 답합니다.",
      sourceLabel: "Azure docs: Traffic Manager endpoint monitoring",
      sourceUrl:
        "https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring",
    },
    {
      title: "AWS SDK for Java: JVM의 DNS 캐시 TTL",
      scenario:
        "JVM은 DNS 조회 결과를 정해진 TTL 동안 캐시합니다. 일부 Java 설정에서는 JVM을 재시작할 때까지 DNS 항목을 갱신하지 않습니다. AWS는 리소스의 IP가 바뀌면 다시 조회하도록 networkaddress.cache.ttl을 5초로 두라고 권합니다.",
      sourceLabel: "AWS SDK for Java docs: Set the JVM TTL for DNS name lookups",
      sourceUrl: "https://docs.aws.amazon.com/sdk-for-java/latest/developer-guide/jvm-ttl-dns.html",
    },
  ],
  alternatives: [
    {
      name: "가상 IP 장애 조치",
      slug: "virtual-ip-failover",
      reason:
        "같은 LAN 안에서 넘길 때 씁니다. DNS 응답을 바꾸는 대신 같은 IP를 다른 장비가 넘겨받아, 리졸버와 클라이언트의 캐시를 기다리지 않습니다.",
    },
    {
      name: "헬스 체크",
      slug: "health-check",
      reason: "함께 씁니다. DNS 장애 조치가 어느 레코드로 답할지는 헬스 체크 결과로 정합니다.",
    },
    {
      name: "액티브-패시브",
      slug: "active-passive",
      reason:
        "함께 씁니다. Route 53은 장애 조치 레코드로 기본 자원이 모두 비정상일 때만 대기 자원으로 보내는 구성을 액티브-패시브 장애 조치라고 부릅니다.",
    },
    {
      name: "DNS 조회",
      slug: "dns-resolution",
      reason:
        "DNS 장애 조치가 기대는 동작입니다. 리졸버가 응답을 TTL 동안 캐시하므로 전환 속도가 TTL에 묶입니다.",
    },
  ],
};
