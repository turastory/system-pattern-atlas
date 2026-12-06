import { RequestCoalescingScene } from "@/entities/pattern/catalog/request-coalescing/RequestCoalescingScene";
import { STORY } from "@/entities/pattern/catalog/request-coalescing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function RequestCoalescingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RequestCoalescingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
