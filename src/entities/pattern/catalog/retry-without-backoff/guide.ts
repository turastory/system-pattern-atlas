import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/retry-without-backoff.tsv
// 시뮬레이션 기록: research/verify/retry-without-backoff (go test, 가상 시계, 시드 1;
// evidence/verify/retry-without-backoff). 수치는 한 머신에서 돌린 시뮬레이션입니다.
export const guide: PatternGuide = {
  whenToUse: [
    "재시도 루프에 대기가 없거나 늘 같은 대기만 있을 때. Azure 아키텍처 센터는 서비스가 바쁘거나 쓸 수 없을 때 클라이언트의 잦은 재시도가 회복을 막고 문제를 키운다고 씁니다. 이 시뮬레이션에서 1초 장애를 주자 곧바로 다시 보낸 클라이언트는 초당 시도를 처리 용량의 약 143배까지 올렸습니다.",
    "장애가 끝났는데도 의존 서비스의 부하가 내려가지 않을 때. Marc Brooker는 재시도가 원래 문제가 풀린 뒤에도 부하를 높게 유지해 회복을 늦출 수 있다고 씁니다. 이 시뮬레이션에서 큐는 클라이언트가 이미 포기한 시도로 가득 찼고, 곧바로 재시도한 경우 서버는 처리한 7,900개를 버리며 10초까지 회복하지 못했습니다.",
    "한 클라이언트의 같은 요청이 짧은 간격으로 반복해 찍힐 때. Azure는 클라이언트 쪽에서 매우 긴 응답 시간과 반복된 연결 재시도 텔레메트리를, 서비스 쪽에서 한 클라이언트의 짧은 시간 안 여러 요청을 찾으라고 씁니다. 재시도 횟수와 요청 대비 시도 비율을 지표로 남겨 두면 장애 중에 바로 볼 수 있습니다.",
  ],
  whenNotToUse: [
    "짧은 일시 오류를 바로 한 번 더 보낼 때. 문제가 되는 것은 실패가 이어지는 동안에도 같은 빈도로 계속 보내는 경우입니다. 이 시뮬레이션에서 50ms 순간 장애는 곧바로 다시 보내도 요청 3,000개가 모두 완료됐고, 시도는 45번만 늘었습니다.",
    "백오프를 넣었으니 재시도 문제가 끝났다고 볼 때. 이 시뮬레이션에서 장애가 3초로 길어지자 상한 1초인 지수 백오프와 지터만으로는 10초까지 회복하지 못했습니다. Brooker는 다섯 층이 각자 재시도하면 데이터베이스 부하가 243배가 된다고 쓰고, 재시도를 토큰 버킷으로 제한하며, 비용이 낮은 작업은 스택의 한 지점에서만 재시도하는 것이 AWS의 모범 사례라고 씁니다.",
    "실패 원인이 요청 자체일 때. 이때는 간격이 아니라 재시도 여부가 문제입니다. Azure는 400 Bad Request처럼 잘못된 요청을 뜻하는 오류는 재시도해도 도움이 되지 않을 가능성이 높다고 씁니다.",
  ],
  cases: [
    {
      title: "AWS 2021년 12월 us-east-1: 물러나지 못한 클라이언트",
      scenario:
        "물러나지 못한 클라이언트가 네트워크 혼잡을 이어 갔습니다. 내부 네트워크의 용량을 늘리는 자동 작업이 많은 클라이언트의 예상치 못한 동작을 일으켜 연결이 몰렸습니다. 늘어난 지연이 더 많은 연결 시도와 재시도를 낳아 네트워크 장비의 혼잡이 이어졌고, 잠재된 문제 때문에 클라이언트가 충분히 물러나지 못했습니다. AWS는 그 자동 작업을 바로 멈췄고, 이 문제의 수정을 2주 안에 배포할 계획이라고 밝혔습니다.",
      sourceLabel:
        "AWS: Summary of the AWS Service Event in the Northern Virginia (US-EAST-1) Region",
      sourceUrl: "https://aws.amazon.com/message/12721/",
    },
    {
      title: "Azure 아키텍처 센터: 재시도 폭주 진단",
      scenario:
        "실패하면 곧바로, 끝없이 재시도하는 클라이언트를 안티패턴으로 듭니다. 진단 예에서 Application Insights는 짧은 시간에 의존성 연결 실패 21,000번 이상을 보여 주고, Front Door 액세스 로그 쿼리는 한 IP가 한 시간에 81,608번 연결한 것을 찾습니다. 해결책은 재시도 횟수와 기간 제한, 늘어나는 대기, 서킷 브레이커, retry-after 헤더 따르기입니다.",
      sourceLabel: "Azure Architecture Center: Retry Storm antipattern",
      sourceUrl: "https://learn.microsoft.com/en-us/azure/architecture/antipatterns/retry-storm/",
    },
    {
      title: "Kubernetes CrashLoopBackOff",
      scenario:
        "kubelet은 컨테이너 재시작에 지수 백오프를 겁니다. 종료된 컨테이너를 10초, 20초, 40초처럼 늘어나는 대기 뒤에 다시 시작하고, 대기에 300초(5분) 상한을 둡니다. 문서는 이 대기가 빠르게 반복되는 재시작이 시스템에 부담을 주는 것을 막는다고 설명합니다. 컨테이너가 10분 동안 문제없이 돌면 대기를 처음부터 다시 셉니다.",
      sourceLabel: "Kubernetes docs: Pod Lifecycle",
      sourceUrl: "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/",
    },
    {
      title: "gRPC 연결 백오프",
      scenario:
        "gRPC는 실패한 연결을 곧바로 다시 시도하지 않습니다. 네트워크나 서버에 요청이 넘치는 것을 막기 위해서입니다. 첫 대기 1초에서 시작해 실패할 때마다 1.6배로 늘리고, 120초 상한과 0.2의 지터를 둡니다.",
      sourceLabel: "gRPC: Connection Backoff Protocol",
      sourceUrl: "https://github.com/grpc/grpc/blob/master/doc/connection-backoff.md",
    },
  ],
  alternatives: [
    {
      name: "지수 백오프",
      slug: "exponential-backoff",
      reason:
        "실패할 때마다 대기를 지수로 늘려 즉시 재시도를 대신합니다. 이 시뮬레이션에서 지터와 함께 쓰자 1초 장애의 전체 시도가 867,090번에서 4,733번으로 줄었습니다.",
    },
    {
      name: "지터",
      slug: "jitter",
      reason:
        "같은 순간 실패한 클라이언트가 같은 순간 다시 보내지 않게 합니다. Brooker는 과부하나 경합이 원인이면 백오프만으로 기대만큼 돕지 못한다고 씁니다.",
    },
    {
      name: "재시도 예산",
      slug: "retry-budget",
      reason:
        "긴 장애에서 재시도 총량에 상한을 둡니다. 이 시뮬레이션에서 AWS SDK식 재시도 할당량을 더하자 3초 장애가 끝난 순간 회복했습니다.",
    },
    {
      name: "Retry-After 헤더",
      slug: "retry-after",
      reason:
        "서버가 언제 다시 보낼지 알려 줄 때 계산한 대기 대신 그 값을 씁니다. Azure는 retry-after 헤더가 오면 그 시간이 지나기 전에는 재시도하지 말라고 씁니다.",
    },
    {
      name: "재시도 폭주",
      slug: "retry-storm",
      reason:
        "백오프 없는 재시도가 장애 중에 불어난 결과입니다. 여러 층이 각자 재시도하면 시도가 층마다 곱해집니다.",
    },
  ],
};
