import { MttrScene } from "@/entities/pattern/catalog/mttr/MttrScene";
import { STORY } from "@/entities/pattern/catalog/mttr/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping model results from a generated incident log. */
export function MttrStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MttrScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
