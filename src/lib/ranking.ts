import type { CatalogVideo, UserProfile } from "./types";

export interface RankedVideoScore {
  score: number;
  reasons: string[];
}

/**
 * Client-side "For You" ranker combining community signal_score,
 * implicit topic/track affinity from localStorage history, skill-level fit,
 * and prerequisite-unlocked boosts (zero server, zero tracking).
 */
export function computeForYouScore(
  video: CatalogVideo,
  profile: UserProfile,
  allVideos: CatalogVideo[],
): RankedVideoScore {
  const reasons: string[] = [];
  const muted = profile.mutedChannels.includes(video.channel);
  if (muted) {
    return { score: -100, reasons: ["Muted channel"] };
  }

  let score = video.signal_score * 0.62;

  // Compute completed subtopics from watched history
  const completedIds = new Set(
    Object.entries(profile.watched)
      .filter(([, v]) => v.completed)
      .map(([id]) => id),
  );
  const completedTopics = new Set<string>();
  for (const v of allVideos) {
    if (completedIds.has(v.video_id)) {
      v.subtopics.forEach((t) => completedTopics.add(t));
    }
  }

  // Topic affinity boost (capped so one binge doesn't dominate everything)
  let topicBoost = 0;
  for (const topic of video.subtopics) {
    topicBoost += profile.topicAffinity[topic] ?? 0;
  }
  const cappedTopicBoost = Math.min(20, topicBoost * 2.4);
  if (cappedTopicBoost >= 3) {
    score += cappedTopicBoost;
    reasons.push("Matches your topics");
  }

  // Track affinity boost
  const trackAff = Math.min(8, (profile.trackAffinity[video.track_id] ?? 0) * 1.1);
  score += trackAff;

  // Skill level fit
  if (profile.skillLevel !== "all") {
    if (video.difficulty === profile.skillLevel) {
      score += 8;
      reasons.push(`Matches ${profile.skillLevel}`);
    } else if (
      (profile.skillLevel === "foundations" && video.difficulty === "research") ||
      (profile.skillLevel === "research" && video.difficulty === "foundations")
    ) {
      score -= 6;
    }
  }

  // Next logical prerequisite boost: user completed >= 1 prerequisite subtopic and hasn't watched this yet
  const isCompleted = completedIds.has(video.video_id);
  const isBookmarked = profile.bookmarks.includes(video.video_id);

  if (!isCompleted && video.prerequisites.length > 0) {
    const metCount = video.prerequisites.filter((p) => completedTopics.has(p)).length;
    if (metCount === video.prerequisites.length) {
      score += 14;
      reasons.push("Prerequisites complete");
    } else if (metCount > 0) {
      score += 7;
      reasons.push("Next in sequence");
    }
  }

  if (isBookmarked && !isCompleted) {
    score += 5;
    reasons.push("Saved for later");
  }

  // Gentle demotion for already completed items so unseen high-signal items surface first
  if (isCompleted) {
    score -= 22;
    reasons.push("Completed");
  }

  // Longevity stability micro-boost
  score += Math.min(6, video.distinct_years_mentioned * 0.9);

  return { score: Number(score.toFixed(2)), reasons };
}
