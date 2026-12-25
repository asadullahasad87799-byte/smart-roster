// Optional shared mode for a trusted local team. Keep it on loopback or
// put an authenticated reverse proxy in front of it. Never expose it directly.
import { validApprovals } from "./src/approvals.ts";
import { validWorkspace } from "./src/validation.ts";
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export function createWorkspace(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS workspace(
    id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, document TEXT NOT NULL
  ); INSERT OR IGNORE INTO workspace VALUES(1,0,'null');`);
  const read = db.prepare("SELECT version, document FROM workspace WHERE id=1");
  const save = db.prepare(
    "UPDATE workspace SET version=version+1, document=? WHERE id=1 AND version=?",
  );
  return {
    read() {
      const row = read.get();
      return { version: row.version, state: JSON.parse(row.document) };
    },
    save(state, version) {
      return save.run(JSON.stringify(state), version).changes === 1;
    },
    close() {
      db.close();
    },
  };
}

const mime = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  woff2: "font/woff2",
  svg: "image/svg+xml",
};
export function server(store) {
  return createServer(async (req, res) => {
    function send(status, body, type = "application/json") {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(body);
    }
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/api/workspace") {
        if (req.method === "GET")
          return send(200, JSON.stringify(store.read()));
        if (req.method !== "PUT") return send(405, "{}");
        if (req.headers["content-type"] !== "application/json")
          return send(415, "{}");
        if (
          req.headers.origin &&
          new URL(req.headers.origin).host !== req.headers.host
        )
          return send(403, "{}");
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 10_000_000) return send(413, "{}");
          chunks.push(chunk);
        }
        const { state, version } = JSON.parse(Buffer.concat(chunks).toString());
        if (!Number.isSafeInteger(version) || !validWorkspace(state))
          return send(400, "{}");
        if (store.read().version !== version) return send(409, "{}");
        if (!validApprovals(state))
          return send(
            422,
            JSON.stringify({ error: "Invalid or stale approval" }),
          );
        return send(store.save(state, version) ? 200 : 409, "{}");
      }
      const path = url.pathname === "/" ? "/index.html" : url.pathname;
      if (
        !/^\/(?:index\.html|mark\.svg|assets\/[\w.-]+\.(?:css|js|woff2))$/.test(
          path,
        )
      )
        return send(404, "{}");
      let file = readFileSync(new URL("./dist" + path, import.meta.url));
      if (path === "/index.html")
        file = file
          .toString()
          .replace("<head>", '<head><meta name="roster-api" content="1">');
      send(200, file, mime[path.split(".").at(-1)]);
    } catch (e) {
      send(
        e.code === "ENOENT" ? 404 : e instanceof SyntaxError ? 400 : 500,
        "{}",
      );
    }
  });
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync("data", { recursive: true });
  server(createWorkspace("data/roster.sqlite")).listen(3000, "127.0.0.1", () =>
    console.log("Shared workspace at http://127.0.0.1:3000"),
  );
}
