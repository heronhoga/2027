import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { MongoClient, type Collection } from "mongodb";
import {
  computeNoteRotation,
  isValidNoteColor,
  normalizeUsername,
  RESOLUTION_MAX_LENGTH,
  RESOLUTION_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  type CreateNoteInput,
  type NoteColor,
  type NotesResponse,
  type StickyNoteDoc,
} from "../shared/types";

export class ValidationError extends Error {
  readonly status = 400;
  readonly field: string;
  readonly code: string;

  constructor(message: string, field = "form", code = "VALIDATION_ERROR") {
    super(message);
    this.field = field;
    this.code = code;
  }
}

export class DuplicateUsernameError extends Error {
  readonly status = 409;
  readonly field = "username";
  readonly code = "DUPLICATE_USERNAME";

  constructor(username: string) {
    super(
      `Username "${username}" sudah digunakan di mading. Pilih username lain atau kosongkan untuk tampil sebagai Anonim.`,
    );
  }
}

export interface ResolutionStore {
  readonly engine: "sqlite-json" | "mongodb";
  listAndSearch(query?: string): Promise<NotesResponse>;
  findExact(username: string): Promise<StickyNoteDoc | null>;
  create(input: CreateNoteInput): Promise<StickyNoteDoc>;
  count(): Promise<number>;
  close(): Promise<void>;
}

function generateAnonymousHandle(): string {
  const suffix = randomBytes(3).toString("hex").slice(0, 5);
  return `anon-${suffix}`;
}

function validateAndBuildBase(input: CreateNoteInput): {
  resolution: string;
  customUsername: string;
  color: NoteColor;
} {
  const resolution = typeof input.resolution === "string" ? input.resolution.trim() : "";
  if (resolution.length < RESOLUTION_MIN_LENGTH) {
    throw new ValidationError(
      `Resolusi minimal ${RESOLUTION_MIN_LENGTH} karakter.`,
      "resolution",
      "RESOLUTION_TOO_SHORT",
    );
  }
  if (resolution.length > RESOLUTION_MAX_LENGTH) {
    throw new ValidationError(
      `Resolusi maksimal ${RESOLUTION_MAX_LENGTH} karakter.`,
      "resolution",
      "RESOLUTION_TOO_LONG",
    );
  }

  const customUsername = normalizeUsername(input.username);
  if (customUsername.length > 0) {
    if (
      customUsername.length < USERNAME_MIN_LENGTH ||
      customUsername.length > USERNAME_MAX_LENGTH
    ) {
      throw new ValidationError(
        `Panjang username harus ${USERNAME_MIN_LENGTH} sampai ${USERNAME_MAX_LENGTH} karakter.`,
        "username",
        "USERNAME_LENGTH",
      );
    }
    if (!USERNAME_PATTERN.test(customUsername)) {
      throw new ValidationError(
        "Username boleh memakai huruf, angka, titik, tanda hubung, atau garis bawah, dan diawali huruf atau angka.",
        "username",
        "USERNAME_FORMAT",
      );
    }
  }

  const color: NoteColor = isValidNoteColor(input.color) ? input.color : "ivory";
  return { resolution, customUsername, color };
}

function buildDocument(
  resolution: string,
  username: string,
  isAnonymous: boolean,
  color: NoteColor,
): StickyNoteDoc {
  const id = randomUUID();
  return {
    _id: id,
    username,
    usernameLower: username.toLowerCase(),
    displayName: isAnonymous ? "Anonim" : username,
    isAnonymous,
    resolution,
    color,
    rotation: computeNoteRotation(`${username}:${id}`),
    createdAt: new Date().toISOString(),
  };
}

export class SqliteDocumentStore implements ResolutionStore {
  readonly engine = "sqlite-json" as const;
  private readonly db: Database;

  constructor(filePath: string) {
    if (filePath !== ":memory:") {
      mkdirSync(dirname(filePath), { recursive: true });
    }
    this.db = new Database(filePath, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        username_lower TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        doc TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes (created_at DESC);
    `);
  }

  async listAndSearch(rawQuery?: string): Promise<NotesResponse> {
    const query = normalizeUsername(rawQuery);
    const totalRow = this.db.query<{ total: number }, []>(
      "SELECT COUNT(*) AS total FROM notes",
    ).get();
    const total = totalRow?.total ?? 0;

    if (!query) {
      const rows = this.db
        .query<{ doc: string }, []>(
          "SELECT doc FROM notes ORDER BY created_at DESC LIMIT 300",
        )
        .all();
      return {
        notes: rows.map((row) => JSON.parse(row.doc) as StickyNoteDoc),
        total,
        query: "",
        exactMatch: null,
      };
    }

    const qLower = query.toLowerCase();
    const exactRow = this.db
      .query<{ doc: string }, [string]>(
        "SELECT doc FROM notes WHERE username_lower = ?1 LIMIT 1",
      )
      .get(qLower);
    const exactMatch = exactRow ? (JSON.parse(exactRow.doc) as StickyNoteDoc) : null;

    // Escape LIKE wildcards so usernames with dots or underscores match literally.
    const escaped = qLower.replace(/[\\%_]/g, (ch) => `\\${ch}`);
    const rows = this.db
      .query<{ doc: string }, [string, string]>(
        `SELECT doc FROM notes
         WHERE username_lower LIKE ?1 ESCAPE '\\'
         ORDER BY CASE WHEN username_lower = ?2 THEN 0 ELSE 1 END, created_at DESC
         LIMIT 100`,
      )
      .all(`%${escaped}%`, qLower);

    return {
      notes: rows.map((row) => JSON.parse(row.doc) as StickyNoteDoc),
      total,
      query,
      exactMatch,
    };
  }

  async findExact(username: string): Promise<StickyNoteDoc | null> {
    const normalized = normalizeUsername(username).toLowerCase();
    if (!normalized) return null;
    const row = this.db
      .query<{ doc: string }, [string]>(
        "SELECT doc FROM notes WHERE username_lower = ?1 LIMIT 1",
      )
      .get(normalized);
    return row ? (JSON.parse(row.doc) as StickyNoteDoc) : null;
  }

  async create(input: CreateNoteInput): Promise<StickyNoteDoc> {
    const { resolution, customUsername, color } = validateAndBuildBase(input);
    const isAnonymous = customUsername.length === 0;
    const insertStmt = this.db.query<
      void,
      [string, string, string, string]
    >(
      "INSERT INTO notes (id, username_lower, created_at, doc) VALUES (?1, ?2, ?3, ?4)",
    );

    const maxAttempts = isAnonymous ? 8 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const username = isAnonymous ? generateAnonymousHandle() : customUsername;
      const doc = buildDocument(resolution, username, isAnonymous, color);
      try {
        insertStmt.run(doc._id, doc.usernameLower, doc.createdAt, JSON.stringify(doc));
        return doc;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes("UNIQUE") || message.includes("SQLITE_CONSTRAINT")) {
          if (!isAnonymous) {
            throw new DuplicateUsernameError(username);
          }
          continue;
        }
        throw err;
      }
    }

    throw new Error("Could not generate a unique anonymous handle. Please try again.");
  }

  async count(): Promise<number> {
    const row = this.db
      .query<{ total: number }, []>("SELECT COUNT(*) AS total FROM notes")
      .get();
    return row?.total ?? 0;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

export class MongoDocumentStore implements ResolutionStore {
  readonly engine = "mongodb" as const;
  private readonly client: MongoClient;
  private readonly collection: Collection<StickyNoteDoc>;

  private constructor(client: MongoClient, collection: Collection<StickyNoteDoc>) {
    this.client = client;
    this.collection = collection;
  }

  static async connect(uri: string): Promise<MongoDocumentStore> {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    const db = client.db();
    const collection = db.collection<StickyNoteDoc>("notes");
    await collection.createIndex({ usernameLower: 1 }, { unique: true });
    await collection.createIndex({ createdAt: -1 });
    return new MongoDocumentStore(client, collection);
  }

  async listAndSearch(rawQuery?: string): Promise<NotesResponse> {
    const query = normalizeUsername(rawQuery);
    const total = await this.collection.countDocuments();

    if (!query) {
      const notes = await this.collection
        .find({})
        .sort({ createdAt: -1 })
        .limit(300)
        .toArray();
      return { notes, total, query: "", exactMatch: null };
    }

    const qLower = query.toLowerCase();
    const exactMatch = await this.collection.findOne({ usernameLower: qLower });
    const escapedRegex = qLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = await this.collection
      .find({ usernameLower: { $regex: escapedRegex } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    // Place the exact unique username match first when present.
    if (exactMatch) {
      const reordered = [
        exactMatch,
        ...matches.filter((item) => item._id !== exactMatch._id),
      ];
      return { notes: reordered, total, query, exactMatch };
    }

    return { notes: matches, total, query, exactMatch: null };
  }

  async findExact(username: string): Promise<StickyNoteDoc | null> {
    const normalized = normalizeUsername(username).toLowerCase();
    if (!normalized) return null;
    return this.collection.findOne({ usernameLower: normalized });
  }

  async create(input: CreateNoteInput): Promise<StickyNoteDoc> {
    const { resolution, customUsername, color } = validateAndBuildBase(input);
    const isAnonymous = customUsername.length === 0;
    const maxAttempts = isAnonymous ? 8 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const username = isAnonymous ? generateAnonymousHandle() : customUsername;
      const doc = buildDocument(resolution, username, isAnonymous, color);
      try {
        await this.collection.insertOne(doc);
        return doc;
      } catch (err) {
        const code = (err as { code?: number })?.code;
        if (code === 11000) {
          if (!isAnonymous) {
            throw new DuplicateUsernameError(username);
          }
          continue;
        }
        throw err;
      }
    }

    throw new Error("Could not generate a unique anonymous handle. Please try again.");
  }

  async count(): Promise<number> {
    return this.collection.countDocuments();
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

export async function createStore(): Promise<ResolutionStore> {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (mongoUri) {
    return MongoDocumentStore.connect(mongoUri);
  }
  const sqlitePath = process.env.SQLITE_DB_PATH?.trim() || "./data/notes.sqlite";
  return new SqliteDocumentStore(sqlitePath);
}
