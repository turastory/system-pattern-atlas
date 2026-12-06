import { VIEW_COPY } from "@/entities/pattern/catalog/cache-aside/copy";
import { RunView } from "@/entities/pattern/catalog/cache-aside/RunViews";
import { SCENE_TIMING } from "@/entities/pattern/catalog/cache-aside/stage";
import { COPY } from "@/entities/pattern/catalog/read-through/copy";
import {
  READ_THROUGH_RUNS,
  type SceneId,
} from "@/entities/pattern/catalog/read-through/simulation";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const BAD: readonly SceneId[] = ["noCoalesce", "bypass"];

/** One chapter's scene: a recorded read-through run, drawn with the cache-aside run views. */
export function ReadThroughScene({ scene }: { readonly scene: SceneId }) {
  const locale = useLocale();
  const copy = COPY[locale];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  return (
    <RunView
      run={READ_THROUGH_RUNS[scene]}
      progress={Math.min(1, elapsed / SCENE_TIMING.playMs)}
      title={copy.title}
      header={copy.header[scene]}
      outcome={copy.outcome[scene]}
      outcomeTone={BAD.includes(scene) ? "fail" : "probe"}
      copy={VIEW_COPY[locale]}
    />
  );
}
