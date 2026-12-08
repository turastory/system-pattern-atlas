import { PropertyBasedTestingScene } from "@/entities/pattern/catalog/property-based-testing/PropertyBasedTestingScene";
import { STORY } from "@/entities/pattern/catalog/property-based-testing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the property-based-testing lab. */
export function PropertyBasedTestingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <PropertyBasedTestingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
