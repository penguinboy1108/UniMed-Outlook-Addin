import { Page } from "./contracts";
import { ApiError } from "../domain/errors";

export async function allPages<T>(read: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await read(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor))
      throw new ApiError(
        503,
        "PAGINATION_FAILED",
        "The service returned a repeated cursor. Refresh to try again."
      );
    if (cursor) seen.add(cursor);
  } while (cursor);
  return items;
}
