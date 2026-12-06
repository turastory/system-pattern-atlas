import { NPlusOneScene } from "@/entities/pattern/catalog/n-plus-one/NPlusOneScene";
import { STORY } from "@/entities/pattern/catalog/n-plus-one/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs. */
export function NPlusOneStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <NPlusOneScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
