import { ActivePassiveScene } from "@/entities/pattern/catalog/active-passive/ActivePassiveScene";
import { STORY } from "@/entities/pattern/catalog/active-passive/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: recorded PostgreSQL 17 failovers to a cold, warm and hot standby. */
export function ActivePassiveStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ActivePassiveScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
