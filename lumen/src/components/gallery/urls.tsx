"use client";

import { createContext, useContext } from "react";

/**
 * Where a gallery view sends its requests. The normal share link uses
 * /api/g/<slug> and /api/img; a guest's face-search link uses
 * /api/me/<token>, which only serves the photos that guest may see.
 */
export type GalleryUrls = { api: string; img: string };

const UrlsContext = createContext<GalleryUrls>({ api: "", img: "/api/img" });

export const UrlsProvider = UrlsContext.Provider;

export function useUrls() {
  const u = useContext(UrlsContext);
  return { api: u.api, img: (photoId: string, variant: "thumb" | "preview") => `${u.img}/${photoId}/${variant}` };
}
