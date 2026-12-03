import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/adaptive-throttling.tsv
// Envoy 설정은 research/verify/adaptive-throttling/run.sh가 envoy --mode validate(v1.36.4)로 확인합니다.
export const guide: PatternGuide = {
  origin:
    "Google SRE 책 21장 'Handling Overload'(2016)가 클라이언트 쪽 스로틀링을 구현한 방법으로 소개했습니다.",
  whenToUse: [
    "거절하는 비용이 처리하는 비용에 가까운 백엔드일 때. Google SRE 책은 RAM 조회 하나로 끝나는 요청은 거절과 처리의 비용이 거의 같다고 말합니다. 이때 백엔드는 CPU 대부분을 거절에만 쓰면서도 과부하될 수 있습니다. 클라이언트가 미리 버리면 그 요청은 네트워크에도 나가지 않습니다.",
    "여러 클라이언트가 조율 없이 각자 보내는 양을 줄여야 할 때. 각 클라이언트는 자기 requests와 accepts만 보고 판단하므로 추가 의존성이나 지연이 없습니다. SRE 책은 큰 과부하에서도 요청 비율이 안정되고, K = 2이면 백엔드가 처리하는 요청 하나마다 하나를 거절하는 데서 머문다고 말합니다.",
    "모든 호출을 지나는 한 곳에 걸 수 있을 때. Envoy admission_control 필터는 같은 식을 사이드카에서 적용하고, go-zero와 Kratos는 RPC 브레이커로 구현합니다. 애플리케이션 코드를 고치지 않고 호출마다 적용됩니다.",
  ],
  whenNotToUse: [
    "클라이언트가 요청을 아주 드물게 보낼 때. 각 클라이언트가 보는 백엔드 상태가 크게 줄어듭니다. SRE 책은 이 상태를 더 잘 보이게 하는 방법은 비용이 크다고 말합니다.",
    "실패가 과부하 때문이 아닐 때. 잘못된 요청이나 권한 오류는 덜 보내도 줄지 않습니다. Envoy admission_control은 기본으로 500 미만 HTTP 응답과 gRPC의 InvalidArgument, NotFound 같은 코드를 성공으로 세어, 거절 확률에 넣지 않습니다.",
    "백엔드로 가는 호출을 한동안 완전히 끊어야 할 때. 적응형 스로틀링은 확률로 버리므로 일부 요청은 계속 백엔드에 닿습니다. Envoy admission_control은 거절 확률 상한 max_rejection_probability를 기본 80%로 둡니다. 모두 끊으려면 서킷 브레이커를 씁니다.",
  ],
  cases: [
    {
      title: "Google: 클라이언트 적응형 스로틀링",
      scenario:
        "고객 쿼터를 넘은 요청을 백엔드가 거절하는 비용까지 줄이려고 클라이언트가 스스로 보내는 양을 줄입니다. 각 클라이언트 태스크는 최근 2분의 requests와 accepts를 세고, K는 보통 2를 씁니다. 요청 중요도마다 통계를 따로 둡니다. 재시도는 요청당 3회와 클라이언트별 재시도 예산으로 따로 제한합니다.",
      sourceLabel: "Google SRE Book: Handling Overload",
      sourceUrl: "https://sre.google/sre-book/handling-overload/",
    },
    {
      title: "Envoy admission_control: 성공률로 쓰는 같은 식",
      scenario:
        "슬라이딩 창 안의 성공률로 요청을 확률적으로 거절하는 HTTP 필터입니다. 문서는 Google SRE 책의 클라이언트 쪽 스로틀링을 바탕으로 한다고 밝힙니다. 확률은 ((n_total - n_success / sr_threshold) / (n_total + 1))^(1 / aggression)이고, sampling_window 기본 30초, sr_threshold 기본 95%, max_rejection_probability 기본 80%입니다. 성공률 계산은 워커 스레드마다 따로 합니다. 책과 달리 필터가 거절한 요청은 n_total에 넣지 않습니다.",
      sourceLabel: "Envoy Docs (v1.36.4): Admission Control",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/v1.36.4/configuration/http/http_filters/admission_control_filter",
    },
    {
      title: "go-zero: googleBreaker",
      scenario:
        "Go 마이크로서비스 프레임워크의 서킷 브레이커가 이 식을 씁니다. 10초 창을 250ms 버킷 40개로 세고 K는 1.5입니다. 최근 버킷이 계속 실패하면 K를 1.1까지 낮춥니다. 요청이 5건 이하면 버리지 않고, 마지막 통과에서 1초가 지나면 하나를 강제로 통과시킵니다.",
      sourceLabel: "GitHub: zeromicro/go-zero core/breaker/googlebreaker.go",
      sourceUrl:
        "https://github.com/zeromicro/go-zero/blob/e0c16059d9cd330957b6bb2ea00744f05a9747f1/core/breaker/googlebreaker.go",
    },
    {
      title: "Kratos: SRE 브레이커",
      scenario:
        "Go 프레임워크 Kratos의 aegis 라이브러리가 이 식을 서킷 브레이커로 구현합니다. K는 1 / success이고 코드의 기본 success는 0.6입니다. 3초 창을 버킷 10개로 세고, 요청이 100건 미만이면 버리지 않습니다.",
      sourceLabel: "GitHub: go-kratos/aegis circuitbreaker/sre/sre.go",
      sourceUrl:
        "https://github.com/go-kratos/aegis/blob/99110a3f05f44234f21d65f79be71d1e2706937d/circuitbreaker/sre/sre.go",
    },
  ],
  alternatives: [
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지는 대상을 한동안 완전히 끊을 때. 실패율이 문턱을 넘으면 모든 호출을 바로 실패시키고, 시간이 지난 뒤 시험 호출로 돌아옵니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "새 요청이 아니라 재시도만 줄일 때. 전체 요청 대비 재시도 비율에 상한을 둡니다. 함께 자주 씁니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "거절 비용이 처리 비용보다 훨씬 쌀 때. 서버가 자기 상태를 보고 넘치는 요청을 일찍 거절합니다.",
    },
    {
      name: "적응형 동시성 제한",
      slug: "adaptive-concurrency-limit",
      reason:
        "거절 비율이 아니라 지연으로 보내는 양을 맞출 때. 동시에 처리 중인 요청 수의 한도를 지연 변화로 고칩니다.",
    },
  ],
};
