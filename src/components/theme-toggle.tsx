"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";

export function ThemeChanger() {
  const { theme = "system", setTheme } = useTheme();

  return (
    <div className="inline-flex gap-1 items-center rounded-xl border bg-background p-1 shadow-sm">
      <Button
        size="xs"
        onClick={() => setTheme("light")}
        variant={theme === "light" ? "default" : "ghost"}
      >
        <Sun className="h-3.5 w-3.5" />
        Light
      </Button>

      <Button
        size="xs"
        onClick={() => setTheme("dark")}
        variant={theme === "dark" ? "default" : "ghost"}
      >
        <Moon className="h-3.5 w-3.5" />
        Dark
      </Button>

      <Button
        size="xs"
        onClick={() => setTheme("system")}
        variant={theme === "system" ? "default" : "ghost"}
      >
        <Monitor className="h-3.5 w-3.5" />
        System
      </Button>
    </div>
  );
}
