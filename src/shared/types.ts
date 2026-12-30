export type NoteColor = "ivory" | "mist" | "champagne" | "slate";

export const NOTE_COLORS: readonly NoteColor[] = [
  "ivory",
  "mist",
  "champagne",
  "slate",
] as const;

export interface StickyNoteDoc {
  _id: string;
  username: string;
  usernameLower: string;
  displayName: string;
  isAnonymous: boolean;
  resolution: string;
  color: NoteColor;
  rotation: number;
  createdAt: string;
}

export interface CreateNoteInput {
  username?: string;
  resolution: string;
  color?: NoteColor;
}

export interface NotesResponse {
  notes: StickyNoteDoc[];
  total: number;
  query: string;
  exactMatch: StickyNoteDoc | null;
}

export const RESOLUTION_MIN_LENGTH = 3;
export const RESOLUTION_MAX_LENGTH = 280;
export const USERNAME_MIN_LENGTH = 2;
export const USERNAME_MAX_LENGTH = 30;
export const USERNAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,29}$/;

export function normalizeUsername(raw: string | undefined): string {
  return (raw ?? "").trim();
}

export function isValidNoteColor(value: unknown): value is NoteColor {
  return typeof value === "string" && NOTE_COLORS.includes(value as NoteColor);
}

export function computeNoteRotation(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const normalized = ((Math.abs(hash) % 37) - 18) / 10;
  return Number(normalized.toFixed(1));
}
