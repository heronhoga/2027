import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  createStore,
  DuplicateUsernameError,
  ValidationError,
  type ResolutionStore,
} from "./db";
import type { CreateNoteInput } from "../shared/types";

const ROOT_DIR = resolve(import.meta.dir, "../..");
const PUBLIC_DIR = join(ROOT_DIR, "public");
const DIST_DIR = join(ROOT_DIR, "dist");
const CLIENT_DIR = join(ROOT_DIR, "src/client");

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
    },
  });
}

function serveStaticFile(
  req: Request,
  filePath: string,
  contentType: string,
  cacheControl: string,
): Response {
  if (!existsSync(filePath)) {
    return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
  }

  const acceptEncoding = req.headers.get("accept-encoding") ?? "";
  if (acceptEncoding.includes("gzip")) {
    const raw = readFileSync(filePath);
    const compressed = Bun.gzipSync(raw);
    return new Response(compressed, {
      headers: {
        "Content-Type": contentType,
        "Content-Encoding": "gzip",
        Vary: "Accept-Encoding",
        "Cache-Control": cacheControl,
        ...SECURITY_HEADERS,
      },
    });
  }

  return new Response(Bun.file(filePath), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      ...SECURITY_HEADERS,
    },
  });
}

export function createAppHandler(store: ResolutionStore) {
  return async function handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === "/api/health" && req.method === "GET") {
      try {
        const count = await store.count();
        return jsonResponse({ status: "ok", db: store.engine, count });
      } catch {
        return jsonResponse({ error: "Database unavailable." }, 503);
      }
    }

    if (pathname === "/api/notes" && req.method === "GET") {
      try {
        const username = url.searchParams.get("username") ?? undefined;
        const result = await store.listAndSearch(username);
        return jsonResponse(result);
      } catch {
        return jsonResponse(
          { error: "Could not load sticky notes from the database." },
          500,
        );
      }
    }

    if (pathname.startsWith("/api/notes/") && req.method === "GET") {
      try {
        const target = decodeURIComponent(pathname.slice("/api/notes/".length));
        const note = await store.findExact(target);
        if (!note) {
          return jsonResponse({ error: `No sticky note found for "${target}".` }, 404);
        }
        return jsonResponse({ note });
      } catch {
        return jsonResponse({ error: "Could not search sticky note." }, 500);
      }
    }

    if (pathname === "/api/notes" && req.method === "POST") {
      let body: CreateNoteInput;
      try {
        body = (await req.json()) as CreateNoteInput;
      } catch {
        return jsonResponse(
          { error: "Request body must be valid JSON.", field: "form" },
          400,
        );
      }

      try {
        const note = await store.create(body);
        return jsonResponse({ note }, 201);
      } catch (err) {
        if (err instanceof ValidationError || err instanceof DuplicateUsernameError) {
          return jsonResponse(
            { error: err.message, field: err.field, code: err.code },
            err.status,
          );
        }
        return jsonResponse(
          { error: "Could not save your sticky note right now. Please try again." },
          500,
        );
      }
    }

    if (pathname === "/assets/styles.css" && req.method === "GET") {
      return serveStaticFile(
        req,
        join(CLIENT_DIR, "styles.css"),
        "text/css; charset=utf-8",
        "no-cache",
      );
    }

    if (pathname.startsWith("/assets/") && req.method === "GET") {
      const relative = pathname.slice("/assets/".length);
      if (relative.includes("..") || relative.includes("/")) {
        return new Response("Forbidden", { status: 403, headers: SECURITY_HEADERS });
      }
      const ext = relative.split(".").pop() ?? "";
      const mime =
        ext === "js"
          ? "application/javascript; charset=utf-8"
          : ext === "map"
            ? "application/json; charset=utf-8"
            : "application/octet-stream";
      return serveStaticFile(req, join(DIST_DIR, relative), mime, "no-cache");
    }

    if ((pathname === "/" || pathname === "/index.html") && req.method === "GET") {
      return serveStaticFile(
        req,
        join(PUBLIC_DIR, "index.html"),
        "text/html; charset=utf-8",
        "no-cache",
      );
    }

    return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
  };
}

if (import.meta.main) {
  const store = await createStore();
  const port = Number(process.env.PORT ?? 3000);
  const hostname = process.env.HOST ?? "0.0.0.0";
  const server = Bun.serve({
    port,
    hostname,
    fetch: createAppHandler(store),
  });
  console.log(
    `2027 Wall Magazine listening on http://${hostname}:${server.port} (db: ${store.engine})`,
  );
}
