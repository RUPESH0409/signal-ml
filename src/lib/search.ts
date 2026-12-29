import type { CatalogVideo } from "./types";

function subsequenceMatch(needle: string, haystack: string): boolean {
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack[j] === needle[i]) i++;
  }
  return i === needle.length;
}

/**
 * Zero-dependency instant client-side fuzzy search over title, channel,
 * subtopics, summary, and practitioner endorsement quotes.
 */
export function filterByFuzzyQuery(videos: CatalogVideo[], rawQuery: string): CatalogVideo[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return videos;

  const tokens = query.split(/\s+/).filter(Boolean);
  const scored: Array<{ video: CatalogVideo; score: number }> = [];

  for (const video of videos) {
    const title = video.title.toLowerCase();
    const channel = video.channel.toLowerCase();
    const subtopics = video.subtopics.join(" ").replace(/-/g, " ").toLowerCase();
    const summary = video.summary.toLowerCase();
    const quotes = video.endorsements.map((e) => e.quote.toLowerCase()).join(" ");
    const combined = `${title} ${channel} ${subtopics} ${summary} ${quotes}`;

    let total = 0;
    let matchedAll = true;
    for (const token of tokens) {
      let tokenScore = 0;
      if (title.includes(token)) tokenScore += 10;
      if (channel.includes(token)) tokenScore += 6;
      if (subtopics.includes(token)) tokenScore += 8;
      if (summary.includes(token)) tokenScore += 3;
      if (quotes.includes(token)) tokenScore += 2;
      if (tokenScore === 0 && token.length >= 3 && subsequenceMatch(token, title)) {
        tokenScore += 1.5;
      }
      if (tokenScore === 0) {
        matchedAll = false;
        break;
      }
      total += tokenScore;
    }

    if (matchedAll) {
      if (title.includes(query)) total += 12;
      if (combined.includes(query)) total += 4;
      scored.push({ video, score: total + video.signal_score * 0.01 });
    }
  }

  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.video);
}
