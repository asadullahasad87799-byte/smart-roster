// Portable reviewer copy. All scripts, icons and fonts stay local.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path);
const data = (path, type) =>
  "data:" + type + ";base64," + read(path).toString("base64");
const html = read("index.html")
  .toString()
  .replace(
    /<script[^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, src) =>
      '<script type="module">' +
      read(src).toString().replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
    (_, src) =>
      "<style>" +
      read(src)
        .toString()
        .replace(
          /url\((?:\.\/)?([^()]+\.woff2)\)/g,
          (_, font) => "url(" + data("assets/" + font, "font/woff2") + ")",
        ) +
      "</style>",
  )
  .replaceAll("./mark.svg", data("mark.svg", "image/svg+xml"));
mkdirSync("release", { recursive: true });
writeFileSync("release/Rosterlane.html", html);
