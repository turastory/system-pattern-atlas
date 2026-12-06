import { describe, expect, it } from "vitest";

import {
  APP,
  BACKENDS,
  between,
  CERT_DAYS,
  DEBUG,
  ENV,
  EVENTS,
  firing,
  firstFiringAfter,
  GRAY_BACKEND,
  PROBE,
  PROBE_HITS,
  usersBetween,
  wentPending,
} from "@/entities/pattern/catalog/black-box-monitoring/simulation";
import { firings, type Probe } from "@/snippets/black-box-monitoring/probeAlert";

describe("black-box-monitoring recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.nginx).toBe("nginx/1.30.8");
    expect(ENV.blackbox).toBe("0.30.0");
    expect(ENV.configCheck).toContain("Config file is ok");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("saw nothing wrong from inside while DNS and TLS were broken", () => {
    for (const b of BACKENDS) {
      expect(
        between(APP.up[b], 60, 240).every((p) => p.v === 1),
        b,
      ).toBe(true);
      expect(
        between(APP.userRps[b], 85, 120).every((p) => p.v === 0),
        b,
      ).toBe(true);
    }
    expect(usersBetween(60, 120)).toMatchObject({ ok: 1, dns: 1199 });
    expect(usersBetween(180, 240)).toMatchObject({ ok: 2, tls: 1198 });
    expect(DEBUG.dnsQuery).toContain("NXDOMAIN");
    expect(DEBUG.dnsHttps).toContain("no such host");
    expect(DEBUG.tls).toContain("certificate has expired");
  });

  it("alerted from outside, faster on the shorter interval", () => {
    expect(
      firstFiringAfter("ProbeFailingNoFor", "probe_dns", EVENTS.dnsBreak, "10.231.0.53"),
    ).toBeCloseTo(6.46, 1);
    expect(firstFiringAfter("ProbeFailingNoFor", "probe_15s", EVENTS.dnsBreak)).toBeCloseTo(
      11.49,
      1,
    );
    expect(firstFiringAfter("ProbeFailingNoFor", "probe_60s", EVENTS.dnsBreak)).toBeGreaterThan(
      EVENTS.dnsFix - EVENTS.dnsBreak,
    );
    expect(firstFiringAfter("ProbeFailingNoFor", "probe_15s", EVENTS.outageStart)).toBeCloseTo(
      11.47,
      1,
    );
    expect(firstFiringAfter("ProbeFailingNoFor", "probe_60s", EVENTS.outageStart)).toBeCloseTo(
      61.76,
      1,
    );
  });

  it("read the certificate's days left and missed it while TLS failed", () => {
    const before = between(CERT_DAYS, 255, 300).map((p) => p.v);
    expect(before.every((d) => Math.abs(d - 90) < 0.01)).toBe(true);
    expect(between(CERT_DAYS, 315, 315)[0]!.v).toBeCloseTo(10, 2);
    expect(between(CERT_DAYS, 195, 250)).toHaveLength(0);
    expect(wentPending("CertExpiringSoon", "probe_15s", EVENTS.certSoon, 720)).toBe(true);
    expect(firing("CertExpiringSoon", "probe_15s")).toEqual([]);
  });

  it("missed the gray backend from the public address", () => {
    expect(PROBE_HITS).toBe("bb-app-1:8080:15");
    expect(GRAY_BACKEND).toBe("bb-app-3");
    expect(between(PROBE.public15, 300, 390).every((p) => p.v === 1)).toBe(true);
    expect(between(PROBE.public60, 300, 390).every((p) => p.v === 1)).toBe(true);
    expect(usersBetween(300, 390)).toMatchObject({ ok: 1110, http5xx: 690 });
    expect(between(APP.errorRatio["bb-app-3"], 320, 390).every((p) => p.v === 1)).toBe(true);
    expect(
      firstFiringAfter(
        "ProbeFailingNoFor",
        "probe_instance",
        EVENTS.grayStart,
        "http://bb-app-3:8080/",
      ),
    ).toBeCloseTo(11.84, 1);
  });

  it("let for: 30s filter the single failure only on the 15 s probe", () => {
    expect(firing("ProbeFailing", "probe_15s").some(([from]) => from > 420 && from < 540)).toBe(
      false,
    );
    expect(wentPending("ProbeFailing", "probe_15s", 420, 460)).toBe(true);
    expect(firing("ProbeFailing", "probe_60s").some(([from]) => from > 420 && from < 540)).toBe(
      true,
    );
  });

  it("matches the snippet's alert model on the recorded 15 s probe", () => {
    const samples: Probe[] = between(PROBE.public15, 520, 700).map((p) => ({
      atS: p.s,
      isSuccess: p.v === 1,
    }));
    const [first] = firings(samples, { forS: 30, evalS: 5 }, 700);
    const recorded = firstFiringAfter("ProbeFailing", "probe_15s", EVENTS.outageStart)!;
    expect(first!.fromS - EVENTS.outageStart).toBeGreaterThan(30);
    expect(Math.abs(first!.fromS - EVENTS.outageStart - recorded)).toBeLessThanOrEqual(5);
  });
});
