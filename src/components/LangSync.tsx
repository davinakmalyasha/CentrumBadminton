"use client";

import { useEffect } from "react";
import { LANG_COOKIE } from "@/lib/i18n";

/**
 * Keeps <html lang> in sync with the language cookie after mount.
 * The root layout renders lang="id" statically so the PPR shell can
 * prerender (a cookies() read in the root layout would block every
 * route's shell); EN users get the attribute corrected on hydration.
 */
export default function LangSync() {
  useEffect(() => {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${LANG_COOKIE}=`));
    const value = match?.slice(LANG_COOKIE.length + 1);
    document.documentElement.lang = value === "en" ? "en" : "id";
  }, []);
  return null;
}
