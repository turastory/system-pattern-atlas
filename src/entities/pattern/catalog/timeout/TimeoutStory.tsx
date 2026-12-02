import { STORY } from "@/entities/pattern/catalog/timeout/story";
import { TimeoutScene } from "@/entities/pattern/catalog/timeout/TimeoutScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the timeout model. */
export function TimeoutStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TimeoutScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
