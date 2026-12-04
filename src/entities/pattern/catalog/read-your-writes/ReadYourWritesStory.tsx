import { ReadYourWritesScene } from "@/entities/pattern/catalog/read-your-writes/ReadYourWritesScene";
import { STORY } from "@/entities/pattern/catalog/read-your-writes/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded PostgreSQL 17 case. */
export function ReadYourWritesStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ReadYourWritesScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
