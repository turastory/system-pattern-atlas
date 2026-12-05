import { STORY } from "@/entities/pattern/catalog/write-through/story";
import { WriteThroughScene } from "@/entities/pattern/catalog/write-through/WriteThroughScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function WriteThroughStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <WriteThroughScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
