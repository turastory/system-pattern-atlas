import { CqrsScene } from "@/entities/pattern/catalog/cqrs/CqrsScene";
import { STORY } from "@/entities/pattern/catalog/cqrs/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the CQRS model. */
export function CqrsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CqrsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
