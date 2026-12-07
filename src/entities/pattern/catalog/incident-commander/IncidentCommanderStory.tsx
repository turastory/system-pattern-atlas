import { IncidentCommanderScene } from "@/entities/pattern/catalog/incident-commander/IncidentCommanderScene";
import { STORY } from "@/entities/pattern/catalog/incident-commander/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the incident model. */
export function IncidentCommanderStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <IncidentCommanderScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
