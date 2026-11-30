import type { BlogPost } from "@/lib/blog/types";

export function emptyPost(): BlogPost {
  const today = new Date().toISOString().slice(0, 10);
  return {
    status: "draft",
    slug: "",
    title: "",
    excerpt: "",
    category: "Technology News",
    date: today,
    readMinutes: 5,
    popularity: 50,
    cover: "/assets/blog/",
    coverAlt: "",
    author: "RunExe Editorial Team",
    intro: "",
    sections: [
      {
        id: "overview",
        title: "Overview",
        blocks: [{ type: "p", text: "" }],
      },
    ],
    references: [],
  };
}