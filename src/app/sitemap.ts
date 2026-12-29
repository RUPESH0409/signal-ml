import type { MetadataRoute } from "next";
import { getCatalog, getCourses } from "@/lib/data";

export const dynamic = "force-static";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://signalml.example.com").replace(
  /\/$/,
  "",
);

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1.0 },
    { url: `${SITE_URL}/roadmap/`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/library/`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/data/`, changeFrequency: "weekly", priority: 0.8 },
  ];

  const courseRoutes: MetadataRoute.Sitemap = getCourses().map((c) => ({
    url: `${SITE_URL}/course/${c.course_id}/`,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const videoRoutes: MetadataRoute.Sitemap = getCatalog().map((v) => ({
    url: `${SITE_URL}/watch/${v.video_id}/`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...courseRoutes, ...videoRoutes];
}
