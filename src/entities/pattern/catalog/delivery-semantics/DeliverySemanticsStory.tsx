import { DeliverySemanticsScene } from "@/entities/pattern/catalog/delivery-semantics/DeliverySemanticsScene";
import { STORY } from "@/entities/pattern/catalog/delivery-semantics/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the consumer or the producer model. */
export function DeliverySemanticsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DeliverySemanticsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
