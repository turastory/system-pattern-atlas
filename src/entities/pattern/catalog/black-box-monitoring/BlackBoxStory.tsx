import { BlackBoxScene } from "@/entities/pattern/catalog/black-box-monitoring/BlackBoxScene";
import { STORY } from "@/entities/pattern/catalog/black-box-monitoring/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of one recorded run probed from inside and out. */
export function BlackBoxStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BlackBoxScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
