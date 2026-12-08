import { TrunkBasedDevelopmentScene } from "@/entities/pattern/catalog/trunk-based-development/TrunkBasedDevelopmentScene";
import { STORY } from "@/entities/pattern/catalog/trunk-based-development/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying the recorded git histories of the constructed shop. */
export function TrunkBasedDevelopmentStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TrunkBasedDevelopmentScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
