import { CrdbRunScene } from "@/entities/pattern/catalog/hybrid-logical-clock/CrdbRunScene";
import { HlcScene } from "@/entities/pattern/catalog/hybrid-logical-clock/HlcScene";
import { STORY } from "@/entities/pattern/catalog/hybrid-logical-clock/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model runs of three clocks, then the recorded CockroachDB run. */
export function HybridLogicalClockStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "crdb" ? <CrdbRunScene /> : <HlcScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
