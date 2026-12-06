import { ShardingScene } from "@/entities/pattern/catalog/sharding/ShardingScene";
import { STORY } from "@/entities/pattern/catalog/sharding/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs on PostgreSQL shards. */
export function ShardingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ShardingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
