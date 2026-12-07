import { SolidScene } from "@/entities/pattern/catalog/solid/SolidScene";
import { STORY } from "@/entities/pattern/catalog/solid/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: one recorded Go run per principle. */
export function SolidStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SolidScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
