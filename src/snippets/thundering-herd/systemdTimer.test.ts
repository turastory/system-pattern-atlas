import { describe, expect, it } from "vitest";

import config from "@/snippets/thundering-herd/report-upload.timer?raw";

/**
 * Options of the [Timer] section, from systemd.timer(5) for systemd 262
 * https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html (read 2026-12-01).
 * RandomizedDelaySec= appeared in 229, FixedRandomDelay= in 247 and AccuracySec= in 209.
 * research/verify/thundering-herd/run.sh also loads the unit with systemd-analyze verify.
 */
const TIMER_OPTIONS: ReadonlySet<string> = new Set([
  "OnActiveSec",
  "OnBootSec",
  "OnStartupSec",
  "OnUnitActiveSec",
  "OnUnitInactiveSec",
  "OnCalendar",
  "AccuracySec",
  "RandomizedDelaySec",
  "FixedRandomDelay",
  "RandomizedOffsetSec",
  "DeferReactivation",
  "OnClockChange",
  "OnTimezoneChange",
  "Unit",
  "Persistent",
  "WakeSystem",
  "RemainAfterElapse",
]);

/** Seconds in a systemd.time(7) span such as "15min", "1s" or "2h 30min". */
function spanSec(value: string): number {
  const units: Record<string, number> = { us: 1e-6, ms: 1e-3, s: 1, sec: 1, min: 60, h: 3600 };
  let total = 0;
  for (const part of value.trim().split(/\s+/)) {
    const match = /^(\d+)(us|ms|s|sec|min|h)?$/.exec(part);
    if (!match) throw new Error(`not a time span: ${value}`);
    total += Number(match[1]) * units[match[2] ?? "s"]!;
  }
  return total;
}

function section(name: string): Record<string, string> {
  const result: Record<string, string> = {};
  let current = "";
  for (const raw of config.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const header = /^\[(.+)\]$/.exec(line);
    if (header) {
      current = header[1] ?? "";
      continue;
    }
    const [key, ...rest] = line.split("=");
    if (current === name && key) result[key] = rest.join("=");
  }
  return result;
}

const timer = section("Timer");

describe("report-upload.timer", () => {
  it("uses only documented [Timer] options", () => {
    for (const key of Object.keys(timer)) expect(TIMER_OPTIONS.has(key), key).toBe(true);
  });

  it("spreads the hourly run over 15 minutes with a stable delay per host", () => {
    expect(timer.OnCalendar).toBe("hourly");
    expect(spanSec(timer.RandomizedDelaySec ?? "")).toBe(900);
    expect(timer.FixedRandomDelay).toBe("true");
  });

  it("keeps AccuracySec far below the spread", () => {
    expect(spanSec(timer.AccuracySec ?? "")).toBeLessThan(spanSec(timer.RandomizedDelaySec ?? ""));
  });
});
