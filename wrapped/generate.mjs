// GitHub Wrapped card generator for the artomily profile README.
// Usage: GITHUB_TOKEN=... node wrapped/generate.mjs
// Pulls data from the GitHub GraphQL API and writes SVG cards to wrapped/cards/.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(await readFile(join(here, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const year = new Date().getUTCFullYear();
const from = `${year}-01-01T00:00:00Z`;
const to = new Date().toISOString();

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "wrapped-generator" },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

const data = await gql(
  `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){
      createdAt
      followers{totalCount}
      contributionsCollection(from:$from,to:$to){
        totalCommitContributions totalPullRequestContributions totalIssueContributions
        restrictedContributionsCount
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount weekday } } }
      }
      repositories(first:100, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false, orderBy:{field:PUSHED_AT,direction:DESC}){
        totalCount
        nodes{ name description stargazerCount pushedAt createdAt homepageUrl
          primaryLanguage{name color}
          languages(first:8,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{name color} } } }
      }
    }
  }`,
  { login: cfg.user, from, to }
);

const u = data.user;
const cc = u.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const total = cc.contributionCalendar.totalContributions;

// Streaks
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) current++;
  else if (i === days.length - 1) continue; // today may be empty so far
  else break;
}
const activeDays = days.filter((d) => d.contributionCount > 0).length;

// Best month / day / weekday
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const WEEKDAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const byMonth = Array(12).fill(0), byWeekday = Array(7).fill(0);
for (const d of days) { byMonth[+d.date.slice(5, 7) - 1] += d.contributionCount; byWeekday[d.weekday] += d.contributionCount; }
const bestMonthIdx = byMonth.indexOf(Math.max(...byMonth));
const bestDay = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a), days[0]);
const bestWeekday = byWeekday.indexOf(Math.max(...byWeekday));

// Repos & languages
const repos = u.repositories.nodes;
const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
const langs = {};
for (const r of repos) for (const e of r.languages.edges) {
  langs[e.node.name] ??= { name: e.node.name, color: e.node.color || "#888", size: 0 };
  langs[e.node.name].size += e.size;
}
const langTotal = Object.values(langs).reduce((s, l) => s + l.size, 0) || 1;
const topLangs = Object.values(langs).sort((a, b) => b.size - a.size).slice(0, 5)
  .map((l) => ({ ...l, pct: (l.size / langTotal) * 100 }));
const newThisYear = repos.filter((r) => r.createdAt.startsWith(String(year)));
const topRepos = [...repos]
  .filter((r) => r.pushedAt.startsWith(String(year)) && r.name !== cfg.user)
  .sort((a, b) => b.stargazerCount - a.stargazerCount || (b.description ? 1 : 0) - (a.description ? 1 : 0) || b.pushedAt.localeCompare(a.pushedAt))
  .slice(0, 5);

// Coding personality
const weekend = byWeekday[0] + byWeekday[6];
const perDay = total / Math.max(activeDays, 1);
let personality = ["The Steady Shipper", "Shows up and ships, week after week."];
if (weekend / Math.max(total, 1) > 0.33) personality = ["The Weekend Hacker", "Saturdays are for shipping."];
else if (activeDays > 250) personality = ["The Relentless Builder", `Active on ${activeDays} days this year.`];
else if (perDay > 15) personality = ["The Sprint Machine", "Long quiet stretches, then huge bursts."];
else if (newThisYear.length >= 15) personality = ["The Serial Founder", `Started ${newThisYear.length} new public repos this year.`];

// ---------- SVG helpers (own design) ----------
const W = 1000;
const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => n.toLocaleString("en-US");
const FONT = `font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"`;
const MONO = `font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"`;
const A = cfg.accent, B = cfg.accent2;

function frame(h, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B0B1A"/><stop offset="1" stop-color="#151036"/></linearGradient>
  <linearGradient id="ac" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${A}"/><stop offset="1" stop-color="${B}"/></linearGradient>
  <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#ffffff" stroke-opacity="0.035"/></pattern>
</defs>
<rect width="${W}" height="${h}" rx="22" fill="url(#bg)"/>
<rect width="${W}" height="${h}" rx="22" fill="url(#grid)"/>
<rect x="0.5" y="0.5" width="${W - 1}" height="${h - 1}" rx="22" fill="none" stroke="#ffffff" stroke-opacity="0.08"/>
<style>
</style>
${body}
</svg>`;
}
const label = (x, y, t) => `<text x="${x}" y="${y}" ${MONO} font-size="13" letter-spacing="2" fill="${B}">${esc(t.toUpperCase())}</text>`;
const d = (i) => `style="animation-delay:${(i * 0.08).toFixed(2)}s"`;

// ---------- Cards ----------
function hero() {
  const h = 300;
  // mini contribution strip on the right
  const recent = days.slice(-7 * 26);
  const max = Math.max(1, ...recent.map((x) => x.contributionCount));
  const cells = recent.map((x, i) => {
    const col = Math.floor(i / 7), row = i % 7, v = x.contributionCount / max;
    const op = x.contributionCount === 0 ? 0.06 : 0.25 + 0.75 * v;
    return `<rect x="${600 + col * 13}" y="${70 + row * 13}" width="10" height="10" rx="2.5" fill="${v > 0.5 ? B : A}" fill-opacity="${op.toFixed(2)}"/>`;
  }).join("");
  return frame(h, `
<circle cx="880" cy="-40" r="220" fill="${A}" fill-opacity="0.12"/>
<circle cx="980" cy="320" r="160" fill="${B}" fill-opacity="0.08"/>
<g class="fade">${label(56, 70, `GitHub Wrapped · ${year}`)}</g>
<g class="fade" ${d(1)}><text x="56" y="140" ${FONT} font-size="58" font-weight="800" fill="#fff">Hi, I'm ${esc(cfg.handle)}</text></g>
<g class="fade" ${d(2)}><text x="56" y="180" ${FONT} font-size="22" fill="#C9C6E8">${esc(cfg.name)} · ${esc(cfg.location)}</text></g>
<g class="fade" ${d(3)}><text x="56" y="216" ${FONT} font-size="16" fill="#8E8AB8">${esc(cfg.tagline)}</text></g>
<rect x="56" y="240" width="120" height="5" rx="2.5" fill="url(#ac)"/>
<g class="fade" ${d(4)}>${cells}<text x="600" y="186" ${MONO} font-size="11" fill="#8E8AB8">last 26 weeks</text></g>
<text x="944" y="270" text-anchor="end" ${MONO} font-size="11" fill="#5F5B8A">updated ${to.slice(0, 10)}</text>`, `${cfg.name} GitHub Wrapped ${year}`);
}

function statsCard() {
  const h = 510;
  const tiles = [
    ["Contributions", fmt(total), `in ${year}`],
    ["Current streak", `${current}d`, `longest ${longest}d`],
    ["Best month", MONTHS[bestMonthIdx], `${fmt(byMonth[bestMonthIdx])} contributions`],
    ["Best day", `${bestDay.contributionCount}`, new Date(bestDay.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })],
    ["Active days", `${activeDays}`, `favourite: ${WEEKDAYS[bestWeekday]}`],
    ["Stars earned", fmt(stars), `${u.repositories.totalCount} public repos`],
  ];
  const tw = 282, th = 104;
  const tilesSvg = tiles.map(([k, v, s], i) => {
    const x = 56 + (i % 3) * (tw + 16), y = 90 + Math.floor(i / 3) * (th + 16);
    return `<g class="fade" ${d(i)}><rect x="${x}" y="${y}" width="${tw}" height="${th}" rx="14" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.07"/>
<text x="${x + 20}" y="${y + 30}" ${FONT} font-size="13" fill="#8E8AB8">${esc(k)}</text>
<text x="${x + 20}" y="${y + 70}" ${FONT} font-size="34" font-weight="800" fill="#fff">${esc(v)}</text>
<text x="${x + 20}" y="${y + 92}" ${FONT} font-size="12" fill="#6F6B9A">${esc(s)}</text></g>`;
  }).join("");
  // language bar
  let x = 56; const bw = 560, by = 390;
  const bar = topLangs.map((l) => { const w = (bw * l.pct) / 100; const r = `<rect x="${x.toFixed(1)}" y="${by}" width="${Math.max(w - 2, 1).toFixed(1)}" height="12" rx="3" fill="${l.color}"/>`; x += w; return r; }).join("");
  const legend = topLangs.map((l, i) => `<circle cx="${62 + (i % 3) * 190}" cy="${by + 42 + Math.floor(i / 3) * 24}" r="5" fill="${l.color}"/><text x="${74 + (i % 3) * 190}" y="${by + 47 + Math.floor(i / 3) * 24}" ${FONT} font-size="13" fill="#C9C6E8">${esc(l.name)} <tspan fill="#6F6B9A">${l.pct.toFixed(1)}%</tspan></text>`).join("");
  return frame(h, `
${label(56, 60, `This year in numbers`)}
${tilesSvg}
<g class="fade" ${d(6)}>${label(56, 372, "Top languages")}${bar}${legend}</g>
<g class="fade" ${d(7)}>
<rect x="656" y="358" width="288" height="120" rx="14" fill="url(#ac)" fill-opacity="0.16" stroke="${A}" stroke-opacity="0.5"/>
<text x="676" y="386" ${MONO} font-size="12" letter-spacing="2" fill="${B}">CODING PERSONALITY</text>
<text x="676" y="424" ${FONT} font-size="24" font-weight="800" fill="#fff">${esc(personality[0])}</text>
<text x="676" y="454" ${FONT} font-size="13" fill="#C9C6E8">${esc(personality[1])}</text></g>`, "GitHub stats this year");
}

function wrap(s, n) {
  const words = String(s || "").split(/\s+/); const lines = [""];
  for (const w of words) { if ((lines.at(-1) + " " + w).trim().length > n) lines.push(w); else lines[lines.length - 1] = (lines.at(-1) + " " + w).trim(); }
  return lines.slice(0, 2).map((l, i, a) => (i === 1 && words.join(" ").length > a.join(" ").length ? l.replace(/.{0,1}$/, "…") : l));
}

function topCard() {
  const rows = topRepos.map((r, i) => {
    const y = 96 + i * 78;
    const desc = wrap(r.description || r.homepageUrl || "", 78);
    return `<g class="fade" ${d(i)}>
<text x="56" y="${y + 30}" ${FONT} font-size="30" font-weight="800" fill="url(#ac)">${String(i + 1).padStart(2, "0")}</text>
<text x="112" y="${y + 18}" ${FONT} font-size="19" font-weight="700" fill="#fff">${esc(r.name)}</text>
${desc.map((l, j) => `<text x="112" y="${y + 40 + j * 17}" ${FONT} font-size="13" fill="#8E8AB8">${esc(l)}</text>`).join("")}
<circle cx="806" cy="${y + 13}" r="5" fill="${r.primaryLanguage?.color || "#888"}"/>
<text x="818" y="${y + 18}" ${FONT} font-size="13" fill="#C9C6E8">${esc(r.primaryLanguage?.name || "—")}</text>
<text x="944" y="${y + 18}" text-anchor="end" ${FONT} font-size="13" fill="#C9C6E8">★ ${r.stargazerCount}</text>
${i < topRepos.length - 1 ? `<line x1="112" x2="944" y1="${y + 64}" y2="${y + 64}" stroke="#fff" stroke-opacity="0.06"/>` : ""}</g>`;
  }).join("");
  const h = 120 + topRepos.length * 78;
  const nums = [["new repos", newThisYear.length], ["commits", cc.totalCommitContributions + cc.restrictedContributionsCount], ["PRs", cc.totalPullRequestContributions], ["issues", cc.totalIssueContributions]];
  const numSvg = nums.map(([k, v], i) => `<text x="${944 - (3 - i) * 120}" y="60" text-anchor="end" ${FONT} font-size="13" fill="#8E8AB8"><tspan font-weight="800" font-size="18" fill="#fff">${fmt(v)}</tspan> ${k}</text>`).join("");
  return frame(h, `${label(56, 60, "Top repos this year")}${numSvg}${rows}`, "Top repos and numbers this year");
}

function careerCard() {
  const j = cfg.journey, h = 290, x0 = 150, x1 = 850, step = (x1 - x0) / Math.max(j.length - 1, 1);
  const nodes = j.map((e, i) => {
    const x = x0 + i * step, up = i % 2 === 0;
    return `<g class="fade" ${d(i)}>
<circle cx="${x}" cy="170" r="9" fill="#0B0B1A" stroke="url(#ac)" stroke-width="3"/>
<circle cx="${x}" cy="170" r="3.5" fill="${i === j.length - 1 ? B : A}"/>
<text x="${x}" y="${up ? 130 : 212}" text-anchor="middle" ${MONO} font-size="11" letter-spacing="1.5" fill="${B}">${esc(e.when.toUpperCase())}</text>
<text x="${x}" y="${up ? 110 : 234}" text-anchor="middle" ${FONT} font-size="15" font-weight="700" fill="#fff">${esc(e.title)}</text>
<text x="${x}" y="${up ? 92 : 252}" text-anchor="middle" ${FONT} font-size="11" fill="#8E8AB8">${esc(e.where)}</text></g>`;
  }).join("");
  return frame(h, `${label(56, 36, "Journey so far")}
<line x1="${x0}" x2="${x1}" y1="170" y2="170" stroke="${A}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.7"/>${nodes}`, "Career and milestones so far");
}

const out = join(here, "cards");
await mkdir(out, { recursive: true });
for (const [name, svg] of Object.entries({ hero: hero(), stats: statsCard(), top: topCard(), career: careerCard() })) {
  await writeFile(join(out, `${name}.svg`), svg);
  console.log(`wrote cards/${name}.svg`);
}
