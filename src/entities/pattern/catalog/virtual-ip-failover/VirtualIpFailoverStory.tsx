import { VirtualIpFailoverScene } from "@/entities/pattern/catalog/virtual-ip-failover/VirtualIpFailoverScene";
import { STORY } from "@/entities/pattern/catalog/virtual-ip-failover/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: local keepalived runs on one Docker bridge network. */
export function VirtualIpFailoverStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <VirtualIpFailoverScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
