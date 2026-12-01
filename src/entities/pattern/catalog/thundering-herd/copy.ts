import type { Locale } from "@/shared/i18n/locale";

/** Words on the thundering herd stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "썬더링 허드 시뮬레이션",
    hosts: (count: number) => `호스트 ${count}`,
    service: (perSecond: number) => `서비스 ${perSecond}/s`,
    queue: (length: number, limit: number) => `대기열 ${length}/${limit}`,
    steps: { elapse: "정각", calls: "동시 호출", queue: "대기열 가득", reject: "거절" },
    rejected: "503 응답",
    peak: "초당 최대 도착",
    sameDelay: "지난 정각과 같은 지연",
    binsTitle: "정각부터 초마다 서비스에 도착한 호출",
    status: {
      herd: "몰림",
      failed: (count: number) => `끝, ${count}건 503`,
      done: (time: string) => `끝, 정각 뒤 ${time}에 모두 성공`,
    },
    legendAccepted: "받은 호출",
    legendRejected: "503",
    legendCapacity: "처리량",
    modelSpec: "재시도 없음  tick 100ms",
    modelTip:
      "이 시뮬레이션에서 호스트는 정각에 호출을 한 번 보냅니다. 서비스는 초당 capacity/s건을 도착 순서대로 처리하고, queue limit만큼 기다리고 있으면 새 호출에 바로 503을 돌려줍니다. 거절된 호출은 다시 보내지 않습니다. 숫자는 이 모델의 결과이고 측정값이 아닙니다.",
    timerTitle: "systemd 타이머",
    timerTip: "모든 호스트가 같은 report-upload.timer(OnCalendar=hourly)를 씁니다.",
    delay: "무작위 지연",
    delayTip:
      "타이머가 만료되면 0부터 이 값 사이에서 고르게 고른 시간만큼 늦게 실행합니다. systemd 문서는 이 설정을 한 시스템 안의 혼잡을 막는 용도로 설명하고, 여러 호스트가 원격 서비스에 몰리는 경우에는 systemd 258의 RandomizedOffsetSec=가 가장 쓸모 있다고 적습니다.",
    off: "끔",
    fixed: "호스트마다 고정",
    fixedSpec: "FixedRandomDelay=true",
    fixedTip:
      "지연을 머신 ID, 사용자, 유닛 이름에서 정해 매번 같게 둡니다(systemd 247부터). 이 시뮬레이션은 호스트 이름을 FNV-1a로 해시하므로 systemd(SipHash-2-4)와 다른 지연이 나옵니다.",
    nextHour: "다음 정각 실행",
    nextHourTip:
      "같은 타이머를 한 시간 뒤에 다시 실행합니다. FixedRandomDelay가 꺼져 있으면 호스트마다 지연을 새로 고릅니다.",
    fleetTitle: "호스트와 서비스",
    fleetTip: "이 시뮬레이션의 조건입니다. 실제 설정 이름이 없습니다.",
    hostsLabel: "호스트 수",
    capacityLabel: "서비스 처리량",
    queueLabel: "대기열 한도",
    perSecond: (count: number) => `${count}/s`,
    related: "관련 항목",
    links: {
      jitter: "지터",
      "retry-storm": "재시도 폭주",
      "cache-stampede": "캐시 스탬피드",
    },
  },
  en: {
    title: "Thundering herd simulation",
    hosts: (count: number) => `${count} hosts`,
    service: (perSecond: number) => `Service ${perSecond}/s`,
    queue: (length: number, limit: number) => `queue ${length}/${limit}`,
    steps: { elapse: "Top of hour", calls: "Call at once", queue: "Queue full", reject: "Reject" },
    rejected: "503 responses",
    peak: "Peak per second",
    sameDelay: "Same delay as last hour",
    binsTitle: "Calls reaching the service per second, from the top of the hour",
    status: {
      herd: "herd",
      failed: (count: number) => `done, ${count} got 503`,
      done: (time: string) => `done, all succeeded ${time} after the hour`,
    },
    legendAccepted: "Call accepted",
    legendRejected: "503",
    legendCapacity: "Capacity",
    modelSpec: "no retries  tick 100ms",
    modelTip:
      "In this simulation each host sends one call at the calendar time. The service handles capacity/s calls a second in arrival order and answers 503 at once while queue limit calls are already waiting. Rejected calls are not sent again. The numbers come from this model, not from measurements.",
    timerTitle: "systemd timer",
    timerTip: "Every host runs the same report-upload.timer (OnCalendar=hourly).",
    delay: "Random delay",
    delayTip:
      "When the timer elapses, the run waits an evenly distributed time between 0 and this value. The systemd docs describe this setting as avoiding congestion on the local system; for a fleet of clients converging on a remote service they name RandomizedOffsetSec= (systemd 258) as most useful.",
    off: "off",
    fixed: "Fixed per host",
    fixedSpec: "FixedRandomDelay=true",
    fixedTip:
      "Derives the delay from the machine ID, the user and the unit name, so it stays the same on every run (since systemd 247). This simulation hashes the host name with FNV-1a, so its delays differ from systemd's (SipHash-2-4).",
    nextHour: "Run the next hour",
    nextHourTip:
      "Runs the same timer an hour later. With FixedRandomDelay off, every host draws a new delay.",
    fleetTitle: "Hosts and service",
    fleetTip: "Conditions of this simulation. They have no real config name.",
    hostsLabel: "Hosts",
    capacityLabel: "Service capacity",
    queueLabel: "Queue limit",
    perSecond: (count: number) => `${count}/s`,
    related: "Related",
    links: {
      jitter: "Jitter",
      "retry-storm": "Retry storm",
      "cache-stampede": "Cache stampede",
    },
  },
} as const satisfies Record<Locale, unknown>;
