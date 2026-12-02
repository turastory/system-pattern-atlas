import { GracefulDegradationScene } from "@/entities/pattern/catalog/graceful-degradation/GracefulDegradationScene";
import { STORY } from "@/entities/pattern/catalog/graceful-degradation/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the graceful degradation model. */
export function GracefulDegradationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GracefulDegradationScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
