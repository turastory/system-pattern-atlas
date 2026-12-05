import { StaticStabilityScene } from "@/entities/pattern/catalog/static-stability/StaticStabilityScene";
import { STORY } from "@/entities/pattern/catalog/static-stability/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: zone and control plane failures recorded on k3s, then the arithmetic. */
export function StaticStabilityStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StaticStabilityScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
