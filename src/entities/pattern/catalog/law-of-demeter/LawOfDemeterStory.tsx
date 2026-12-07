import { LawOfDemeterScene } from "@/entities/pattern/catalog/law-of-demeter/LawOfDemeterScene";
import { STORY } from "@/entities/pattern/catalog/law-of-demeter/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the shop lab. */
export function LawOfDemeterStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LawOfDemeterScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
