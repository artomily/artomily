// GitHub Wrapped card generator for the artomily profile README.
// Usage: GITHUB_TOKEN=... node wrapped/generate.mjs
// Fonts: Bricolage Grotesque and JetBrains Mono (SIL OFL 1.1, see wrapped/fonts/OFL-*.txt).
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(await readFile(join(here, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const now = new Date();
const year = now.getUTCFullYear();

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "wrapped-generator" },
  body: JSON.stringify({
    variables: { login: cfg.user, from: `${year}-01-01T00:00:00Z`, to: now.toISOString() },
    query: `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
      contributionsCollection(from:$from,to:$to){
        totalPullRequestContributions totalPullRequestReviewContributions
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount weekday } } }
        commitContributionsByRepository(maxRepositories:25){ repository{ name isPrivate primaryLanguage{name} } contributions{ totalCount } }
      }
      repositories(first:100, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
        totalCount nodes{ stargazerCount languages(first:10){ edges{ size node{ name } } } } }
    } }`,
  }),
});
const json = await res.json();
if (json.errors) throw new Error(JSON.stringify(json.errors));
const u = json.data.user, cc = u.contributionsCollection;

// ---------- numbers ----------
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const total = cc.contributionCalendar.totalContributions;
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount) current++;
  else if (i !== days.length - 1) break;
}
const active = days.filter((d) => d.contributionCount).length;
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const DAYS_LONG = ["Sundays","Mondays","Tuesdays","Wednesdays","Thursdays","Fridays","Saturdays"];
const byMonth = Array(12).fill(0), byWd = Array(7).fill(0);
for (const d of days) { byMonth[+d.date.slice(5, 7) - 1] += d.contributionCount; byWd[d.weekday] += d.contributionCount; }
const bestM = byMonth.indexOf(Math.max(...byMonth));
const bestWd = byWd.indexOf(Math.max(...byWd));
const biggest = days.reduce((a, b) => (b.contributionCount > a.contributionCount ? b : a), days[0]);
const repos = u.repositories.nodes;
const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
const langMap = {};
for (const r of repos) for (const e of r.languages.edges) langMap[e.node.name] = (langMap[e.node.name] || 0) + e.size;
const langSum = Object.values(langMap).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(langMap).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, s]) => ({ name, pct: Math.round((s / langSum) * 100) }));
// public repos only, so private repo names never leak into the card
const topRepos = cc.commitContributionsByRepository.filter((r) => !r.repository.isPrivate && r.repository.name !== cfg.user && !(cfg.hideRepos || []).includes(r.repository.name)).sort((a, b) => (cfg.pinTop || []).includes(b.repository.name) - (cfg.pinTop || []).includes(a.repository.name)).slice(0, 4);

const weekendShare = (byWd[0] + byWd[6]) / Math.max(total, 1);
const perDay = total / Math.max(active, 1);
const personality =
  weekendShare > 0.33 ? ["The Weekend Hacker", `${Math.round(weekendShare * 100)}% of the work landed on weekends.`]
  : active > 250 ? ["The Daily Shipper", `Active on ${active} days. Something shipped almost every day.`]
  : perDay > 12 ? ["The Sprint Machine", `Active on ${active} days, about ${Math.round(perDay)} contributions each.`]
  : ["The Steady Builder", `Active on ${active} days. Consistency beats intensity.`];

// ---------- design system ----------
const C = { ink: "#121212", cream: "#F4F1EA", lime: "#C8F25A", pink: "#F47FA8", lilac: "#C9B8FF", orange: "#FF6A3D", violet: "#4A12F0", muted: "#9A978F" };
const W = 880;
const b64 = async (f) => (await readFile(join(here, "fonts", f))).toString("base64");
const fonts = `@font-face{font-family:BG;font-weight:800;src:url(data:font/woff2;base64,${await b64("bricolage-800.woff2")}) format("woff2")}
@font-face{font-family:BG;font-weight:600;src:url(data:font/woff2;base64,${await b64("bricolage-600.woff2")}) format("woff2")}
@font-face{font-family:JB;font-weight:500;src:url(data:font/woff2;base64,${await b64("jetbrains-mono-500.woff2")}) format("woff2")}`;
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => n.toLocaleString("en-US");
const disp = (x, y, size, fill, text, o = "") => `<text x="${x}" y="${y}" font-family="BG, sans-serif" font-weight="800" font-size="${size}" letter-spacing="${(-size * 0.035).toFixed(1)}" fill="${fill}" ${o}>${esc(text)}</text>`;
const semi = (x, y, size, fill, text, o = "") => `<text x="${x}" y="${y}" font-family="BG, sans-serif" font-weight="600" font-size="${size}" fill="${fill}" ${o}>${esc(text)}</text>`;
const mono = (x, y, size, fill, text, o = "") => `<text x="${x}" y="${y}" font-family="JB, monospace" font-weight="500" font-size="${size}" letter-spacing="1.6" fill="${fill}" ${o}>${esc(String(text).toUpperCase())}</text>`;
const sparkle = (cx, cy, r, fill) => `<path d="M${cx} ${cy - r}C${cx + r * 0.12} ${cy - r * 0.12} ${cx + r * 0.12} ${cy - r * 0.12} ${cx + r} ${cy}C${cx + r * 0.12} ${cy + r * 0.12} ${cx + r * 0.12} ${cy + r * 0.12} ${cx} ${cy + r}C${cx - r * 0.12} ${cy + r * 0.12} ${cx - r * 0.12} ${cy + r * 0.12} ${cx - r} ${cy}C${cx - r * 0.12} ${cy - r * 0.12} ${cx - r * 0.12} ${cy - r * 0.12} ${cx} ${cy - r}Z" fill="${fill}"/>`;

// Entrance motion: CSS only (GitHub strips JS). fill-mode "backwards" means the
// resting state is the final layout, so if animation is unsupported or disabled
// everything is simply visible.
const MOTION = `
.up{animation:m-up .7s cubic-bezier(.16,.9,.3,1) backwards}
.pop{transform-box:fill-box;transform-origin:50% 50%;animation:m-pop .65s cubic-bezier(.34,1.5,.6,1) backwards}
.bar{transform-box:fill-box;transform-origin:50% 100%;animation:m-bar .9s cubic-bezier(.16,.9,.3,1) backwards}
.fill{transform-box:fill-box;transform-origin:0 50%;animation:m-fill 1.1s cubic-bezier(.16,.9,.3,1) backwards}
.fade{animation:m-fade .5s ease-out backwards}
.spin{transform-box:fill-box;transform-origin:50% 50%;animation:m-pop .65s cubic-bezier(.34,1.5,.6,1) backwards,m-twinkle 3.2s ease-in-out 1.2s infinite}
.rot{transform-box:fill-box;transform-origin:50% 50%;animation:m-rot 24s linear infinite}
.tw{transform-box:fill-box;transform-origin:50% 50%;animation:m-tw 2.6s ease-in-out infinite}
.fl{animation:m-fl 6s ease-in-out infinite}
.sh{animation:m-sh 4.8s ease-in-out infinite}
.bar{animation-name:m-baro}
.fillo{transform-box:fill-box;transform-origin:0 50%;animation:m-fillo 1s cubic-bezier(.16,.9,.3,1) backwards}
.draw{stroke-dasharray:1;animation:m-draw 1s cubic-bezier(.65,0,.35,1) backwards}
.pulse{transform-box:fill-box;transform-origin:50% 50%;animation:m-pulse 2.4s ease-out 1.6s infinite}
.beat{transform-box:fill-box;transform-origin:50% 50%;animation:m-beat 2.4s ease-in-out 1.6s infinite}
.cur{animation:m-cur 1.1s steps(1) infinite}
.cnt{animation:m-cnt 1.2s cubic-bezier(.2,.7,.3,1) backwards}
@keyframes m-rot{to{transform:rotate(360deg)}}
@keyframes m-tw{0%,100%{opacity:.25;transform:scale(.6)}50%{opacity:1;transform:scale(1)}}
@keyframes m-fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes m-sh{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes m-baro{0%{transform:scaleY(0)}70%{transform:scaleY(1.12)}85%{transform:scaleY(.97)}100%{transform:scaleY(1)}}
@keyframes m-fillo{0%{transform:scaleX(0)}70%{transform:scaleX(1.05)}85%{transform:scaleX(.99)}100%{transform:scaleX(1)}}
@keyframes m-draw{0%{stroke-dashoffset:1}100%{stroke-dashoffset:0}}
@keyframes m-pulse{0%{opacity:.7;transform:scale(1)}70%,100%{opacity:0;transform:scale(1.35,1.7)}}
@keyframes m-beat{0%,100%{transform:scale(1)}12%{transform:scale(1.08)}24%{transform:scale(1)}}
@keyframes m-cur{0%{fill-opacity:1}50%{fill-opacity:0}}
@keyframes m-up{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:translateY(0)}}
@keyframes m-pop{0%{opacity:0;transform:scale(.55) rotate(-8deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes m-bar{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}
@keyframes m-fill{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}
@keyframes m-cnt{0%{transform:translateY(var(--d))}100%{transform:translateY(0)}}
@keyframes m-fade{0%{opacity:0}100%{opacity:1}}
@keyframes m-twinkle{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(.82) rotate(45deg)}}
@media (prefers-reduced-motion:reduce){.up,.pop,.bar,.fill,.fade,.spin,.rot,.tw,.fl,.sh,.fillo,.draw,.pulse,.beat,.cur,.cnt{animation:none}}`;
const an = (cls, delay, inner) => `<g class="${cls}" style="animation-delay:${delay.toFixed(2)}s">${inner}</g>`;

// Count-up: a clipped "reel" of the number at rising fractions stacked above the
// final value; the reel slides down in steps. Resting state (no animation /
// reduced motion) is the final frame at its normal position, so it is always correct.
let cntId = 0;
function countUp(x, y, size, fill, n, delay, o = "", fmtFn = fmt) {
  const F = 9, lh = size * 1.15, id = `n${cntId++}`;
  const fr = Array.from({ length: F }, (_, k) => Math.round(n * Math.pow((k + 1) / F, 0.6)));
  const frames = [0, ...fr.slice(0, -1)].map((v, k) => disp(x, (y - (F - k) * lh).toFixed(1), size, fill, fmtFn(v), o)).join("");
  return `<clipPath id="${id}"><rect x="0" y="${(y - size * 0.92).toFixed(1)}" width="${W}" height="${(size * 1.08).toFixed(1)}"/></clipPath><g clip-path="url(#${id})"><g class="cnt" style="--d:${(F * lh).toFixed(1)}px;animation-delay:${delay.toFixed(2)}s;animation-timing-function:steps(${F},end)">${frames}${disp(x, y, size, fill, fmtFn(n), o)}</g></g>`;
}
// small twinkling star (opacity/scale loop), staggered
const twinkle = (cx, cy, r, fill, delay) => `<g class="tw" style="animation-delay:${delay}s">${sparkle(cx, cy, r, fill)}</g>`;
// blinking cursor appended inside a <text>
const CUR = (fill) => `<tspan class="cur" fill="${fill}">_</tspan>`;
const withCur = (t, fill) => t.replace(/<\/text>$/, `${CUR(fill)}</text>`);
// cheap deterministic hash -> [0,1)
const hash = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };

// Story-style progress bar: 5 segments, the first `step` filled.
function progress(step, on, off) {
  const seg = 156.8, gap = 8;
  return Array.from({ length: 5 }, (_, i) => `<rect x="${(32 + i * (seg + gap)).toFixed(1)}" y="28" width="${seg}" height="4" rx="2" fill="${off}"/>${i < step ? an("fill", i === step - 1 ? 0.15 : 0, `<rect x="${(32 + i * (seg + gap)).toFixed(1)}" y="28" width="${seg}" height="4" rx="2" fill="${on}"/>`) : ""}`).join("");
}
function card(h, bg, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${fonts}${MOTION}</style>
<defs><clipPath id="c"><rect width="${W}" height="${h}" rx="32"/></clipPath></defs>
<g clip-path="url(#c)"><rect width="${W}" height="${h}" fill="${bg}"/>
${body}
</g></svg>`;
}

// ---------- cards ----------
function hero() {
  return card(460, C.ink, `${progress(1, C.cream, "#3a3a3a")}
<g class="fl" style="animation-duration:7s">${an("pop", 0.2, `<circle cx="742" cy="168" r="134" fill="${C.lime}"/>`)}</g>
<g class="fl" style="animation-duration:5.5s;animation-delay:-2s">${an("pop", 0.4, `<rect x="578" y="252" width="132" height="132" rx="26" fill="${C.violet}" transform="rotate(-11 644 318)"/>`)}</g>
<g class="fl" style="animation-duration:8s;animation-delay:-4s">${an("pop", 0.55, `<circle cx="826" cy="436" r="128" fill="${C.pink}"/>`)}</g>
<g class="rot">${an("spin", 0.8, sparkle(818, 286, 34, C.cream))}</g>
${twinkle(560, 110, 9, C.lime, 0)}${twinkle(870, 60, 7, C.cream, 0.9)}${twinkle(470, 236, 8, C.pink, 1.7)}
${an("up", 0, mono(48, 92, 14, C.lime, `GitHub Wrapped · @${cfg.user}`))}
${an("up", 0.1, disp(44, 190, 92, C.cream, `${cfg.displayName}’s`))}
${an("up", 0.22, disp(44, 280, 92, C.lime, String(year)))}
${an("up", 0.34, withCur(disp(44, 370, 92, C.cream, "Wrapped"), C.lime))}
${an("up", 0.5, semi(48, 420, 20, "#D8D5CD", cfg.subtitle))}`, `${cfg.displayName}'s ${year} GitHub Wrapped`);
}

function stats() {
  const H = 1054, max = Math.max(...byMonth, 1);
  const bars = byMonth.map((v, i) => {
    const x = 52 + i * 38.3, bh = Math.max(6, (v / max) * 70), y = 272 - bh;
    return `${an("bar", 0.45 + i * 0.05, `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="30" height="${bh.toFixed(1)}" rx="7" fill="${i === bestM ? C.ink : "#9AB342"}"/>`)}
${mono(x + 15, 298, 11, i === bestM ? C.ink : "#5b6a26", MONTHS[i][0], 'text-anchor="middle"')}`;
  }).join("");
  // contribution grid, last 53 weeks
  const weeks = days.reduce((a, d, i) => { const w = Math.floor((i + days[0].weekday) / 7); (a[w] ||= []).push(d); return a; }, []);
  const cmax = Math.max(...days.map((d) => d.contributionCount), 1);
  const grid = weeks.slice(-53).map((w, wi) => an("fade", 1.1 + wi * 0.02, w.map((d) => {
    const v = d.contributionCount / cmax;
    const fill = !d.contributionCount ? "#2c2c2c" : v > 0.6 ? C.lime : v > 0.25 ? "#9AB342" : "#5f7a2a";
    const h = hash(wi * 7 + d.weekday + 1);
    const sh = d.contributionCount && h < 0.3 ? ` class="sh" style="animation-delay:${(2 + h * 16).toFixed(2)}s;animation-duration:${(3.5 + hash(wi + d.weekday * 53) * 3).toFixed(1)}s"` : "";
    return `<rect${sh} x="${(26 + wi * 15.6).toFixed(1)}" y="${872 + d.weekday * 15.6}" width="12" height="12" rx="2" fill="${fill}"/>`;
  }).join(""))).join("");
  const lcol = [C.lime, C.pink, C.lilac];
  let lx = 24;
  const lbar = langs.map((l, i) => { const w = 832 * (l.pct / Math.max(langs.reduce((s, x) => s + x.pct, 0), 1)); const r = `<rect class="fillo" style="animation-delay:${(0.6 + i * 0.25).toFixed(2)}s" x="${lx.toFixed(1)}" y="624" width="${w.toFixed(1)}" height="28" fill="${lcol[i]}"/>`; lx += w; return r; }).join("");
  let gx = 24;
  const legend = langs.map((l, i) => { const t = `${l.name} ${l.pct}%`; const s = `<rect x="${gx}" y="675" width="14" height="14" rx="3" fill="${lcol[i]}"/>${mono(gx + 22, 688, 14, C.cream, t)}`; gx += 44 + t.length * 10; return s; }).join("");
  const tile = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="28" fill="${fill}"/>`;
  return card(H, C.ink, `${progress(2, C.cream, "#3a3a3a")}
${an("up", 0, `${tile(24, 48, 508, 270, C.lime)}${withCur(mono(52, 92, 14, C.ink, "Contributions"), C.ink)}${countUp(46, 196, fmt(total).length > 3 ? 96 : 120, C.ink, total, 0.3)}`)}${bars}
${an("up", 0.1, `${tile(548, 48, 308, 270, C.pink)}${mono(576, 92, 14, C.ink, "Longest streak")}${countUp(570, 196, 120, C.ink, longest, 0.4, "", String)}${semi(576, 238, 26, C.ink, "days in a row")}${mono(576, 290, 13, C.ink, `Current streak: ${current} days`)}`)}
${an("up", 0.2, `${tile(24, 334, 267, 210, C.lilac)}${mono(48, 374, 14, C.ink, "Best month")}${disp(44, 484, 76, C.ink, MONTHS[bestM].slice(0, 3))}${mono(48, 518, 12, C.ink, `${fmt(byMonth[bestM])} contributions`)}`)}
${an("up", 0.28, `${tile(307, 334, 267, 210, C.orange)}${mono(331, 374, 14, C.ink, "Best day")}${disp(327, 484, 76, C.ink, DAYS[bestWd])}${mono(331, 518, 12, C.ink, `${fmt(byWd[bestWd])} on ${DAYS_LONG[bestWd]}`)}`)}
${an("up", 0.36, `${tile(590, 334, 266, 210, C.violet)}${mono(614, 374, 14, C.cream, "Stars")}${countUp(610, 484, 76, C.cream, stars, 0.6)}${mono(614, 518, 12, C.cream, `Across ${u.repositories.totalCount} public repos`)}`)}<g class="rot" style="animation-duration:30s">${an("spin", 0.7, sparkle(812, 378, 26, C.lime))}</g>${twinkle(500, 80, 7, C.ink, 0.4)}${twinkle(840, 590, 6, C.lime, 1.3)}
${an("up", 0.5, `${mono(28, 596, 14, C.cream, "Top languages")}${disp(852, 604, 40, C.cream, langs[0]?.name || "", 'text-anchor="end"')}`)}
<clipPath id="lb"><rect x="24" y="624" width="832" height="28" rx="14"/></clipPath><g clip-path="url(#lb)">${lbar}</g>${an("fade", 0.9, legend)}
<g class="up" style="animation-delay:.8s"><rect x="25" y="717" width="830" height="80" rx="40" fill="none" stroke="${C.cream}" stroke-width="2.5"/>
${mono(60, 764, 14, C.cream, "Coding personality")}${disp(820, 772, 40, C.cream, personality[0], 'text-anchor="end"')}
</g>${semi(440, 838, 20, "#BDBAB2", personality[1], 'text-anchor="middle"')}
${grid}
${mono(28, 1022, 13, C.muted, `github.com/${cfg.user}`)}${mono(852, 1022, 13, C.muted, `1 Jan to ${now.getUTCDate()} ${MONTHS[now.getUTCMonth()].slice(0, 3)} ${year}`, 'text-anchor="end"')}`,
  `${cfg.displayName}'s ${year} GitHub stats: ${fmt(total)} contributions, ${longest} day streak`);
}

function top() {
  const list = topRepos.map((r, i) => {
    const y = 160 + i * 76;
    return an("up", 0.1 + i * 0.12, `${disp(48, y, 44, C.lime, String(i + 1))}${disp(96, y - 6, 28, C.cream, r.repository.name)}
${mono(96, y + 22, 12, "#CFC6FF", `${r.contributions.totalCount} commits · ${r.repository.primaryLanguage?.name || "code"}`)}`);
  }).join("");
  const nums = [
    [active, "days you shipped code"],
    [cc.totalPullRequestContributions, "pull requests opened"],
    [cc.totalPullRequestReviewContributions, "code reviews"],
    [biggest.contributionCount, `on ${+biggest.date.slice(8)} ${MONTHS[+biggest.date.slice(5, 7) - 1].slice(0, 3)}, your biggest day`],
  ].map(([v, k], i) => an("pop", 0.35 + i * 0.12, `${countUp(488, 156 + i * 92, 46, C.cream, v, 0.45 + i * 0.12)}${mono(490, 182 + i * 92, 12, "#CFC6FF", k)}`)).join("");
  return card(520, C.violet, `${progress(3, C.cream, "#7a55ff")}
${an("up", 0, withCur(mono(48, 84, 14, C.lime, "Top repos"), C.lime))}${an("up", 0.05, mono(488, 84, 14, C.lime, "By the numbers"))}${twinkle(842, 70, 8, C.lime, 0)}${twinkle(420, 480, 6, C.cream, 1.2)}${list}${nums}`, `${cfg.displayName}'s top repos and numbers for ${year}`);
}

function career() {
  const rows = cfg.career.map((e, i) => {
    const y = 196 + i * 64;
    const nameW = e.name.length * 21;
    return `<line class="draw" style="animation-delay:${(0.15 + i * 0.12).toFixed(2)}s" pathLength="1" x1="48" x2="832" y1="${y - 40}" y2="${y - 40}" stroke="#D6D1C6" stroke-width="1.5"/><g class="up" style="animation-delay:${(0.25 + i * 0.1).toFixed(2)}s">
${mono(48, y + 6, 15, C.muted, String(i + 1).padStart(2, "0"))}${disp(100, y + 12, 38, C.ink, e.name)}
</g>${e.now ? an("pop", 0.9, `<rect class="pulse" x="${112 + nameW}" y="${y - 14}" width="58" height="26" rx="13" fill="none" stroke="${C.lime}" stroke-width="2"/><g class="beat"><rect x="${112 + nameW}" y="${y - 14}" width="58" height="26" rx="13" fill="${C.lime}"/>${mono(141 + nameW, y + 4, 11, C.ink, "Now", 'text-anchor="middle"')}</g>`) : ""}
${an("fade", 0.45 + i * 0.1, mono(832, y + 6, 13, "#4a4842", `${e.when ? `${e.role} · ${e.when}` : e.role}`, 'text-anchor="end"'))}`;
  }).join("");
  const h = 236 + cfg.career.length * 64;
  return card(h, C.cream, `${progress(4, C.ink, "#C9C4B8")}
${an("up", 0, mono(48, 84, 14, C.ink, "All time"))}${an("up", 0.08, withCur(disp(44, 140, 52, C.ink, cfg.careerTitle), C.orange))}${rows}
<line class="draw" style="animation-delay:${(0.15 + cfg.career.length * 0.12).toFixed(2)}s" pathLength="1" x1="48" x2="832" y1="${156 + cfg.career.length * 64}" y2="${156 + cfg.career.length * 64}" stroke="#D6D1C6" stroke-width="1.5"/>${twinkle(820, 80, 9, C.orange, 0)}${twinkle(780, 120, 6, C.violet, 1.1)}`, `${cfg.displayName}'s journey so far`);
}

const out = join(here, "cards");
await mkdir(out, { recursive: true });
for (const [n, svg] of Object.entries({ hero: hero(), stats: stats(), top: top(), career: career() })) {
  await writeFile(join(out, `${n}.svg`), svg);
  console.log(`wrote cards/${n}.svg`);
}
