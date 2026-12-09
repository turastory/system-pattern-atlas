import { FleetScene } from "@/entities/pattern/catalog/snowflake-server/FleetScene";
import { STORY } from "@/entities/pattern/catalog/snowflake-server/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each sweeping a recorded run of the fleet model. */
export function SnowflakeServerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FleetScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
