/**
 * The switch of a blue-green deployment as an edit of nginx.conf: the `map $host $live` block
 * names the environment that gets traffic. The recorded runs on this page rendered every config
 * they switched to with `switchTo`, then sent nginx a reload.
 */
export type Color = "blue" | "green";

const LIVE = /(map \$host \$live \{\s*default )(blue|green)(;)/;

/** The environment the config sends traffic to. */
export function liveColor(conf: string): Color {
  const found = LIVE.exec(conf);
  if (!found) throw new Error("no `map $host $live` block with a default");
  return found[2] as Color;
}

/** The same config with traffic sent to `color`. Switching back is `switchTo(conf, "blue")`. */
export function switchTo(conf: string, color: Color): string {
  liveColor(conf);
  return conf.replace(LIVE, `$1${color}$3`);
}

export function idle(live: Color): Color {
  return live === "blue" ? "green" : "blue";
}

/**
 * When the old environment may stop after a switch. Stopping it while requests the router sent
 * before the switch are still running fails those requests; waiting forever keeps paying for two
 * environments. Stop once nothing is running, or once the drain timeout has passed.
 */
export function canStopOld(old: {
  readonly inFlight: number;
  readonly msSinceSwitch: number;
  readonly drainMs: number;
}): boolean {
  return old.inFlight === 0 || old.msSinceSwitch >= old.drainMs;
}
