import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/resource-requests-limits.tsv
// 수치는 research/verify/resource-requests-limits에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (k3s v1.34.2 노드 1개, cgroup v2, Go 1.26 앱, 부하는 노드에서 파드 IP로 보냈습니다).
export const guide: PatternGuide = {
  whenToUse: [
    "여러 워크로드가 노드를 나눠 쓸 때. 스케줄러는 요청값의 합으로 노드에 파드를 놓고, CPU 경합이 생기면 요청값이 큰 컨테이너가 CPU 시간을 더 받습니다. 노드에 여유가 있으면 요청값보다 더 쓸 수 있습니다.",
    "노드 메모리가 모자랄 때 지킬 파드를 정해야 할 때. kubelet은 요청값보다 많이 쓰는 파드부터 축출하고, 요청값 안에서 쓰는 Guaranteed와 Burstable 파드를 마지막에 고릅니다. 커널 OOM 킬러가 고를 때는 메모리 사용 비율에 QoS 클래스로 정한 oom_score_adj를 더합니다.",
    "한 컨테이너의 메모리 누수가 노드 전체로 번지면 안 될 때. 메모리 제한을 넘으면 커널은 그 컨테이너의 프로세스를 멈춥니다. 그 프로세스가 PID 1이면 컨테이너가 OOMKilled로 끝나고, 재시작할 수 있는 컨테이너면 kubelet이 다시 시작합니다.",
    "HPA로 CPU 사용률 기준 스케일을 할 때. 사용률은 사용량을 CPU 요청값으로 나눈 값이라 요청값이 없으면 HPA가 계산하지 못합니다.",
  ],
  whenNotToUse: [
    "지연에 민감한 서비스의 CPU 제한을 평균 사용량에 맞춰 잡을 때. CPU 제한은 100ms 주기마다 쓸 시간을 정하고, 다 쓰면 남은 주기 동안 실행을 완전히 멈춥니다. 평균은 제한보다 한참 낮아도 짧은 몰림이 주기의 할당량을 넘으면 꼬리 지연이 커집니다.",
    "요청값을 실제 사용량보다 크게 잡을 때. 스케줄러는 실제 사용량이 아니라 요청값의 합을 봅니다. 노드가 한가해도 요청값이 할당 가능량을 넘으면 파드는 Pending으로 남습니다.",
    "런타임이 CPU 제한을 모르는 채로 둘 때. Go 1.24 이하는 GOMAXPROCS를 노드의 논리 CPU 수로 정해, 제한보다 많은 스레드가 할당량을 빨리 쓰고 스로틀링됩니다. Go 1.25부터는 cgroup CPU 제한을 읽어 기본값을 정하지만, go.mod의 go 버전이 1.24 이하면 예전처럼 동작합니다.",
  ],
  cases: [
    {
      title: "Indeed의 CPU 스로틀링",
      scenario:
        "컨테이너가 CPU를 적게 쓰는데도 크게 스로틀링됐고, 높은 응답 시간은 스로틀링이 많은 시기와 겹쳤습니다. 원인은 리눅스 4.18의 CFS 할당량 만료 변경이었고, 수정이 5.4 이후 커널에 들어간 뒤 한 애플리케이션의 최악 응답 시간이 2초 넘게에서 30ms로 줄었습니다.",
      sourceLabel: "Indeed Engineering: Unthrottled: Fixing CPU Limits in the Cloud",
      sourceUrl:
        "https://engineering.indeedblog.com/blog/2019/12/unthrottled-fixing-cpu-limits-in-the-cloud/",
    },
    {
      title: "Uber automaxprocs",
      scenario:
        "컨테이너 CPU 할당량에 맞춰 GOMAXPROCS를 정하는 라이브러리입니다. 200% 할당량의 Uber 내부 로드 밸런서에서 GOMAXPROCS 2는 P99.9 26.38ms, 기본값 24는 76.19ms였고 처리량도 줄었습니다.",
      sourceLabel: "GitHub: uber-go/automaxprocs",
      sourceUrl: "https://github.com/uber-go/automaxprocs",
    },
    {
      title: "Go 1.25 컨테이너 인식 GOMAXPROCS",
      scenario:
        "리눅스에서 cgroup CPU 제한이 논리 CPU 수보다 낮으면 GOMAXPROCS 기본값을 그 제한으로 올림해 정하고, 제한이 바뀌면 주기적으로 갱신합니다. CPU 요청값은 보지 않습니다.",
      sourceLabel: "Go Blog: Container-aware GOMAXPROCS",
      sourceUrl: "https://go.dev/blog/container-aware-gomaxprocs",
    },
  ],
  alternatives: [
    {
      name: "시끄러운 이웃",
      slug: "noisy-neighbor",
      reason:
        "요청값과 제한은 같은 노드의 다른 파드 몫을 침범하지 못하게 합니다. 남는 CPU를 쓰게 둘지, 제한으로 막을지가 이웃 문제와 꼬리 지연 사이의 선택입니다.",
    },
    {
      name: "수평 파드 오토스케일러",
      slug: "horizontal-pod-autoscaler",
      reason:
        "HPA의 CPU 사용률은 요청값 대비 사용량입니다. 요청값을 정해야 HPA가 파드 수를 바꿉니다.",
    },
  ],
};
