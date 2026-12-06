// Syncs the roadmap with GitHub: for every issue listed in docs/ROADMAP.md,
// ticks (closed) or unticks (open) its checklist line and nested PR lines in ROADMAP.md,
// and sets the matching "closed" flag in docs/architecture-interactive.html.
//
// Run by .github/workflows/roadmap-sync.yml. Locally:
//   GITHUB_REPOSITORY=owner/repo GITHUB_TOKEN=$(gh auth token) node .github/scripts/roadmap-sync.js
// Set STATE_OVERRIDE='{"113":"closed"}' to test without calling GitHub for those issues.
const fs = require('fs');

const MD = 'docs/ROADMAP.md';
const HTML = 'docs/architecture-interactive.html';
const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
const override = JSON.parse(process.env.STATE_OVERRIDE || '{}');

async function issueState(n) {
  if (override[n]) return override[n];
  const res = await fetch(`https://api.github.com/repos/${repo}/issues/${n}`, {
    headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for issue #${n}`);
  return (await res.json()).state; // 'open' | 'closed'
}

(async () => {
  if (!repo) throw new Error('GITHUB_REPOSITORY is not set');
  let md = fs.readFileSync(MD, 'utf8');
  let html = fs.readFileSync(HTML, 'utf8');
  const nl = md.includes('\r\n') ? '\r\n' : '\n';

  const numbers = [...md.matchAll(/^- \[[ x]\] \*\*Issue \[#(\d+)\]/gm)].map(m => +m[1]);
  if (!numbers.length) throw new Error('No roadmap issues found in ' + MD);
  const state = {};
  for (const n of numbers) state[n] = await issueState(n);

  // ROADMAP.md: the issue line and the indented lines under it (its PRs)
  const lines = md.split(/\r?\n/);
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const issue = lines[i].match(/^- \[[ x]\] \*\*Issue \[#(\d+)\]/);
    if (issue) {
      current = +issue[1];
      lines[i] = lines[i].replace(/^- \[[ x]\]/, state[current] === 'closed' ? '- [x]' : '- [ ]');
    } else if (current && /^  - \[[ x]\] /.test(lines[i])) {
      lines[i] = lines[i].replace(/^  - \[[ x]\]/, state[current] === 'closed' ? '  - [x]' : '  - [ ]');
    } else if (!/^  /.test(lines[i])) {
      current = null;
    }
  }
  const newMd = lines.join(nl);

  // interactive page: one JSON object per line inside `const ghIssues = [...]`
  let seen = 0;
  const newHtml = html.replace(/^(  )(\{"n":(\d+),.*\})(,?)(\r?)$/gm, (all, indent, obj, num, comma, cr) => {
    if (!(+num in state)) return all;
    seen++;
    const o = JSON.parse(obj);
    o.closed = state[+num] === 'closed';
    return indent + JSON.stringify(o) + comma + cr;
  });
  if (seen !== numbers.length) throw new Error(`Page lists ${seen} of the ${numbers.length} roadmap issues`);

  const changed = [];
  if (newMd !== md) { fs.writeFileSync(MD, newMd); changed.push(MD); }
  if (newHtml !== html) { fs.writeFileSync(HTML, newHtml); changed.push(HTML); }
  const closed = numbers.filter(n => state[n] === 'closed');
  console.log(`${closed.length} of ${numbers.length} roadmap issues closed${closed.length ? ': #' + closed.join(', #') : ''}`);
  console.log(changed.length ? 'Updated: ' + changed.join(', ') : 'Already in sync');
})().catch(e => { console.error(e.message); process.exit(1); });
