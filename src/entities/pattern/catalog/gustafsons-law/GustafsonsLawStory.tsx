import { GustafsonScene } from "@/entities/pattern/catalog/gustafsons-law/GustafsonScene";
import { STORY } from "@/entities/pattern/catalog/gustafsons-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded fork-join runs at fixed and scaled sizes. */
export function GustafsonsLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GustafsonScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
