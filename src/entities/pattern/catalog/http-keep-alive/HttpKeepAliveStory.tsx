import { HttpKeepAliveScene } from "@/entities/pattern/catalog/http-keep-alive/HttpKeepAliveScene";
import { STORY } from "@/entities/pattern/catalog/http-keep-alive/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function HttpKeepAliveStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HttpKeepAliveScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
