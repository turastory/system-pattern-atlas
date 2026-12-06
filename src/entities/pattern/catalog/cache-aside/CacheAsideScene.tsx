import { COPY, VIEW_COPY } from "@/entities/pattern/catalog/cache-aside/copy";
import { RunView } from "@/entities/pattern/catalog/cache-aside/RunViews";
import { CACHE_RUNS, type SceneId } from "@/entities/pattern/catalog/cache-aside/simulation";
import { SCENE_TIMING } from "@/entities/pattern/catalog/cache-aside/stage";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const GOOD: readonly SceneId[] = ["fill", "lease"];

/** One chapter's scene: a recorded cache-aside run, looping. Reduced motion holds the end. */
export function CacheAsideScene({ scene }: { readonly scene: SceneId }) {
  const locale = useLocale();
  const copy = COPY[locale];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  return (
    <RunView
      run={CACHE_RUNS[scene]}
      progress={Math.min(1, elapsed / SCENE_TIMING.playMs)}
      title={copy.title}
      header={copy.header[scene]}
      outcome={copy.outcome[scene]}
      outcomeTone={GOOD.includes(scene) ? "probe" : "fail"}
      copy={VIEW_COPY[locale]}
    />
  );
}
