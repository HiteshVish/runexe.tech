import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Refreshes the public blog after a post changes: the listing, every article
 * (their "Related Insights" lists depend on the other posts), OG images and the sitemap.
 */
export function revalidateBlogPaths(): void {
  revalidatePath("/blog", "layout");
  revalidatePath("/sitemap.xml");
}
