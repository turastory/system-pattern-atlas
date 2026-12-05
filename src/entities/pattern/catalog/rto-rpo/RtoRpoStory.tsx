import { RtoRpoScene } from "@/entities/pattern/catalog/rto-rpo/RtoRpoScene";
import { STORY } from "@/entities/pattern/catalog/rto-rpo/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: recoveries of two emulated Regions recorded on PostgreSQL 17. */
export function RtoRpoStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RtoRpoScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
