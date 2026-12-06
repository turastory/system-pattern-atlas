import type { SceneId } from "@/entities/pattern/catalog/read-through/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the read-through scenes and thumbnail. The run views take theirs from cache-aside. */
export const COPY = {
  ko: {
    title: "리드 스루 실행 기록",
    header: {
      load: "600회 get, 키 200개, 캐시는 프로세스 메모리",
      noCoalesce: "빈 키 하나에 get 50개, 합치기 끔",
      coalesce: "같은 get 50개, 합치기 켬",
      bypass: "expireAfterWrite 2초, W는 DB를 직접 바꿈",
      refresh: "만료 3초에 refreshAfterWrite 1초",
    } satisfies Record<SceneId, string>,
    outcome: {
      load: "앱은 get만 부르고 캐시가 채움",
      noCoalesce: "미스마다 로더와 DB 쿼리 하나",
      coalesce: "로드 하나를 49개 get이 기다림",
      bypass: "만료될 때까지 1007을 받음",
      refresh: "미리 다시 읽어 옛 값이 짧게 남음",
    } satisfies Record<SceneId, string>,
    thumb: { gets: "get 50", queries: (n: number) => `DB ${n}` },
  },
  en: {
    title: "Read-through runs",
    header: {
      load: "600 gets of 200 keys, cache in process",
      noCoalesce: "50 gets of one cold key, no coalescing",
      coalesce: "The same 50 gets, coalescing on",
      bypass: "expireAfterWrite 2 s, W writes the DB directly",
      refresh: "Expiry 3 s with refreshAfterWrite 1 s",
    } satisfies Record<SceneId, string>,
    outcome: {
      load: "The app only calls get; the cache fills",
      noCoalesce: "One loader call and DB query per miss",
      coalesce: "49 gets wait for one load",
      bypass: "R gets 1007 until the entry expires",
      refresh: "Reloading early shortens the stale part",
    } satisfies Record<SceneId, string>,
    thumb: { gets: "50 gets", queries: (n: number) => `DB ${n}` },
  },
} as const satisfies Record<Locale, unknown>;
