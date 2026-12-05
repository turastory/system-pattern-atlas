import type {
  BandKind,
  FlagId,
  MarkId,
  SceneId,
} from "@/entities/pattern/catalog/lease/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the lease scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "리스 실행 기록",
    header: {
      expiry: "etcd 3.6.6, TTL 5초 리스를 세 번 갱신한 뒤 멈춤",
      interval: "TTL 3초, 갱신 주기별로 1.5초 네트워크 멈춤",
      recv: "TTL 3초, 응답 도착 시각부터 셈 (응답 1초 지연)",
      send: "TTL 3초, 보낸 시각부터 세고 0.5초 여유",
      node: "k3s 1.34, kubelet의 노드 Lease",
    } satisfies Record<SceneId, string>,
    band: {
      lease: "리스",
      key: "키 있음",
      stale: "만료 뒤에도 보유",
      stall: "멈춤",
      dropped: "요청 끊김",
    } satisfies Record<BandKind, string>,
    flag: {
      granted: () => "발급",
      lastSent: () => "마지막 갱신",
      lastReply: () => "응답",
      dropped: () => "끊김",
      stopped: () => "A 물러남",
      deleted: () => "만료",
      acquired: () => "B 획득",
      gone: () => "lease gone",
      renew: (value?: string) => (value ? `+${value}초` : "renewTime"),
    } satisfies Record<FlagId, (value?: string) => string>,
    mark: {
      expiredAfter: ([s, ttl]: readonly string[]) => `마지막 갱신 뒤 ${s}초에 만료 (TTL ${ttl}초)`,
      kept: ([s]: readonly string[]) => `${s}초 주기: 유지`,
      lost: ([s]: readonly string[]) => `${s}초 주기: 잃음`,
      overlap: ([s]: readonly string[]) => `A와 B가 ${s}초 겹침`,
      ahead: ([s]: readonly string[]) => `A가 만료 ${s}초 전에 멈춤`,
      interval: ([s]: readonly string[]) => `leaseDurationSeconds ${s}`,
    } satisfies Record<MarkId, (values: readonly string[]) => string>,
    span: (seconds: string) => `${seconds}초`,
    outcome: {
      expiry: "갱신이 멈추면 TTL 뒤 키가 지워짐",
      interval: "긴 주기는 멈춤 한 번에 리스를 잃음",
      recv: "A가 B와 겹쳐 보유자로 행동",
      send: "A가 먼저 멈추고 B가 이어받음",
      node: "약 10초마다 renewTime 갱신",
    } satisfies Record<SceneId, string>,
    thumb: { holder: "보유", stopped: "물러남" },
  },
  en: {
    title: "Lease runs",
    header: {
      expiry: "etcd 3.6.6, 5 s lease renewed three times, then left",
      interval: "TTL 3 s, a 1.5 s network stall, by renewal interval",
      recv: "TTL 3 s, counted from the reply (replies 1 s late)",
      send: "TTL 3 s, counted from the send, 0.5 s margin",
      node: "k3s 1.34, the kubelet's node Lease",
    } satisfies Record<SceneId, string>,
    band: {
      lease: "lease",
      key: "key",
      stale: "acting past expiry",
      stall: "stall",
      dropped: "requests dropped",
    } satisfies Record<BandKind, string>,
    flag: {
      granted: () => "granted",
      lastSent: () => "last renewal",
      lastReply: () => "reply",
      dropped: () => "dropped",
      stopped: () => "A steps down",
      deleted: () => "expired",
      acquired: () => "B acquires",
      gone: () => "lease gone",
      renew: (value?: string) => (value ? `+${value} s` : "renewTime"),
    } satisfies Record<FlagId, (value?: string) => string>,
    mark: {
      expiredAfter: ([s, ttl]: readonly string[]) =>
        `expired ${s} s after the last renewal (TTL ${ttl} s)`,
      kept: ([s]: readonly string[]) => `every ${s} s: kept`,
      lost: ([s]: readonly string[]) => `every ${s} s: lost`,
      overlap: ([s]: readonly string[]) => `A and B overlap ${s} s`,
      ahead: ([s]: readonly string[]) => `A stops ${s} s before expiry`,
      interval: ([s]: readonly string[]) => `leaseDurationSeconds ${s}`,
    } satisfies Record<MarkId, (values: readonly string[]) => string>,
    span: (seconds: string) => `${seconds} s`,
    outcome: {
      expiry: "No renewals: the key goes after the TTL",
      interval: "A long interval loses it in one stall",
      recv: "A acts as holder alongside B",
      send: "A stops first, then B takes over",
      node: "renewTime updated about every 10 s",
    } satisfies Record<SceneId, string>,
    thumb: { holder: "holder", stopped: "stepped down" },
  },
} as const satisfies Record<Locale, unknown>;
