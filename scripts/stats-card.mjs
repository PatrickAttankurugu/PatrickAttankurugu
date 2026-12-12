// Builds generated/stats.svg: a contributions card that counts private work.
// GitHub exposes private contributions only as totals (restrictedContributionsCount),
// so the headline numbers come from the contribution calendar, which includes them.
// Run by .github/workflows/stats.yml. Needs GH_TOKEN; a personal token with repo and
// read:user scopes (secret STATS_TOKEN) also lets the PR counts include private repos.
import { mkdirSync, writeFileSync } from "node:fs";

const LOGIN = process.env.GH_LOGIN || "PatrickAttankurugu";
const TOKEN = process.env.GH_TOKEN;
if (!TOKEN) throw new Error("GH_TOKEN is not set");

async function gql(query) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats-card" },
    body: JSON.stringify({ query }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors || body));
  return body.data.user;
}

const COLL = "totalPullRequestReviewContributions restrictedContributionsCount contributionCalendar { totalContributions }";

const base = await gql(`{ user(login: "${LOGIN}") {
  contributionsCollection { contributionYears ${COLL} }
  opened: pullRequests { totalCount }
  merged: pullRequests(states: MERGED) { totalCount }
  issues { totalCount }
} }`);

const years = base.contributionsCollection.contributionYears;
const perYear = await gql(`{ user(login: "${LOGIN}") { ${years
  .map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { ${COLL} }`)
  .join(" ")} } }`);

const allTime = Object.values(perYear).reduce(
  (a, c) => ({ total: a.total + c.contributionCalendar.totalContributions, priv: a.priv + c.restrictedContributionsCount }),
  { total: 0, priv: 0 },
);
const lastYear = base.contributionsCollection;
const since = Math.min(...years);
const fmt = (n) => n.toLocaleString("en-US");
const pct = allTime.total ? Math.round((allTime.priv / allTime.total) * 100) : 0;

const rows = [
  ["Contributions, last 12 months", fmt(lastYear.contributionCalendar.totalContributions)],
  ["Pull requests opened", fmt(base.opened.totalCount)],
  ["Pull requests merged", fmt(base.merged.totalCount)],
  ["Code reviews, last 12 months", fmt(lastYear.totalPullRequestReviewContributions)],
  ["Issues opened", fmt(base.issues.totalCount)],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const font = `font-family="'Segoe UI', Ubuntu, 'Helvetica Neue', Arial, sans-serif"`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="467" height="245" viewBox="0 0 467 245" role="img" aria-label="GitHub contributions including private work">
  <rect width="467" height="245" rx="4.5" fill="#0a0b0d"/>
  <text x="25" y="35" ${font} font-size="18" font-weight="600" fill="#5eead4">Contributions, private work included</text>
  <text x="25" y="98" ${font} font-size="40" font-weight="700" fill="#ffffff">${fmt(allTime.total)}</text>
  <text x="25" y="122" ${font} font-size="13" fill="#e5e7eb">contributions since ${since}</text>
  <text x="25" y="146" ${font} font-size="13" fill="#10b981">${pct}% in private repositories</text>
  <line x1="190" y1="62" x2="190" y2="215" stroke="#115e59" stroke-width="1"/>
${rows
  .map(
    ([label, value], i) => `  <text x="208" y="${78 + i * 30}" ${font} font-size="13" fill="#e5e7eb">${esc(label)}</text>
  <text x="442" y="${78 + i * 30}" ${font} font-size="14" font-weight="700" fill="#ffffff" text-anchor="end">${esc(value)}</text>`,
  )
  .join("\n")}
  <text x="25" y="228" ${font} font-size="10" fill="#6b7280">Updated ${new Date().toISOString().slice(0, 10)}</text>
</svg>
`;

mkdirSync("generated", { recursive: true });
writeFileSync("generated/stats.svg", svg);
console.log(`all-time ${allTime.total} (private ${allTime.priv}), last year ${lastYear.contributionCalendar.totalContributions}`);
