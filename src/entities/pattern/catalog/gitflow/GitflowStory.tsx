import { GitflowScene } from "@/entities/pattern/catalog/gitflow/GitflowScene";
import { STORY } from "@/entities/pattern/catalog/gitflow/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying the recorded git histories of the constructed shop. */
export function GitflowStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GitflowScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
