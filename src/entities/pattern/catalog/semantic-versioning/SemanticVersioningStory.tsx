import { SemanticVersioningScene } from "@/entities/pattern/catalog/semantic-versioning/SemanticVersioningScene";
import { STORY } from "@/entities/pattern/catalog/semantic-versioning/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded npm or Go run of the constructed library. */
export function SemanticVersioningStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SemanticVersioningScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
