import { BlueGreenScene } from "@/entities/pattern/catalog/blue-green/BlueGreenScene";
import { STORY } from "@/entities/pattern/catalog/blue-green/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of two app environments behind nginx. */
export function BlueGreenStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BlueGreenScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
