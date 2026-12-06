import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/use-method.tsv
// 수치는 research/verify/use-method에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (colima VM 4 vCPU, Linux 6.8, cgroup v2, 다른 컨테이너와 VM을 함께 씀).
export const guide: PatternGuide = {
  origin:
    "Brendan Gregg가 흔한 성능 문제를 빠르게 푸는 법을 가르치려고 만들었고, 2012년 ACM Queue의 글 Thinking Methodically about Performance로 실었습니다.",
  whenToUse: [
    "성능 문제의 병목을 빠르게 좁힐 때. Gregg는 USE의 강점이 속도와 가시성이라고 적습니다. 모든 자원을 훑으므로 놓치는 문제가 적습니다.",
    "CPU limit을 건 컨테이너가 평균은 낮은데 느릴 때. 사용률 옆에 스로틀된 주기의 비율과 cpu.pressure를 봅니다. 기록한 로컬 실행에서 사용률 64.5%인 컨테이너가 주기의 39.7%에서 스로틀됐고, cpu.pressure some은 21.0%였습니다.",
    "인프라 자원을 같은 틀로 대시보드에 올릴 때. Grafana 문서는 USE가 CPU, 메모리, 네트워크 장치 같은 하드웨어 자원에 가장 잘 맞는다고 적습니다. node_exporter의 node-mixin에는 USE Method / Node와 USE Method / Cluster 대시보드가 있습니다.",
  ],
  whenNotToUse: [
    "사용자가 겪는 지연과 실패를 볼 때. Gregg는 USE가 병목과 오류 같은 일부 유형의 문제만 찾는다고 적습니다. Grafana 문서는 원인보다 증상에 알림을 걸라며 알림은 RED 대시보드에서 걸라고 합니다.",
    "사용률 평균만 볼 때. Gregg는 사용률 70%가 짧은 100% 구간을 가릴 수 있다고 적습니다. 기록한 로컬 실행에서 평균 57.5%와 64.5%인 두 부하 가운데 한쪽만 스로틀됐고, 그쪽의 40ms 계산은 중앙값 92.9ms가 걸렸습니다.",
    "머신 전체 지표로 컨테이너 하나를 판단할 때. /proc/pressure는 머신 전체의 기다림을 셉니다. node-mixin은 CPU 포화도 패널을 CPU당 load1로 그리면서, 이 패널이 쓸모 있는지 묻는 TODO 주석을 남겨 두었습니다. Gregg의 Linux 체크리스트는 load average가 I/O를 기다리는 작업도 세므로 CPU 지표에서 뺐습니다. 컨테이너는 자기 cgroup의 cpu.stat과 cpu.pressure로 봅니다.",
  ],
  cases: [
    {
      title: "Brendan Gregg: Linux 성능 체크리스트",
      scenario:
        "자원과 세 질문마다 볼 명령과 값을 표로 둡니다. CPU 포화도는 vmstat의 r이 CPU 수를 넘는지, sar -q의 runq-sz, 프로세스별 /proc/PID/schedstat의 실행 대기 시간으로 봅니다. 메모리 포화도는 스와핑, 페이지 스캔, OOM killer 기록으로 보고, 파일 디스크립터의 오류는 EMFILE을 돌려준 시스템 호출로 셉니다.",
      sourceLabel: "Brendan Gregg: USE Method: Linux Performance Checklist",
      sourceUrl: "https://www.brendangregg.com/USEmethod/use-linux.html",
    },
    {
      title: "node_exporter node-mixin: USE Method 대시보드",
      scenario:
        "노드와 클러스터의 자원을 USE로 그리는 Grafana 대시보드입니다. CPU, 메모리, 네트워크, 디스크 IO마다 사용률과 포화도 패널을 둡니다. 포화도로 CPU는 CPU당 load1, 메모리는 주요 페이지 폴트, 네트워크는 수신과 송신 드롭, 디스크는 가중 IO 시간을 씁니다.",
      sourceLabel: "GitHub: prometheus/node_exporter docs/node-mixin/dashboards/use.libsonnet",
      sourceUrl:
        "https://github.com/prometheus/node_exporter/blob/master/docs/node-mixin/dashboards/use.libsonnet",
    },
    {
      title: "cAdvisor와 Kubernetes: CPU 스로틀링과 OOM 지표",
      scenario:
        "Kubernetes 문서는 CPU limit이 CPU 스로틀링으로, 메모리 limit이 OOM kill로 지켜진다고 적습니다. cAdvisor는 컨테이너마다 지난 강제 주기 수 container_cpu_cfs_periods_total, 스로틀된 주기 수 container_cpu_cfs_throttled_periods_total, 스로틀된 시간, OOM 이벤트 수 container_oom_events_total을 냅니다.",
      sourceLabel: "cAdvisor: Prometheus container metrics",
      sourceUrl: "https://github.com/google/cadvisor/blob/master/docs/storage/prometheus.md",
    },
    {
      title: "systemd-oomd: PSI로 메모리 포화 감시",
      scenario:
        "cgroup v2와 PSI로 시스템과 cgroup의 압력을 주기적으로 읽고, 설정한 한도를 넘으면 cgroup 하나를 골라 종료합니다. 문서는 제대로 동작하려면 스왑을 켜 두라고 권합니다.",
      sourceLabel: "systemd: systemd-oomd.service(8)",
      sourceUrl:
        "https://www.freedesktop.org/software/systemd/man/latest/systemd-oomd.service.html",
    },
  ],
  alternatives: [
    {
      name: "RED 방법",
      slug: "red-method",
      reason:
        "같은 시스템을 요청 쪽에서 봅니다. Tom Wilkie는 USE가 서비스보다 하드웨어와 네트워크, 디스크에 맞는다고 보고 마이크로서비스를 위해 RED를 만들었습니다.",
    },
    {
      name: "네 가지 황금 신호",
      slug: "golden-signals",
      reason:
        "포화도를 요청 지표와 함께 봅니다. Google SRE 책은 많은 시스템이 사용률 100%에 이르기 전에 느려지므로 사용률 목표가 꼭 필요하다고 적습니다.",
    },
    {
      name: "커넥션 풀 고갈",
      slug: "connection-pool-exhaustion",
      reason:
        "풀의 포화가 오류로 넘어간 상태입니다. 기록한 로컬 실행에서 처리할 수 있는 양의 125%가 몰린 풀은 20초 동안 획득 타임아웃 252건을 냈습니다.",
    },
  ],
};
