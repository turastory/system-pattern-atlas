import { STORY } from "@/entities/pattern/catalog/write-ahead-log/story";
import { WriteAheadLogScene } from "@/entities/pattern/catalog/write-ahead-log/WriteAheadLogScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the model. */
export function WriteAheadLogStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <WriteAheadLogScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
