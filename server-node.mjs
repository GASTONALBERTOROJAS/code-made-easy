import "dotenv/config";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, "dist", "client");
const SERVER_ENTRY = path.resolve(__dirname, "dist", "server", "server.js");
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const serverModule = await import(pathToFileURL(SERVER_ENTRY).href);
const appHandler = serverModule.default;

if (!appHandler || typeof appHandler.fetch !== "function") {
  throw new Error(`Invalid TanStack Start server entry at ${SERVER_ENTRY}`);
}

function tryServeStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return false;
  }

  const relativePath = decodedPath.replace(/^\/+/, "");
  if (!relativePath) return false;

  const candidatePath = path.resolve(CLIENT_DIR, relativePath);
  if (!candidatePath.startsWith(CLIENT_DIR + path.sep)) return false;

  if (!fs.existsSync(candidatePath)) return false;
  const stat = fs.statSync(candidatePath);
  if (!stat.isFile()) return false;

  const ext = path.extname(candidatePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const cacheControl = pathname.startsWith("/assets/")
    ? "public, max-age=31536000, immutable"
    : "public, max-age=3600";

  res.writeHead(200, {
    "content-type": contentType,
    "content-length": stat.size,
    "cache-control": cacheControl,
  });

  if (req.method === "HEAD") {
    res.end();
    return true;
  }

  fs.createReadStream(candidatePath).pipe(res);
  return true;
}

const httpServer = http.createServer(async (req, res) => {
  try {
    const rawProto = req.headers["x-forwarded-proto"];
    const proto = (Array.isArray(rawProto) ? rawProto[0] : rawProto || "http").split(",")[0].trim();
    const rawHost = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
    const host = (Array.isArray(rawHost) ? rawHost[0] : rawHost).split(",")[0].trim();
    const requestUrl = new URL(req.url || "/", `${proto}://${host}`);

    if (requestUrl.pathname === "/health" && (req.method === "GET" || req.method === "HEAD")) {
      const body = JSON.stringify({
        status: "ok",
        service: "vega-erp",
        timestamp: new Date().toISOString(),
      });
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "content-length": Buffer.byteLength(body),
        "cache-control": "no-store",
      });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }

    if (tryServeStatic(req, res, requestUrl.pathname)) {
      return;
    }

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }

    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const webRequest = new Request(requestUrl.href, {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: hasBody ? "half" : undefined,
    });

    const webResponse = await appHandler.fetch(webRequest, {}, {});

    const responseHeaders = {};
    const setCookies = [];
    webResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") {
        setCookies.push(value);
      } else {
        responseHeaders[key] = value;
      }
    });
    if (setCookies.length > 0) {
      responseHeaders["set-cookie"] = setCookies;
    }

    res.writeHead(webResponse.status, responseHeaders);

    if (req.method === "HEAD" || !webResponse.body) {
      res.end();
      return;
    }

    Readable.fromWeb(webResponse.body).pipe(res);
  } catch (err) {
    console.error("[server-node] Unhandled request error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    }
    res.end("Internal Server Error");
  }
});

httpServer.listen(PORT, HOST, () => {
  console.log(`[VEGA ERP] Node ${process.version} production server listening on http://${HOST}:${PORT}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    console.log(`[VEGA ERP] Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => process.exit(0));
  });
}
