import { BackpressureScene } from "@/entities/pattern/catalog/backpressure/BackpressureScene";
import { STORY } from "@/entities/pattern/catalog/backpressure/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the backpressure model. */
export function BackpressureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BackpressureScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
