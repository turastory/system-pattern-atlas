import { GrayFailureScene } from "@/entities/pattern/catalog/gray-failure/GrayFailureScene";
import { STORY } from "@/entities/pattern/catalog/gray-failure/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the gray failure model. */
export function GrayFailureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GrayFailureScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
