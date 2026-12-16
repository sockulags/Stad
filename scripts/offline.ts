import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const text = (name: string) => readFileSync('dist/' + name, 'utf8')
const data = (name: string, mime: string) =>
  'data:' + mime + ';base64,' + readFileSync('dist/' + name).toString('base64')
const safeScript = (s: string) => s.replace(/<\/script/gi, '<\\/script')
function asset(pattern: RegExp) {
  const files = readdirSync('dist/assets').filter((n) => pattern.test(n))
  if (files.length !== 1) throw Error('Väntade en fil för ' + pattern)
  return text('assets/' + files[0])
}
const script = asset(/^index-.*\.js$/)
const worker = asset(/^worker-.*\.js$/)
const style = asset(/^index-.*\.css$/).replace(
  /url\(\s*["']?(?:\.\/)?([^"')]+\.(woff2?))["']?\s*\)/g,
  (_, path, ext) => 'url(' + data('assets/' + path, 'font/' + ext) + ')',
)
if (/url\((?!data:)/.test(style)) throw Error('Externt typsnitt i offlinebygget')
const extras = ['demo', 'stad', 'traffic', 'releases']
  .map(
    (name) =>
      '<script type="application/json" id="offline-' +
      name +
      '">' +
      safeScript(text(name + '.json')) +
      '</script>',
  )
  .join('\n')
const licenses = [
  'three',
  'lucide',
  'fflate',
  '@babel/parser',
  '@fontsource-variable/inter',
  '@fontsource/jetbrains-mono',
  'jsonc-parser',
]
const notices = licenses
  .map(
    (name) =>
      name +
      '\n' +
      readFileSync(
        'node_modules/' + name + '/LICENSE' + (name === 'jsonc-parser' ? '.md' : ''),
        'utf8',
      ),
  )
  .join('\n\n')
const policy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
const page = text('index.html')
  .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">')
  .replace(/<script type="module"[^>]+src="[^"]+"><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + style + '</style>')
  .replaceAll('./stad.svg', data('stad.svg', 'image/svg+xml'))
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="licenses">' +
      safeScript(notices) +
      '</script>' +
      extras +
      '<script type="text/plain" id="offline-worker">' +
      safeScript(worker) +
      '</script><script type="module">' +
      safeScript(script) +
      '</script></body>',
  )
if (/<(?:link|script|img) [^>]*(?:src|href)="(?!data:)/i.test(page))
  throw Error('Extern resurs i offlinebygget')
mkdirSync('out', { recursive: true })
writeFileSync('out/Stad.html', page)
console.log('Klar · out/Stad.html')
