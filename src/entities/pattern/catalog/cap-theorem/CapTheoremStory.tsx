import { CapTheoremScene } from "@/entities/pattern/catalog/cap-theorem/CapTheoremScene";
import { STORY } from "@/entities/pattern/catalog/cap-theorem/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed model run. */
export function CapTheoremStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CapTheoremScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
