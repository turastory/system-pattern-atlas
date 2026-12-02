import { WriteSkewScene } from "@/entities/pattern/catalog/write-skew/WriteSkewScene";
import { STORY } from "@/entities/pattern/catalog/write-skew/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the model. */
export function WriteSkewStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <WriteSkewScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
