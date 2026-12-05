import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/outlier-detection.tsv
// 실행 기록: research/verify/outlier-detection (Envoy 1.36.4, Go 1.26; evidence/verify/outlier-detection)
export const guide: PatternGuide = {
  whenToUse: [
    "헬스 체크는 통과하는데 실제 요청이 실패하는 호스트가 있을 때. 이상치 감지는 따로 묻지 않고 실제 응답으로 판단합니다. 이 항목의 기록에서 /healthz가 계속 200을 돌려준 b를 헬스 체크만으로는 빼지 못해 8초 동안 b로 간 요청 79건이 모두 실패했고, 연속 5xx 5번 규칙은 0.44초에 b를 뺐습니다.",
    "느린 호스트를 요청 경로에서 빼야 할 때. Envoy는 기본 설정에서 timeout 같은 로컬 오류를 5xx와 같은 카운터에 셉니다. 이 항목의 기록에서 1초 늦게 답하는 b는 route timeout 0.5초에 걸려 504를 받았고, Envoy는 0.93초에 b를 뺐습니다.",
    "가끔만 실패하는 호스트도 잡아야 할 때. 실패 비율(failure percentage)이나 성공률(success rate) 감지는 연속이 아닌 실패도 셉니다. 이 항목의 기록에서 요청 10건 중 3건을 띄엄띄엄 실패한 b를 연속 5xx 규칙은 끝까지 빼지 못했고, 실패 비율 20% 규칙은 0.93초에 뺐습니다.",
  ],
  whenNotToUse: [
    "Envoy의 기본값을 그대로 쓰는 작은 클러스터일 때. 기본 max_ejection_percent 10에서 Envoy는 (퇴출된 호스트 + 1) / 전체 호스트가 10% 이하일 때만 퇴출하므로, 호스트가 10개보다 적으면 아무도 빼지 않습니다. 이 항목의 기록에서 호스트 5개 중 b가 모든 요청에 503을 돌려줘도 퇴출은 0번이었습니다. always_eject_one_host를 켜거나 비율을 올립니다.",
    "모든 호스트가 함께 실패할 때. 공유 의존성이 멈추면 호스트를 빼도 남은 호스트 역시 실패합니다. max_ejection_percent가 한꺼번에 빼는 수를 막아, 이 항목의 기록에서 다섯 호스트가 모두 503을 돌려줄 때 Envoy는 한 번에 하나만 뺐고 요청 400건이 모두 실패했습니다. 이 경우는 이상치 감지가 아닌 의존성 쪽에서 풉니다.",
    "트래픽이 적어 호스트마다 요청이 몇 건 안 될 때. Envoy의 성공률 감지는 기본으로 한 interval에 요청 100건 이상인 호스트가 5개 이상이어야 돌고, 실패 비율 감지는 호스트마다 50건 이상이 기본값입니다. 기준을 채우지 못하면 그 interval의 감지는 건너뜁니다.",
  ],
  cases: [
    {
      title: "Envoy: outlier detection",
      scenario:
        "Envoy는 이상치 감지를 수동 헬스 체크라고 부르고 액티브 헬스 체크와 함께 쓸 수 있습니다. 연속 5xx(기본 5번), 연속 게이트웨이 실패, 성공률, 실패 비율로 호스트를 퇴출합니다. 퇴출 시간은 base_ejection_time(기본 30초)에 연속 퇴출 횟수를 곱하고 max_ejection_time(기본 300초)에서 멈춥니다. 액티브 헬스 체크를 통과하면 바로 되돌리는 동작이 기본값입니다.",
      sourceLabel: "Envoy docs: Outlier detection (v1.36.4)",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/intro/arch_overview/upstream/outlier",
    },
    {
      title: "Istio: DestinationRule의 outlierDetection",
      scenario:
        "Istio는 outlierDetection을 호스트마다 상태를 추적하는 서킷 브레이커 구현이라고 설명합니다. 5xx를 계속 돌려준 호스트를 정해진 시간 동안 부하 분산 풀에서 뺍니다. 기본값은 consecutive5xxErrors 5, interval 10초, baseEjectionTime 30초, maxEjectionPercent 10%입니다.",
      sourceLabel: "Istio docs: Destination Rule",
      sourceUrl: "https://istio.io/latest/docs/reference/config/networking/destination-rule/",
    },
    {
      title: "gRPC: xDS 이상치 감지(A50)",
      scenario:
        "gRPC는 Envoy의 감지 방식 중 성공률과 실패 비율만 지원합니다. 연속 5xx와 연속 게이트웨이 실패는 gRPC가 추적하지 않는 HTTP/1.1 오류 코드에 기대기 때문입니다. 감지는 실제 부하 분산을 맡는 하위 정책을 감싸는 outlier_detection 부하 분산 정책으로 구현합니다.",
      sourceLabel: "gRPC proposal A50: xDS Outlier Detection Support",
      sourceUrl: "https://github.com/grpc/proposal/blob/master/A50-xds-outlier-detection.md",
    },
    {
      title: "AWS Application Load Balancer: Automatic Target Weights",
      scenario:
        "ALB는 대상의 오류 비율을 같은 대상 그룹의 다른 대상과 비교해 이상 대상을 찾습니다. HTTP 5xx와 연결 실패를 보고, 정상 대상이 3개 이상이어야 하며, 헬스 체크와 따로 돕니다. weighted random 알고리즘에서 이상 대상으로 가는 트래픽을 5초마다 줄이고, 회복한 대상에는 트래픽을 점점 늘려 되돌립니다.",
      sourceLabel: "AWS docs: Edit target group attributes for your Application Load Balancer",
      sourceUrl:
        "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html",
    },
  ],
  alternatives: [
    {
      name: "헬스 체크",
      slug: "health-check",
      reason:
        "함께 씁니다. 헬스 체크는 따로 물어 죽은 호스트를 빼고, 이상치 감지는 실제 요청 결과로 판단합니다. Envoy에서 둘을 함께 쓰면 통과한 헬스 체크가 퇴출을 바로 되돌리므로 successful_active_health_check_uneject_host를 확인합니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "대상 서비스 전체로 가는 호출을 막을 때 씁니다. Istio는 outlierDetection을 호스트마다 상태를 추적하는 서킷 브레이커 구현이라고 설명하지만, 이상치 감지는 호출을 막지 않고 문제 호스트를 부하 분산 대상에서 뺍니다.",
    },
    {
      name: "회색 장애",
      slug: "gray-failure",
      reason:
        "헬스 체크는 통과하는데 요청이 실패하는 장애입니다. 이상치 감지는 그중 일부 호스트에서만 생기는 경우를 실제 요청의 오류로 잡습니다.",
    },
    {
      name: "꼬리 지연 증폭",
      slug: "tail-latency-amplification",
      reason:
        "팬아웃 요청이 가장 느린 호스트를 기다리는 문제입니다. timeout이 오류로 세어지면 이상치 감지가 유독 느린 호스트를 뺍니다.",
    },
  ],
};
