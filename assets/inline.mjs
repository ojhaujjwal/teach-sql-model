/**
 * Inline shared assets into the lesson and reference HTML files.
 *
 * The OpenCode in-app browser only loads subresources at or below the
 * document's folder, so `../assets/...` references never load there. Lessons
 * are therefore single-file: run this after editing anything in assets/.
 *
 * Usage: node assets/inline.mjs
 */
import { readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const root = new URL("..", import.meta.url).pathname
const assetsDir = path.join(root, "assets")
const pagesDirs = ["lessons", "reference"]

const asset = async (name) => readFile(path.join(assetsDir, name), "utf8")
const [css, quiz, grid] = await Promise.all([
  asset("course.css"),
  asset("quiz.js"),
  asset("variant-grid.js")
])

const cssBlock = `<style>\n${css}\n</style>`
const quizBlock = `<script>\n${quiz}\n</script>`
const gridBlock = `<script>\n${grid}\n</script>`

const htmlFiles = []
for (const dir of pagesDirs) {
  const entries = await readdir(path.join(root, dir), { recursive: true })
  for (const entry of entries) {
    if (entry.endsWith(".html")) htmlFiles.push(path.join(root, dir, entry))
  }
}

for (const file of htmlFiles) {
  const before = await readFile(file, "utf8")
  let html = before
  html = html.replace(/<link rel="stylesheet" href="[^"]*course\.css">/, cssBlock)
  html = html.replace(/<script src="[^"]*quiz\.js"><\/script>/, quizBlock)
  html = html.replace(/<script src="[^"]*variant-grid\.js"><\/script>/, gridBlock)
  if (html !== before) {
    await writeFile(file, html)
    console.log("inlined:", path.relative(root, file))
  } else {
    console.log("no external assets:", path.relative(root, file))
  }
}
