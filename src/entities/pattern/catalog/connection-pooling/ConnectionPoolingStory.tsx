import { ConnectionPoolingScene } from "@/entities/pattern/catalog/connection-pooling/ConnectionPoolingScene";
import { STORY } from "@/entities/pattern/catalog/connection-pooling/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs. */
export function ConnectionPoolingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ConnectionPoolingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
