import { IncidentSeverityScene } from "@/entities/pattern/catalog/incident-severity/IncidentSeverityScene";
import { STORY } from "@/entities/pattern/catalog/incident-severity/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the severity model. */
export function IncidentSeverityStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <IncidentSeverityScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
