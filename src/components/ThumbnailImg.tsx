"use client";
/* eslint-disable @next/next/no-img-element */
// Static export serves YouTube's direct 50%-mark middle-frame thumbnail (2.jpg)
// with client-side fallback to hqdefault.jpg — no image proxy or server required.

import { useState } from "react";
import { creatorThumbUrl, middleFrameThumbUrl } from "@/lib/format";

interface ThumbnailImgProps {
  videoId: string;
  alt: string;
  useCreatorThumb?: boolean;
  className?: string;
}

export function ThumbnailImg({
  videoId,
  alt,
  useCreatorThumb = false,
  className = "",
}: ThumbnailImgProps) {
  const [failedId, setFailedId] = useState<string | null>(null);
  const src =
    useCreatorThumb || failedId === videoId
      ? creatorThumbUrl(videoId)
      : middleFrameThumbUrl(videoId);

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (!useCreatorThumb && failedId !== videoId) {
          setFailedId(videoId);
        }
      }}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
