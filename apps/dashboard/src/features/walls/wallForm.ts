import type { Wall, WallSettingsInput } from "@kindwall/shared";
import { parseTags } from "../../lib/format";

/** The wall editor's working copy: settings as the inputs hold them (tags as typed text). */
export type WallForm = Omit<
  Wall,
  "id" | "spaceName" | "publicUrl" | "embedCode" | "createdAt" | "tags"
> & {
  tags: string;
};

export function wallToForm(wall: Wall): WallForm {
  const {
    id: _id,
    spaceName: _s,
    publicUrl: _p,
    embedCode: _e,
    createdAt: _c,
    tags,
    ...settings
  } = wall;
  return { ...settings, tags: tags.join(", ") };
}

export function formToWallSettings(form: WallForm): WallSettingsInput {
  return { ...form, tags: parseTags(form.tags) };
}
