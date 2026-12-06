import type { SceneId } from "@/entities/pattern/catalog/use-method/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the use-method scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "USE 방법 로컬 실행 기록",
    thumbTitle: "평균이 비슷한 두 CPU 부하의 100ms 사용률과 스로틀링",
    header: {
      average: "CPU 1개 할당, 1초마다 읽은 사용률",
      throttle: "100ms마다 읽은 사용률과 스로틀된 주기",
      psi: "세 실행의 사용률, 스로틀 비율, cpu.pressure",
      memory: "메모리 64MiB 제한, 캐시 48MiB 뒤 8MiB씩 할당",
      pool: "커넥션 4개 풀, 한 번에 50ms, 초당 최대 80명",
    } satisfies Record<SceneId, string>,
    steady: "고른 부하",
    burst: "몰린 부하",
    wide: "몰린 부하, CPU 4개",
    avgOutcome: (steady: string, burst: string) => `평균 사용률 ${steady}, ${burst}`,
    wallOutcome: (steady: string, burst: string) =>
      `한 번의 일 p50: 6ms 일에 ${steady}, 40ms 일에 ${burst}`,
    quota: "할당량",
    throttledMark: "스로틀",
    throttleOutcome: (n: number, of: number, p50: string) => `스로틀 ${n}/${of}주기, 일 p50 ${p50}`,
    wideOutcome: (p50: string) => `CPU 4개: 스로틀 0, 일 p50 ${p50}`,
    cols: { utilization: "사용률", throttled: "스로틀 비율", pressure: "cpu.pressure" },
    memLimit: "memory.max",
    memCurrent: "memory.current",
    oom: "OOM kill",
    alloc: (mib: number) => `${mib}MiB`,
    memOutcome: (events: number, kills: number) => `max 이벤트 ${events}번, oom_kill ${kills}`,
    memPressure: (ms: string) => `memory.pressure some 합계 ${ms}`,
    inUse: "사용 중",
    waiting: "대기",
    poolRow: (rate: number) => `초당 ${rate}명`,
    poolOutcome: (u: string, w: string, t: number) =>
      `사용률 ${u}, 평균 대기 ${w}명, 타임아웃 ${t}`,
    axisS: (s: number) => `${s}초`,
  },
  en: {
    title: "USE method local runs",
    thumbTitle: "100 ms CPU use and throttling of two loads with similar averages",
    header: {
      average: "1 CPU quota, utilization read every 1 s",
      throttle: "Utilization and throttled periods every 100 ms",
      psi: "Utilization, throttling, cpu.pressure by run",
      memory: "64 MiB memory limit, 48 MiB cache, then 8 MiB steps",
      pool: "Pool of 4, 50 ms per use, at most 80 callers/s",
    } satisfies Record<SceneId, string>,
    steady: "steady",
    burst: "bursty",
    wide: "bursty, 4 CPUs",
    avgOutcome: (steady: string, burst: string) => `average utilization ${steady}, ${burst}`,
    wallOutcome: (steady: string, burst: string) =>
      `work p50: ${steady} for 6 ms, ${burst} for 40 ms`,
    quota: "quota",
    throttledMark: "throttled",
    throttleOutcome: (n: number, of: number, p50: string) =>
      `throttled ${n}/${of} periods, work p50 ${p50}`,
    wideOutcome: (p50: string) => `4 CPUs: no throttling, work p50 ${p50}`,
    cols: { utilization: "utilization", throttled: "throttled", pressure: "cpu.pressure" },
    memLimit: "memory.max",
    memCurrent: "memory.current",
    oom: "OOM kill",
    alloc: (mib: number) => `${mib} MiB`,
    memOutcome: (events: number, kills: number) => `${events} max events, oom_kill ${kills}`,
    memPressure: (ms: string) => `memory.pressure some total ${ms}`,
    inUse: "in use",
    waiting: "waiting",
    poolRow: (rate: number) => `${rate} callers/s`,
    poolOutcome: (u: string, w: string, t: number) =>
      `utilization ${u}, ${w} waiting on average, ${t} timeouts`,
    axisS: (s: number) => `${s} s`,
  },
} as const satisfies Record<Locale, unknown>;
