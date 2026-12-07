import { MitigateFirstScene } from "@/entities/pattern/catalog/mitigate-first/MitigateFirstScene";
import { STORY } from "@/entities/pattern/catalog/mitigate-first/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded responses to a bad release behind nginx. */
export function MitigateFirstStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MitigateFirstScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
