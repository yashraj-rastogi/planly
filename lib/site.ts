import type { Metadata } from "next";

export const origin = "https://planlyyy.vercel.app";
export const pages = {
  "/": ["Free Study Accountability App for Two | planlyyy",
    "Plan daily study goals with a friend, track completed tasks and review your week together. Free for two study partners, even on different schedules."],
  "/study-accountability": ["How to stay consistent with a study partner | planlyyy",
    "Try a seven-day accountability routine with two check-ins a day, a DSA practice example and a weekly review for friends on different schedules."],
  "/faq": ["Study partner, scoring and privacy FAQ | planlyyy",
    "Learn how to invite a friend, share progress, hide task titles and understand proof photos and commitment scores in planlyyy."],
  "/tutorial": ["How to use planlyyy | Interactive study planner tutorial",
    "Practise pairing, hiding a task title and committing to a daily plan in a seven-panel interactive walkthrough."],
  "/privacy": ["Privacy | planlyyy", "See what your study partner can view, how long proof photos last and how to delete your account."],
  "/terms": ["Terms of use | planlyyy", "Read the terms for using planlyyy with a study partner, sharing information and ending a partnership."],
};
export function pageMeta(path: keyof typeof pages): Metadata {
  const [title, description] = pages[path];
  const url = new URL(path, origin).href;
  const image = origin + "/icons/icon-512.png";
  return {
    title, description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "planlyyy", title, description, url,
      images: [{ url: image, width: 512, height: 512, alt: "planlyyy app icon" }] },
    twitter: { card: "summary", title, description, images: [image] },
  };
}
