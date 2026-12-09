import type { SceneId } from "@/entities/pattern/catalog/retry-without-backoff/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the retry-without-backoff scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "장애 동안과 뒤의 재시도",
    header: {
      blip: "50ms 순간 장애, 실패하면 곧바로 재시도",
      now: "1초 장애, 실패하면 곧바로 재시도",
      fixed: "1초 장애, 100ms마다 재시도",
      jitter: "1초 장애, 백오프와 지터(20ms부터 상한 1초)",
      long: "3초 장애, 백오프와 지터",
    } satisfies Record<SceneId, string>,
    run: {
      blip: "곧바로 재시도",
      now: "곧바로 재시도",
      fixed: "100ms마다 재시도",
      jitter: "백오프와 지터",
      longJitter: "백오프와 지터만",
      longQuota: "백오프, 지터, 재시도 할당량",
    },
    attempts: "시도/초",
    done: "완료/초",
    outage: "장애",
    seconds: (s: number) => `${s}초`,
    recovered: (s: string) => `${s}초에 회복`,
    notRecovered: "10초까지 회복 못 함",
    total: (attempts: string) => `시도 ${attempts}번`,
    thumb: { now: "곧바로", jitter: "백오프" },
  },
  en: {
    title: "Retries during and after an outage",
    header: {
      blip: "50 ms blip, retry right away",
      now: "1 s outage, retry right away",
      fixed: "1 s outage, retry every 100 ms",
      jitter: "1 s outage, backoff with jitter, 20 ms to 1 s",
      long: "3 s outage, backoff with jitter",
    } satisfies Record<SceneId, string>,
    run: {
      blip: "retry right away",
      now: "retry right away",
      fixed: "retry every 100 ms",
      jitter: "backoff and jitter",
      longJitter: "backoff and jitter only",
      longQuota: "backoff, jitter, retry quota",
    },
    attempts: "attempts/s",
    done: "done/s",
    outage: "outage",
    seconds: (s: number) => `${s} s`,
    recovered: (s: string) => `recovered at ${s} s`,
    notRecovered: "not recovered by 10 s",
    total: (attempts: string) => `${attempts} attempts`,
    thumb: { now: "right away", jitter: "backoff" },
  },
} as const satisfies Record<Locale, unknown>;
