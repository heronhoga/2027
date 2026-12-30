import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { SqliteDocumentStore } from "../src/server/db";
import { createAppHandler } from "../src/server/index";
import type { NotesResponse, StickyNoteDoc } from "../src/shared/types";

describe("2027 Wall Magazine API & Document Store", () => {
  let store: SqliteDocumentStore;
  let handle: (req: Request) => Promise<Response>;

  beforeEach(() => {
    store = new SqliteDocumentStore(":memory:");
    handle = createAppHandler(store);
  });

  afterEach(async () => {
    await store.close();
  });

  test("starts empty and reports healthy status", async () => {
    const healthRes = await handle(new Request("http://localhost/api/health"));
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { status: string; db: string; count: number };
    expect(health).toEqual({ status: "ok", db: "sqlite-json", count: 0 });

    const listRes = await handle(new Request("http://localhost/api/notes"));
    expect(listRes.status).toBe(200);
    const data = (await listRes.json()) as NotesResponse;
    expect(data.notes).toHaveLength(0);
    expect(data.total).toBe(0);
  });

  test("creates a sticky note with a unique username and rejects duplicates case-insensitively", async () => {
    const first = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "Hoga_27",
          resolution: "Run a half marathon before October 2027.",
          color: "mist",
        }),
      }),
    );
    expect(first.status).toBe(201);
    const firstJson = (await first.json()) as { note: StickyNoteDoc };
    expect(firstJson.note.username).toBe("Hoga_27");
    expect(firstJson.note.displayName).toBe("Hoga_27");
    expect(firstJson.note.isAnonymous).toBe(false);
    expect(firstJson.note.color).toBe("mist");

    const duplicate = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "hoga_27",
          resolution: "Read 24 books in 2027.",
        }),
      }),
    );
    expect(duplicate.status).toBe(409);
    const dupJson = (await duplicate.json()) as { error: string; field: string };
    expect(dupJson.field).toBe("username");
    expect(dupJson.error).toContain("sudah digunakan");
  });

  test("allows multiple anonymous notes with distinct auto-generated searchable handles", async () => {
    const a1 = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "",
          resolution: "Cook dinner at home four nights every week.",
        }),
      }),
    );
    const a2 = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resolution: "Learn conversational Japanese.",
        }),
      }),
    );

    expect(a1.status).toBe(201);
    expect(a2.status).toBe(201);
    const n1 = ((await a1.json()) as { note: StickyNoteDoc }).note;
    const n2 = ((await a2.json()) as { note: StickyNoteDoc }).note;

    expect(n1.isAnonymous).toBe(true);
    expect(n1.displayName).toBe("Anonim");
    expect(n1.username).toMatch(/^anon-[a-f0-9]{5}$/);
    expect(n2.isAnonymous).toBe(true);
    expect(n2.displayName).toBe("Anonim");
    expect(n2.username).not.toBe(n1.username);

    const searchRes = await handle(
      new Request(`http://localhost/api/notes?username=${encodeURIComponent(n1.username)}`),
    );
    const searchData = (await searchRes.json()) as NotesResponse;
    expect(searchData.exactMatch?._id).toBe(n1._id);
    expect(searchData.notes).toHaveLength(1);
  });

  test("searches by username param with exact match prioritized and returns empty when missing", async () => {
    await store.create({ username: "maya", resolution: "Ship my indie board game." });
    await store.create({ username: "maya27", resolution: "Bike 1,000 km." });
    await store.create({ username: "tariq", resolution: "Build a wooden desk." });

    const res = await handle(new Request("http://localhost/api/notes?username=maya"));
    expect(res.status).toBe(200);
    const data = (await res.json()) as NotesResponse;
    expect(data.exactMatch?.username).toBe("maya");
    expect(data.notes.map((n) => n.username)).toEqual(["maya", "maya27"]);
    expect(data.total).toBe(3);

    const miss = await handle(new Request("http://localhost/api/notes?username=nobody99"));
    const missData = (await miss.json()) as NotesResponse;
    expect(missData.exactMatch).toBeNull();
    expect(missData.notes).toHaveLength(0);
    expect(missData.total).toBe(3);
  });

  test("validates resolution length and username format", async () => {
    const shortRes = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolution: "hi" }),
      }),
    );
    expect(shortRes.status).toBe(400);

    const badUser = await handle(
      new Request("http://localhost/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "bad name!",
          resolution: "Practice piano every morning.",
        }),
      }),
    );
    expect(badUser.status).toBe(400);
  });
});
