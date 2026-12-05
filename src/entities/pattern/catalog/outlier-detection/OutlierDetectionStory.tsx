import { OutlierDetectionScene } from "@/entities/pattern/catalog/outlier-detection/OutlierDetectionScene";
import { STORY } from "@/entities/pattern/catalog/outlier-detection/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: Envoy outlier detection recorded against five backends. */
export function OutlierDetectionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <OutlierDetectionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
