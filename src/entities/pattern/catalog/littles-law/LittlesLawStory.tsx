import { LittlesLawScene } from "@/entities/pattern/catalog/littles-law/LittlesLawScene";
import { STORY } from "@/entities/pattern/catalog/littles-law/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: a constructed example, then recorded runs of an httptest server. */
export function LittlesLawStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LittlesLawScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
