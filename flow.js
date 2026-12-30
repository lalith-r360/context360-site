{
const $ = (id) => document.getElementById(id)
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`

// Where each stop sits: column and row, on a wide board and on a phone.
const NODES = {
  you: ['You', 'you', [0, 1], [0, 1], 'You choose the folder, ask the questions and read the results. Nothing runs until you start it.'],
  repo: ['Your repository', 'repo', [0, 0], [1, 2], 'The app only reads here. It never writes, commits or pushes.'],
  graphify: ['Graphify', 'gear', [1, 0], [0, 3], 'An open source tool that reads code and records what calls and imports what. It runs on your computer.'],
  map: ['Code map', 'map', [2, 0], [0, 2], "The list of files, functions and links. It lives in the app's own folder, outside your repository."],
  hub: ['Context360', 'home', [2, 1], [1, 1], 'Every request passes through here. It decides what Claude may read, and checks that the lines an answer cites really exist.'],
  secrets: ['Secret files', 'lock', [3, 0], [2, 1], '.env files, private keys and credentials files. Claude is refused every time it asks for one.'],
  copy: ['Temporary copy', 'copy', [1, 2], [1, 3], 'Only the files git would share. It is deleted when the check ends.'],
  plugins: ['Plugins', 'plug', [2, 2], [2, 3], 'Approved tools. On a Mac they get no network unless their entry says so, and can\'t read your other files.'],
  compare: ['Compare', 'scale', [3, 2], [2, 2], 'Keeps only the problems that main does not have, then decides whether a build should stop.'],
  claude: ['Claude', 'spark', [4, 1], [1, 0], 'Runs at Anthropic. It sees your question and the excerpts it was allowed to read, and nothing else from your computer.'],
  osv: ['Package flaw list', 'globe', [4, 2], [2, 4], 'osv.dev, a public list of known security flaws. Used only if you install OSV-Scanner.']
}
const NET = ['claude', 'osv']
// Each step: from, to, what moves, title, text. "stop" means that it is refused.
const FLOWS = [
  { name: 'Map a repository', icon: 'map', steps: [
    ['you', 'repo', 'folder', 'You choose a folder', 'The app remembers where it is. It changes nothing inside.'],
    ['repo', 'graphify', 'code', 'Graphify reads the code', 'It notes every file, function and link between them, on your computer.'],
    ['graphify', 'map', 'links', 'The map is saved', "It goes into the app's own folder, not into your repository."],
    ['map', 'hub', 'links', 'The app draws it', 'File map, graph, search, unused code and delete mode all read from this map.'],
    ['hub', 'you', 'file map', 'You look around', 'No account needed, and nothing has left your computer. Only if you choose to include documents are those sent to Claude.']] },
  { name: 'Ask a question', icon: 'ask', steps: [
    ['you', 'hub', 'question', 'You ask something', 'Before the first question on a repository, the app says what will be sent and waits for your OK.'],
    ['hub', 'claude', 'question', 'The question goes to Claude', 'It travels through your own Claude account or API key.'],
    ['claude', 'hub', 'may I read?', 'Claude asks for code', 'It has no direct access. It can only ask the app to search the map or read a file.'],
    ['hub', 'secrets', '.env', 'Secrets are refused', 'Credentials files and anything outside the repository are blocked, every time.', 'stop'],
    ['repo', 'hub', 'excerpts', 'The app reads the allowed files', 'Only the parts Claude asked for.'],
    ['hub', 'claude', 'excerpts', 'Those excerpts go to Claude', 'This is the only code that leaves your computer.'],
    ['claude', 'hub', 'answer', 'The answer comes back', 'The app checks that each cited line exists and holds what the answer names. If not, Claude has to fix it.'],
    ['hub', 'you', 'proof', 'You get an answer with proof', 'Click any citation to open the code beside it.']] },
  { name: 'Run checks', icon: 'check', steps: [
    ['repo', 'copy', 'files', 'The app makes a copy', 'Only the files git would share. Your own folder is left alone.'],
    ['copy', 'plugins', 'files', 'The plugins look at the copy', 'Gitleaks, Biome and the R360 Code Agent run one after another. No AI is involved.'],
    ['plugins', 'osv', 'package names', 'Optional: known package flaws', 'Only if you install OSV-Scanner. It sends package names and versions, never code.'],
    ['plugins', 'compare', 'problems', 'Old problems are set aside', 'The same plugins check the code as it was on main. What was already there is not yours to answer for.'],
    ['compare', 'hub', 'new ones', 'The new ones are judged', 'Secrets, serious security problems and critical package flaws would stop a build. The rest only warns.'],
    ['hub', 'you', 'result', 'You see what you added', 'If a plugin could not finish, the app says so. That is never a pass.']] },
  { name: 'Review a branch', icon: 'branch', steps: [
    ['you', 'hub', 'branch', 'You pick a branch', 'Or a single commit.'],
    ['repo', 'hub', 'changes', 'Git shows what changed', 'Everything since the branch left main. Changes in credentials files stay hidden.'],
    ['map', 'hub', 'who uses it', 'The map adds what it could affect', 'Code elsewhere that uses the lines that changed.'],
    ['hub', 'you', 'review', 'You review it in one place', 'You can also run the checks on just this branch.'],
    ['hub', 'claude', 'changes', 'Optional: explain with Claude', 'Only when you click. The changes are sent without credentials files.']] }
]

const board = $('board'), wires = $('wires'), packet = $('packet')
const calm = matchMedia('(prefers-reduced-motion:reduce)')
let flow = 1, step = 0, playing = false, frame = 0, wait = 0, picked = null, seen = false

for (const [id, [name, i]] of Object.entries(NODES)) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'node'
  b.id = 'n-' + id
  b.innerHTML = icon(i) + name
  b.onclick = () => (pause(), inspect(picked === id ? null : id))
  board.append(b)
}
$('tabs').innerHTML = FLOWS.map((f, i) => `<button type="button" data-i="${i}">${icon(f.icon)}${f.name}</button>`).join('')

const paths = new Map()
const key = (a, b) => [a, b].sort().join('-')
/** Places the stops and draws the lines between them. */
function layout() {
  const w = board.clientWidth, h = board.clientHeight, narrow = w < 640
  const [cols, rows] = narrow ? [3, 5] : [5, 3]
  const centre = {}
  for (const [id, n] of Object.entries(NODES)) {
    const [c, r] = narrow ? n[3] : n[2]
    centre[id] = [((c + 0.5) * w) / cols, ((r + 0.5) * (h - 26)) / rows + 20]
    $('n-' + id).style.cssText = `left:${centre[id][0]}px;top:${centre[id][1]}px`
  }
  const row = (h - 26) / rows
  $('zone').style.cssText = narrow ? `left:6px;right:6px;top:${row + 12}px;height:${row * 3 + 4}px` : `left:10px;top:10px;bottom:10px;width:${(w * 4) / cols - 14}px`
  $('net').style.cssText = narrow ? `left:6px;right:6px;top:6px;bottom:6px` : `right:10px;top:10px;bottom:10px;width:${w / cols - 14}px`
  wires.replaceChildren()
  paths.clear()
  for (const [a, b] of FLOWS.flatMap((f) => f.steps)) {
    if (paths.has(key(a, b))) continue
    const [x1, y1] = centre[a], [x2, y2] = centre[b]
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    // On a wide board this line would pass behind Compare, so it dips below.
    const dip = !narrow && b === 'osv' ? 108 : 0
    p.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + dip} ${x2} ${y2}`)
    wires.append(p)
    paths.set(key(a, b), { p, from: a })
  }
}
/** Puts the label somewhere on the line: 0 is the start and 1 the end. */
function place(t) {
  const [a, b] = FLOWS[flow].steps[step]
  const { p, from } = paths.get(key(a, b))
  const at = p.getPointAtLength(p.getTotalLength() * (from === a ? t : 1 - t))
  const half = packet.offsetWidth / 2 + 4
  // Neighbours on a phone sit too close for a label between them, so it moves along below.
  const ends = [p.getPointAtLength(0), p.getPointAtLength(p.getTotalLength())]
  const beside = Math.abs(ends[0].y - ends[1].y) < 1 && Math.abs(ends[0].x - ends[1].x) < 140
  packet.classList.toggle('beside', beside)
  packet.style.transform = `translate(${Math.max(half, Math.min(board.clientWidth - half, at.x))}px,${at.y + (beside ? 57 : 0)}px) translate(-50%,-50%)`
}
function run() {
  cancelAnimationFrame(frame)
  clearTimeout(wait)
  const refused = FLOWS[flow].steps[step][5]
  const end = refused ? 0.42 : 0.5
  if (calm.matches || !seen) return place(end)
  // It slides out from one stop and in behind the next. Once the diagram is paused, it rests in between, where its label can be read.
  const start = performance.now(), time = 2000
  const move = (now) => {
    const gone = (now - start) / time, t = gone % 1, eased = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2
    // What is refused stops halfway and stays there.
    if (refused && gone >= 1) place(end)
    else if (!playing && gone >= 1) return place(end)
    else place(refused ? eased * end : eased)
    if (playing && gone >= 2.5) return go(step + 1)
    frame = requestAnimationFrame(move)
  }
  frame = requestAnimationFrame(move)
}
function show() {
  const f = FLOWS[flow], [a, b, what, title, text, refused] = f.steps[step]
  const used = new Set(f.steps.flatMap((s) => [s[0], s[1]]))
  for (const id of Object.keys(NODES)) {
    const n = $('n-' + id)
    n.className = `node${used.has(id) ? '' : ' off'}${!picked && (id === a || id === b) ? ' at' : ''}`
    n.setAttribute('aria-pressed', String(picked === id))
  }
  for (const [k, { p }] of paths) p.setAttribute('class', k === key(a, b) ? `on${refused ? ' stopped' : ''}` : '')
  packet.textContent = what
  packet.className = `packet${refused ? ' stopped' : ''}`
  const out = picked ? NET.includes(picked) : NET.includes(a) || NET.includes(b)
  $('where').textContent = refused && !picked ? 'Refused' : picked ? (out ? 'On the internet' : 'On your computer') : NET.includes(b) ? 'Leaves your computer' : out ? 'Comes back from the internet' : 'Stays on your computer'
  $('where').className = `where${out ? ' out' : ''}`
  $('title').textContent = picked ? NODES[picked][0] : title
  $('text').textContent = picked ? NODES[picked][4] : text
  $('dots').innerHTML = f.steps.map((s, i) => `<li><button type="button" data-i="${i}" aria-label="Step ${i + 1} of ${f.steps.length}: ${s[3]}"${i === step ? ' aria-current="step"' : ''}></button></li>`).join('')
  for (const t of $('tabs').children) t.setAttribute('aria-pressed', String(Number(t.dataset.i) === flow))
  $('play').textContent = playing ? 'Pause' : 'Play'
  // While it plays by itself, a screen reader is not interrupted at each step.
  $('say').setAttribute('aria-live', playing ? 'off' : 'polite')
}
function go(to) {
  picked = null
  step = (to + FLOWS[flow].steps.length) % FLOWS[flow].steps.length
  show()
  run()
}
function pause() {
  playing = false
  clearTimeout(wait)
  show()
}
function inspect(id) {
  picked = id
  show()
}
$('tabs').onclick = (e) => {
  const t = e.target.closest('button')
  if (t) (flow = Number(t.dataset.i)), go(0)
}
$('dots').onclick = (e) => {
  const to = e.target.dataset.i
  if (to === undefined) return
  pause()
  go(Number(to))
  $('dots').querySelector('[aria-current]').focus()
}
$('prev').onclick = () => (pause(), go(step - 1))
$('next').onclick = () => (pause(), go(step + 1))
$('play').onclick = () => (playing ? pause() : ((playing = true), go(picked ? step : step + 1), calm.matches && tick()))
/** Without motion, Play still moves from step to step. */
function tick() {
  wait = setTimeout(() => playing && (go(step + 1), tick()), 4500)
}
new ResizeObserver(() => (layout(), show(), run())).observe(board)
// It starts by itself once, when it comes into view, unless the person prefers less motion.
new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return
  o.disconnect()
  seen = true
  playing = !calm.matches
  go(0)
}, { threshold: 0.35 }).observe(board)

// Pictures
const photos = [...document.querySelectorAll('.photo')]
let photo = 0
const open = (i) => {
  photo = (i + photos.length) % photos.length
  const img = photos[photo].querySelector('img')
  $('full').src = img.src
  $('full').alt = img.alt.replace(' Open the full picture.', '')
  $('count').textContent = `${photo + 1} of ${photos.length}`
  if (!$('photos').open) $('photos').showModal()
}
photos.forEach((b, i) => (b.onclick = () => open(i)))
$('close').onclick = () => $('photos').close()
$('before').onclick = () => open(photo - 1)
$('after').onclick = () => open(photo + 1)
$('photos').onkeydown = (e) => {
  if (e.key === 'ArrowLeft') open(photo - 1)
  else if (e.key === 'ArrowRight') open(photo + 1)
  else if (e.key === 'Escape') $('photos').close()
}
}
