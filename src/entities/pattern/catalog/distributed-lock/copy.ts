import type { LaneId, SceneId } from "@/entities/pattern/catalog/distributed-lock/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the distributed-lock scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "분산 락 실행 기록",
    header: {
      nx: "Redis 7.4, SET job NX (만료 없음)",
      del: "SET NX PX 2000, A는 DEL로 해제",
      lua: "같은 실행, A는 release.lua로 해제",
      failover: "replica를 끊은 채 primary 장애 조치",
      redlock: "Redlock, Redis 5대 중 r5 멈춤",
      fenced: "etcd 잠금, 저장소가 토큰 검사",
    } satisfies Record<SceneId, string>,
    lane: (lane: LaneId, scene: SceneId) =>
      lane === "redis"
        ? scene === "redlock"
          ? "r1..5"
          : "Redis"
        : lane === "store"
          ? "저장소"
          : lane,
    span: { stopped: "멈춤", killed: "죽음", cut: "끊김" } as Record<string, string>,
    mark: { promoted: "승격" } as Record<string, string>,
    refused: "거절",
    seconds: (seconds: string) => `${seconds}초`,
    outcome: {
      nx: "A가 죽어도 잠금이 남음",
      del: "A가 B의 잠금을 지워 B와 C가 함께 보유",
      lua: "A의 해제는 0, B의 잠금은 남음",
      failover: "A와 B가 모두 잠금을 얻음",
      redlock: "멈췄던 A가 B의 쓰기를 덮어씀",
      fenced: "옛 토큰의 쓰기를 저장소가 거절",
    } satisfies Record<SceneId, string>,
    thumb: { both: "둘 다 보유" },
  },
  en: {
    title: "Distributed lock runs",
    header: {
      nx: "Redis 7.4, SET job NX (no expiry)",
      del: "SET NX PX 2000, A releases with DEL",
      lua: "Same run, A releases with release.lua",
      failover: "Primary fails over, replica cut off",
      redlock: "Redlock, five Redis, r5 paused",
      fenced: "etcd lock, the store checks tokens",
    } satisfies Record<SceneId, string>,
    lane: (lane: LaneId, scene: SceneId) =>
      lane === "redis" ? (scene === "redlock" ? "r1..5" : "Redis") : lane,
    span: { stopped: "stopped", killed: "killed", cut: "cut off" } as Record<string, string>,
    mark: { promoted: "promoted" } as Record<string, string>,
    refused: "refused",
    seconds: (seconds: string) => `${seconds} s`,
    outcome: {
      nx: "A is dead but the lock stays",
      del: "A deleted B's lock, B and C both hold it",
      lua: "A's release returns 0, B keeps the lock",
      failover: "Both A and B got the lock",
      redlock: "Stopped A overwrites B's write",
      fenced: "The store refuses the old token",
    } satisfies Record<SceneId, string>,
    thumb: { both: "both hold it" },
  },
} as const satisfies Record<Locale, unknown>;
