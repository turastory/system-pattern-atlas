import { CanaryScene } from "@/entities/pattern/catalog/canary-release/CanaryScene";
import { STORY } from "@/entities/pattern/catalog/canary-release/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of a canary behind nginx split_clients. */
export function CanaryReleaseStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CanaryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
