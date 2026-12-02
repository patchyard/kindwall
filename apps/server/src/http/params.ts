import { notFound } from "./errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids in URLs are UUIDs; anything else can't exist, so it's a 404 rather than a query error. */
export function idOr404(id: string, thing: string): string {
  if (!UUID.test(id)) throw notFound(thing);
  return id.toLowerCase();
}
