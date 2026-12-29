import type { CatalogVideo } from "./types";

/**
 * Graph-based prerequisite and next-up recommendations (zero engagement bait).
 */
export function getPrerequisiteVideos(
  target: CatalogVideo,
  catalog: CatalogVideo[],
  limit = 4,
): CatalogVideo[] {
  if (target.prerequisites.length === 0) return [];
  const prereqSet = new Set(target.prerequisites);
  return catalog
    .filter((v) => v.video_id !== target.video_id)
    .map((v) => {
      const overlap = v.subtopics.filter((t) => prereqSet.has(t)).length;
      const earlierDifficulty =
        (target.difficulty === "research" && v.difficulty !== "research") ||
        (target.difficulty === "intermediate" && v.difficulty === "foundations")
          ? 1.5
          : 0;
      return { video: v, score: overlap * 4 + earlierDifficulty + v.signal_score * 0.02 };
    })
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.video);
}

export function getNextUpVideos(
  target: CatalogVideo,
  catalog: CatalogVideo[],
  limit = 6,
): CatalogVideo[] {
  const topicSet = new Set(target.subtopics);
  const candidates = catalog
    .filter((v) => v.video_id !== target.video_id)
    .map((v) => {
      let score = 0;
      // 1. Immediate next lecture in the same course
      if (target.course_id && v.course_id === target.course_id) {
        if ((v.course_order ?? 0) === (target.course_order ?? 0) + 1) score += 30;
        else if ((v.course_order ?? 0) > (target.course_order ?? 0)) score += 10;
      }
      // 2. Downstream video whose prerequisites include one of target's subtopics
      const unlocks = v.prerequisites.filter((p) => topicSet.has(p)).length;
      score += unlocks * 6;
      // 3. Shared subtopic overlap
      const shared = v.subtopics.filter((t) => topicSet.has(t)).length;
      score += shared * 3.5;
      // 4. Same track continuity
      if (v.track_id === target.track_id) score += 2.5;
      // 5. Signal tie-breaker
      score += v.signal_score * 0.03;
      return { video: v, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.video);

  return candidates;
}
