// Copy the site to an output folder, minify each script referenced by index.html
// and rename it with a content hash so browsers fetch new code after every change.
// Usage: node build.mjs dist _site
import {transform} from 'esbuild'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const [src, out] = process.argv.slice(2)
fs.rmSync(out, {recursive: true, force: true})
fs.cpSync(src, out, {recursive: true})

const page = path.join(out, 'index.html')
let html = fs.readFileSync(page, 'utf8')
for (const [tag, file] of html.matchAll(/<script src=([\w.-]+\.js)><\/script>/g)) {
  const source = fs.readFileSync(path.join(src, file), 'utf8')
  // No module format, so top-level names stay global and the scripts can still share them.
  const {code} = await transform(source, {minify: true, target: 'es2020', charset: 'utf8'})
  const hashed = file.replace(/\.js$/, '.' + createHash('sha256').update(code).digest('hex').slice(0, 10) + '.js')
  fs.writeFileSync(path.join(out, hashed), code)
  fs.rmSync(path.join(out, file))
  html = html.replace(tag, `<script src=${hashed}></script>`)
  console.log(`${file} ${source.length} -> ${hashed} ${code.length}`)
}
fs.writeFileSync(page, html)
