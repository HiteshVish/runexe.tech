import { z } from "zod";

export const DiagramSpecSchema = z.object({
  title: z.string().min(1).max(120),
  type: z.enum(["flow", "comparison", "before-after"]),
  nodes: z
    .array(
      z.object({
        id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,40}$/),
        label: z.string().min(1).max(80),
      }),
    )
    .min(2)
    .max(12),
  edges: z.array(z.tuple([z.string(), z.string()])).max(20).default([]),
});

export type DiagramSpec = z.infer<typeof DiagramSpecSchema>;

export function parseDiagramSpec(raw: unknown): DiagramSpec | null {
  const parsed = DiagramSpecSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
