import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const root = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const host = "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".pdf": "application/pdf",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp4": "video/mp4"
};

// Browser media requests use inclusive offsets, including open ends and suffixes.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match) return null;
  const [, first, last] = match;
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(size - 1, Number(last)) : size - 1;
  return start <= end ? { start, end } : null;
}

const server = createServer(async (request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) {
    return response.writeHead(405, { Allow: "GET, HEAD" }).end();
  }
  try {
    const route = decodeURIComponent(request.url.split("?")[0]);
    if (!route.startsWith("/") || route.includes("\\") || route.split("/").some(part => part.startsWith("."))) {
      return response.writeHead(404).end();
    }
    const file = path.join(root, route, route.endsWith("/") ? "index.html" : "");
    const type = types[path.extname(file).toLowerCase()];
    // Reject symlinks, including directories that point outside the project.
    if (!type || await realpath(file) !== file) return response.writeHead(404).end();
    const info = await stat(file);
    if (!info.isFile()) return response.writeHead(404).end();

    const headers = { "Content-Type": type, "Cache-Control": "no-cache", "Content-Length": info.size };
    let range;
    if (type === "video/mp4") {
      headers["Accept-Ranges"] = "bytes";
      if (request.method === "GET" && request.headers.range) {
        range = byteRange(request.headers.range, info.size);
        if (!range) return response.writeHead(416, { "Content-Range": `bytes */${info.size}` }).end();
        headers["Content-Range"] = `bytes ${range.start}-${range.end}/${info.size}`;
        headers["Content-Length"] = range.end - range.start + 1;
      }
    }
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === "HEAD") return response.end();
    await pipeline(createReadStream(file, range), response);
  } catch (error) {
    if (response.headersSent) return response.destroy();
    response.writeHead(error instanceof URIError ? 400 : 404).end();
  }
});

server.listen(Number(process.env.PORT || 4173), host, () => {
  console.log(`Portfolio running at http://${host}:${server.address().port}/`);
});
