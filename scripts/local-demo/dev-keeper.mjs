// Repairs .next/prerender-manifest.json (and other small manifests) that `next dev`
// sometimes writes twice: keeps the first complete JSON value.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const next = fileURLToPath(new URL('../../.next/', import.meta.url));
const files = ['prerender-manifest.json', 'routes-manifest.json', 'build-manifest.json', 'app-build-manifest.json', 'react-loadable-manifest.json'].map((f) => `${next}${f}`);
const firstValue = (text) => {
  let depth = 0, str = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) return text.slice(0, i + 1); }
  }
  return null;
};
const check = () => {
  for (const f of files) {
    let text; try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (!text.trim()) continue;
    try { JSON.parse(text); } catch {
      const v = firstValue(text);
      if (!v) continue;
      try { JSON.parse(v); } catch { continue; }
      fs.writeFileSync(f, v); console.log(new Date().toISOString(), 'repaired', f);
    }
  }
};
check();
if (process.argv[2] === '--watch') setInterval(check, 1500);
