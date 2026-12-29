import type { DifficultyLevel, MentionSource, VideoFormat } from "./types";

export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDurationShort(totalSec: number): string {
  const m = Math.round(totalSec / 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }
  return `${m}m`;
}

export const FORMAT_LABELS: Record<VideoFormat, string> = {
  full_course: "Full Course",
  university_lecture: "Lecture",
  code_along: "Code-Along",
  paper_breakdown: "Paper Breakdown",
  conceptual_explainer: "Explainer",
  talk: "Talk",
};

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  foundations: "Foundations",
  intermediate: "Intermediate",
  research: "Research",
};

export const SOURCE_LABELS: Record<MentionSource, string> = {
  hacker_news: "Hacker News",
  reddit: "Reddit",
  course_registry: "University Registry",
  practitioner_list: "Practitioner List",
};

export function middleFrameThumbUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/2.jpg`;
}

export function creatorThumbUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function privacyEmbedUrl(videoId: string, startSec = 0): string {
  const base = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
  return startSec > 0 ? `${base}&start=${Math.floor(startSec)}` : base;
}

export function subtopicLabel(slug: string): string {
  const ACRONYMS = new Map([
    ["eda", "EDA"],
    ["sql", "SQL"],
    ["ml", "ML"],
    ["llm", "LLM"],
    ["llms", "LLMs"],
    ["svm", "SVM"],
    ["svms", "SVMs"],
    ["pca", "PCA"],
    ["umap", "UMAP"],
    ["tsne", "t-SNE"],
    ["dbscan", "DBSCAN"],
    ["gmm", "GMM"],
    ["cnn", "CNN"],
    ["cnns", "CNNs"],
    ["rnn", "RNN"],
    ["rnns", "RNNs"],
    ["lstm", "LSTM"],
    ["lstms", "LSTMs"],
    ["gnn", "GNN"],
    ["gnns", "GNNs"],
    ["jax", "JAX"],
    ["sgd", "SGD"],
    ["mdp", "MDP"],
    ["mdps", "MDPs"],
    ["td", "TD"],
    ["dqn", "DQN"],
    ["ppo", "PPO"],
    ["rl", "RL"],
    ["rlhf", "RLHF"],
    ["grpo", "GRPO"],
    ["lora", "LoRA"],
    ["qlora", "QLoRA"],
    ["sft", "SFT"],
    ["dpo", "DPO"],
    ["kv", "KV"],
    ["rag", "RAG"],
    ["mlops", "MLOps"],
    ["ab", "A/B"],
  ]);
  return slug
    .split("-")
    .map((part) => ACRONYMS.get(part) ?? part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
