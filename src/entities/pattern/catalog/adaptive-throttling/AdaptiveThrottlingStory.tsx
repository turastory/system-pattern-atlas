import { STORY } from "@/entities/pattern/catalog/adaptive-throttling/story";
import { ThrottleScene } from "@/entities/pattern/catalog/adaptive-throttling/ThrottleScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the throttling model. */
export function AdaptiveThrottlingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ThrottleScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
