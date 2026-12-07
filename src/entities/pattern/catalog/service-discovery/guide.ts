import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/service-discovery.tsv
// 실행 기록: research/verify/service-discovery (Consul 1.22, Unbound 1.26, Go 1.26 로컬 실행;
// evidence/verify/service-discovery)
export const guide: PatternGuide = {
  whenToUse: [
    "인스턴스가 배포나 확장으로 자주 바뀔 때. 고정 목록은 새 인스턴스를 모르고 사라진 인스턴스로 계속 보냅니다. 이 항목의 로컬 실행에서 고정 목록 클라이언트는 b로 보낸 75건이 모두 실패했고, 새로 띄운 c는 한 건도 받지 못했습니다.",
    "죽은 인스턴스가 목록에서 저절로 빠져야 할 때. Consul은 헬스 체크에 실패한 인스턴스를 passing 목록과 DNS 응답에서 뺍니다. 이 항목의 로컬 실행에서 1초 간격 검사로 b가 0.72초에 빠졌고, 그 사이 6건이 실패했습니다.",
    "배포 중에 인스턴스를 실패 없이 빼야 할 때. 끄기 전에 등록을 먼저 해제하면 클라이언트가 먼저 목록에서 뺍니다. Kubernetes EndpointSlice는 삭제가 시작된 파드를 terminating으로 표시하고 ready에서 뺍니다.",
  ],
  whenNotToUse: [
    "주소가 거의 바뀌지 않는 몇 개의 대상만 부를 때. Envoy도 주소를 설정에 직접 적는 Static 클러스터 타입을 둡니다.",
    "변경을 1초 안에 따라가야 하는데 DNS 캐시를 거칠 때. Consul DNS의 서비스 TTL은 기본 0초지만, TTL을 주면 앞에 둔 캐시가 빠진 인스턴스를 그 TTL 동안 돌려줍니다. 이 항목의 로컬 실행에서 TTL 5초 캐시를 거친 클라이언트는 1.69초 동안 b로 보내 15건이 실패했습니다.",
    "언어마다 디스커버리 클라이언트를 만들기 어려울 때. microservices.io는 클라이언트 측 디스커버리가 클라이언트를 레지스트리에 묶고 언어마다 로직이 필요하다고 설명합니다. 라우터나 로드 밸런서가 대신 고르는 서버 측 디스커버리는 클라이언트 코드가 단순합니다.",
  ],
  cases: [
    {
      title: "HashiCorp Consul: DNS로 서비스 찾기",
      scenario:
        "Consul은 [태그.]서비스.service.도메인 형식의 이름에 서비스 인스턴스로 답하고, 헬스 체크나 노드 검사에 실패한 서비스는 결과에서 뺍니다. SRV 레코드는 클라이언트가 요청할 때만 주고, 서비스 응답의 TTL은 dns_config.service_ttl로 정하며 기본값은 0입니다.",
      sourceLabel: "Consul docs: Perform static DNS queries",
      sourceUrl: "https://developer.hashicorp.com/consul/docs/discover/service/static",
    },
    {
      title: "HashiCorp Consul: 블로킹 쿼리",
      scenario:
        "X-Consul-Index를 index로 다시 보내면 Consul은 변경이 생기거나 wait가 끝날 때까지 응답을 미룹니다. wait의 기본값은 5분, 최대는 10분입니다. 문서는 응답이 변경을 보장하지 않고, 인덱스가 줄면 0으로 되돌리고, 0 이하면 1을 쓰라고 안내합니다.",
      sourceLabel: "Consul docs: Blocking queries",
      sourceUrl: "https://developer.hashicorp.com/consul/api-docs/features/blocking",
    },
    {
      title: "Netflix Eureka: 하트비트와 클라이언트 캐시",
      scenario:
        "Eureka 클라이언트는 30초마다 하트비트로 임대를 갱신하고, 서버는 90초 동안 갱신이 없으면 인스턴스를 뺍니다. 클라이언트는 레지스트리를 받아 캐시하고 30초마다 갱신하므로, 변경이 모든 클라이언트에 퍼지는 데 2분까지 걸릴 수 있습니다. 종료할 때는 cancel 요청으로 빠집니다.",
      sourceLabel: "Eureka wiki: Understanding Eureka client server communication",
      sourceUrl:
        "https://github.com/Netflix/eureka/wiki/Understanding-eureka-client-server-communication",
    },
    {
      title: "Kubernetes: EndpointSlice의 조건",
      scenario:
        "컨트롤 플레인은 셀렉터가 있는 Service마다 EndpointSlice를 만들고, kube-proxy는 이를 기준으로 트래픽을 보냅니다. 엔드포인트에는 serving, terminating, ready 조건이 있고, ready는 serving이면서 terminating이 아닐 때 참입니다.",
      sourceLabel: "Kubernetes docs: EndpointSlices",
      sourceUrl: "https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/",
    },
    {
      title: "Envoy: 디스커버리와 헬스 체크를 함께 보기",
      scenario:
        "Envoy는 Static, Strict DNS, Logical DNS, EDS 같은 방식으로 클러스터 멤버를 찾습니다. 디스커버리는 결국 일관된다고 보고 헬스 체크와 함께 판단해, 디스커버리에서 빠지고 헬스 체크도 실패한 호스트만 지웁니다.",
      sourceLabel: "Envoy docs: Service discovery",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/service_discovery",
    },
  ],
  alternatives: [
    {
      name: "헬스 체크",
      slug: "health-check",
      reason: "함께 씁니다. 레지스트리는 헬스 체크에 실패한 인스턴스를 목록에서 뺍니다.",
    },
    {
      name: "DNS 조회",
      slug: "dns-resolution",
      reason:
        "DNS 기반 디스커버리가 기대는 동작입니다. 리졸버와 런타임의 캐시가 목록 변경을 TTL만큼 늦춥니다.",
    },
    {
      name: "라이브니스와 레디니스 프로브",
      slug: "liveness-readiness",
      reason:
        "Kubernetes에서 함께 씁니다. EndpointSlice의 serving 조건은 파드의 Ready 조건을 따릅니다.",
    },
    {
      name: "L4와 L7 로드 밸런서",
      slug: "l4-l7-load-balancer",
      reason:
        "서버 측 디스커버리에서 인스턴스를 고르는 쪽입니다. microservices.io는 AWS ELB를 서버 측 디스커버리 라우터의 예로 듭니다.",
    },
    {
      name: "서비스 메시",
      slug: "service-mesh",
      reason:
        "사이드카 프록시가 디스커버리를 맡습니다. Envoy는 EDS로 관리 서버에서 엔드포인트 목록을 받습니다.",
    },
  ],
};
