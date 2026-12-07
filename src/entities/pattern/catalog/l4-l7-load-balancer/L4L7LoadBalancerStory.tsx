import { AddressScene } from "@/entities/pattern/catalog/l4-l7-load-balancer/AddressScene";
import { FlowScene } from "@/entities/pattern/catalog/l4-l7-load-balancer/FlowScene";
import { STORY } from "@/entities/pattern/catalog/l4-l7-load-balancer/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: runs of the L4/L7 model, and the recorded client address runs. */
export function L4L7LoadBalancerStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "address" ? <AddressScene /> : <FlowScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
