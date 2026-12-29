export type TrackId =
  | "ds-foundations"
  | "supervised-unsupervised-ml"
  | "deep-learning"
  | "reinforcement-learning"
  | "llms-transformers"
  | "agentic-ai-systems";

export type VideoFormat =
  | "full_course"
  | "university_lecture"
  | "code_along"
  | "paper_breakdown"
  | "conceptual_explainer"
  | "talk";

export type DifficultyLevel = "foundations" | "intermediate" | "research";

export type MentionSource =
  | "hacker_news"
  | "reddit"
  | "course_registry"
  | "practitioner_list";

export interface Subtopic {
  id: string;
  name: string;
  description: string;
}

export interface Track {
  track_id: TrackId;
  order: number;
  title: string;
  short_title: string;
  description: string;
  prerequisites: TrackId[];
  subtopics: Subtopic[];
}

export interface Endorsement {
  source: MentionSource;
  year: number;
  quote: string;
}

export interface CatalogVideo {
  video_id: string;
  title: string;
  channel: string;
  duration_sec: number;
  published_year: number;
  track_id: TrackId;
  subtopics: string[];
  format: VideoFormat;
  difficulty: DifficultyLevel;
  course_id: string | null;
  course_order: number | null;
  signal_score: number;
  distinct_years_mentioned: number;
  recommendation_count: number;
  summary: string;
  prerequisites: string[];
  endorsements: Endorsement[];
}

export interface Course {
  course_id: string;
  title: string;
  institution_or_creator: string;
  track_id: TrackId;
  difficulty: DifficultyLevel;
  year: number;
  description: string;
  prerequisites: string[];
  video_ids: string[];
  playlist_url?: string | null;
}

export interface DatasetStats {
  total_videos: number;
  total_courses: number;
  total_tracks: number;
  total_subtopics: number;
  total_mentions_analyzed: number;
  total_recommendations: number;
  year_span_min: number;
  year_span_max: number;
  mode: "demo_seed" | "live";
  generated_at: string;
  videos_per_track: Record<string, number>;
  videos_per_format: Record<string, number>;
  videos_per_difficulty: Record<string, number>;
  sources_breakdown: Record<string, number>;
}

export interface WatchedEntry {
  completed: boolean;
  lastTimestampSec: number;
  updatedAt: string;
}

export interface OpenBook {
  book_id: string;
  title: string;
  authors: string;
  year: number;
  track_id: TrackId;
  subtopics: string[];
  difficulty: DifficultyLevel;
  license: string;
  url: string;
  summary: string;
}

export interface ResearchPaper {
  paper_id: string;
  arxiv_id: string;
  title: string;
  authors: string;
  year: number;
  track_id: TrackId;
  subtopics: string[];
  difficulty: DifficultyLevel;
  url: string;
  pdf_url: string;
  summary: string;
}

export interface UserProfile {
  version: 1;
  watched: Record<string, WatchedEntry>;
  bookmarks: string[];
  mutedChannels: string[];
  notes: Record<string, string>;
  libraryRead?: string[];
  libraryBookmarks?: string[];
  skillLevel: DifficultyLevel | "all";
  showCreatorThumbnails: boolean;
  theme: "dark" | "light";
  topicAffinity: Record<string, number>;
  trackAffinity: Record<string, number>;
  updatedAt: string;
}

export type SortOption = "signal_score" | "longevity" | "for_you" | "newest";
export type DurationBucket = "all" | "short" | "medium" | "long" | "course";
