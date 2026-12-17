"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { useSearchParams } from "next/navigation";

const VALID_THEMES = new Set(["light", "dark", "system"]);

const WigetThemeHandler = () => {
  const { theme, setTheme } = useTheme();
  const searchParams = useSearchParams();
  const agent = searchParams.get("agent");
  const requestedMode = searchParams.get("mode");

  useEffect(() => {
    if (agent) {
      if (requestedMode && VALID_THEMES.has(requestedMode)) {
        setTheme(requestedMode);
      }
      return;
    }

    // If an invalid theme was ever persisted, reset to system
    if (theme && !VALID_THEMES.has(theme)) {
      setTheme("system");
    }
  }, [agent, requestedMode, theme, setTheme]);

  // Ensure OS/system theme changes always take effect on the app theme
  useEffect(() => {
    if (agent) return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = () => {
      setTheme("system");
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, [agent, setTheme]);

  return null;
};

export default WigetThemeHandler;
