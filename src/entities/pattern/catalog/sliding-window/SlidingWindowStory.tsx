import { SlidingWindowScene } from "@/entities/pattern/catalog/sliding-window/SlidingWindowScene";
import { STORY } from "@/entities/pattern/catalog/sliding-window/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the sliding window model. */
export function SlidingWindowStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SlidingWindowScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
