import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Project Showcase | Explore Guraidhoo",
  description:
    "A presentation of Explore Guraidhoo, a local-first AI guide to island services, places, and information.",
};

export default function PresentationLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}