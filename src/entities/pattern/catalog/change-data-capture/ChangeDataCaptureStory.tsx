import { ChangeDataCaptureScene } from "@/entities/pattern/catalog/change-data-capture/ChangeDataCaptureScene";
import { STORY } from "@/entities/pattern/catalog/change-data-capture/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the change data capture model. */
export function ChangeDataCaptureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ChangeDataCaptureScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
