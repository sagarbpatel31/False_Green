// Produce a portable copy of the exact same browser app, including its measured
// report. Scripts run in original document order, after HTML has been parsed.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
let html = read("index.html");
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g,
  (_, href) => "<style>\n" + read(href) + "\n</style>");
const scripts = [];
html = html.replace(/<script defer src="([^"]+)"><\/script>/g, (_, src) => {
  scripts.push("<script>\n" + read(src).replace(/<\/script/gi, "<\\/script") + "\n</script>");
  return "";
});
html = html.replace("</body>", () => scripts.join("\n") + "\n</body>");
process.stdout.write(html);
