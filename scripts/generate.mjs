import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.USERNAME || "m4sa-k1";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const MOCK_DATA_PATH = process.env.MOCK_DATA_PATH || "";
const OUT_DIR = path.resolve(process.cwd(), "assets");

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
            weekday
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) {
      totalCount
      nodes {
        stargazerCount
        forkCount
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function fetchUserData() {
  if (MOCK_DATA_PATH) {
    const raw = JSON.parse(fs.readFileSync(MOCK_DATA_PATH, "utf8"));
    return raw.data.user;
  }
  if (!GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN is required when MOCK_DATA_PATH is not set.");
  }
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${GITHUB_TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "m4sa-k1-profile-generator",
    },
    body: JSON.stringify({
      query: GRAPHQL_QUERY,
      variables: { login: USERNAME },
    }),
  });
  if (!res.ok) {
    throw new Error(`GitHub GraphQL error: ${res.status} ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data.user;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatNum(n) {
  return Number(n).toLocaleString("en-US");
}

function processStats(user) {
  const calendar = user.contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks.slice(-53);
  const allDays = weeks.flatMap((w) => w.contributionDays);
  const firstDate = allDays[0]?.date || "";
  const lastDate = allDays[allDays.length - 1]?.date || "";

  let maxDay = 0;
  let activeDays = 0;
  let longestStreak = 0;
  let runStreak = 0;

  for (const d of allDays) {
    const c = d.contributionCount;
    if (c > maxDay) maxDay = c;
    if (c > 0) {
      activeDays++;
      runStreak++;
      if (runStreak > longestStreak) longestStreak = runStreak;
    } else {
      runStreak = 0;
    }
  }

  // Current streak (allowing today to be 0 if not yet committed today)
  let currentStreak = 0;
  for (let i = allDays.length - 1; i >= 0; i--) {
    const c = allDays[i].contributionCount;
    if (c > 0) {
      currentStreak++;
    } else if (i === allDays.length - 1) {
      continue;
    } else {
      break;
    }
  }

  const weeklyTotals = weeks.map((w) =>
    w.contributionDays.reduce((sum, d) => sum + d.contributionCount, 0)
  );
  const maxWeek = Math.max(1, ...weeklyTotals);

  const repoNodes = user.repositories.nodes || [];
  const totalRepos = user.repositories.totalCount || repoNodes.length;
  const totalStars = repoNodes.reduce((s, r) => s + (r.stargazerCount || 0), 0);

  const langMap = new Map();
  let totalLangSize = 0;
  for (const repo of repoNodes) {
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node.name;
      const color = edge.node.color || "#8b949e";
      const prev = langMap.get(name) || { name, color, size: 0 };
      prev.size += edge.size;
      langMap.set(name, prev);
      totalLangSize += edge.size;
    }
  }

  const sortedLangs = [...langMap.values()].sort((a, b) => b.size - a.size);
  const top5 = sortedLangs.slice(0, 5);
  const otherSize = sortedLangs.slice(5).reduce((s, l) => s + l.size, 0);
  const languages = top5.map((l) => ({
    name: l.name,
    color: l.color,
    pct: totalLangSize > 0 ? (l.size / totalLangSize) * 100 : 0,
  }));
  if (otherSize > 0 && totalLangSize > 0) {
    languages.push({
      name: "Other",
      color: "#6b7280",
      pct: (otherSize / totalLangSize) * 100,
    });
  }

  return {
    totalContributions: calendar.totalContributions,
    weeks,
    weeklyTotals,
    maxWeek,
    maxDay,
    activeDays,
    totalDays: allDays.length,
    longestStreak,
    currentStreak,
    totalRepos,
    totalStars,
    languages,
    dateRange: `${firstDate.replaceAll("-", ".")} — ${lastDate.replaceAll("-", ".")}`,
  };
}

const THEMES = {
  dark: {
    id: "dark",
    bg: "#0b0c10",
    border: "#222530",
    dot: "#ffffff",
    dotOpacity: "0.055",
    panelBg: "#11131a",
    panelBorder: "#232736",
    hairline: "#232736",
    textPrimary: "#f4f5f7",
    textSecondary: "#8e95a8",
    textMuted: "#5b6275",
    accent: "#5eead4",
    accentSoft: "#2dd4bf",
    pillBg: "#161922",
    pillBorder: "#2a2f40",
    floorTop: "#171a23",
    floorLeft: "#11131b",
    floorRight: "#0e1017",
    floorStroke: "#232736",
    // 4 elevation tiers: [top, left, right]
    tiers: [
      ["#2a3342", "#1e2531", "#161c26"],
      ["#2dd4bf", "#14b8a6", "#0f766e"],
      ["#5eead4", "#2dd4bf", "#0d9488"],
      ["#ccfbf1", "#5eead4", "#14b8a6"],
    ],
    waveBase: "#242938",
    waveLow: "#2b3947",
    waveMid: "#2dd4bf",
    waveHigh: "#99f6e4",
    otherColor: "#525866",
  },
  light: {
    id: "light",
    bg: "#ffffff",
    border: "#e4e4e7",
    dot: "#09090b",
    dotOpacity: "0.06",
    panelBg: "#fafafa",
    panelBorder: "#e4e4e7",
    hairline: "#e4e4e7",
    textPrimary: "#09090b",
    textSecondary: "#52525b",
    textMuted: "#a1a1aa",
    accent: "#0d9488",
    accentSoft: "#14b8a6",
    pillBg: "#f4f4f5",
    pillBorder: "#e4e4e7",
    floorTop: "#f1f2f5",
    floorLeft: "#e4e6ec",
    floorRight: "#d8dbe3",
    floorStroke: "#e2e4ea",
    tiers: [
      ["#cbd5e1", "#94a3b8", "#64748b"],
      ["#52525b", "#3f3f46", "#27272a"],
      ["#27272a", "#18181b", "#09090b"],
      ["#14b8a6", "#0d9488", "#0f766e"],
    ],
    waveBase: "#e4e4e7",
    waveLow: "#a1a1aa",
    waveMid: "#27272a",
    waveHigh: "#0d9488",
    otherColor: "#a1a1aa",
  },
};

function getTier(count, maxDay) {
  if (count <= 0) return -1;
  const ratio = Math.log1p(count) / Math.log1p(Math.max(10, maxDay));
  if (ratio < 0.34) return 0;
  if (ratio < 0.62) return 1;
  if (ratio < 0.84) return 2;
  return 3;
}

function getBarHeight(count, maxDay) {
  if (count <= 0) return 0;
  const maxH = 84;
  const minH = 6;
  const norm = Math.log1p(count) / Math.log1p(Math.max(10, maxDay));
  return +(minH + Math.pow(norm, 1.35) * (maxH - minH)).toFixed(1);
}

function renderIsometricSkyline(stats, theme) {
  const ox = 248;
  const oy = 148;
  const dxW = 11.0;
  const dyW = 4.9;
  const dxD = -11.0;
  const dyD = 4.9;
  const pad = 0.88; // slight gap between tiles for architectural crispness
  const halfW = dxW * 0.5 * pad;
  const halfH = dyW * 0.5 * pad;

  const elements = [];

  // Subtle base platform shadow beneath the 53x7 slab
  const p0 = [ox, oy - dyW * 0.5];
  const p1 = [ox + 53 * dxW, oy + 53 * dyW - dyW * 0.5];
  const p2 = [ox + 53 * dxW + 7 * dxD, oy + 53 * dyW + 7 * dyD - dyW * 0.5];
  const p3 = [ox + 7 * dxD, oy + 7 * dyD - dyW * 0.5];
  const slabThickness = 6;

  elements.push(
    `<polygon points="${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p2[0].toFixed(1)},${(p2[1] + slabThickness).toFixed(1)} ${p1[0].toFixed(1)},${(p1[1] + slabThickness).toFixed(1)}" fill="${theme.floorRight}" />`
  );
  elements.push(
    `<polygon points="${p3[0].toFixed(1)},${p3[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p2[0].toFixed(1)},${(p2[1] + slabThickness).toFixed(1)} ${p3[0].toFixed(1)},${(p3[1] + slabThickness).toFixed(1)}" fill="${theme.floorLeft}" />`
  );

  // Painter's algorithm: draw back-to-front (increasing w + d)
  for (let w = 0; w < stats.weeks.length; w++) {
    const days = stats.weeks[w].contributionDays;
    for (let d = 0; d < days.length; d++) {
      const day = days[d];
      const count = day.contributionCount;
      const cx = ox + w * dxW + d * dxD;
      const cy = oy + w * dyW + d * dyD;

      const h = getBarHeight(count, stats.maxDay);
      const tierIdx = getTier(count, stats.maxDay);

      // Diamond vertices at base y = cy
      const topX = cx;
      const topY = cy - halfH;
      const rightX = cx + halfW;
      const rightY = cy;
      const botX = cx;
      const botY = cy + halfH;
      const leftX = cx - halfW;
      const leftY = cy;

      if (h <= 0) {
        elements.push(
          `<polygon points="${topX.toFixed(1)},${topY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)} ${botX.toFixed(1)},${botY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)}" fill="${theme.floorTop}" stroke="${theme.floorStroke}" stroke-width="0.45" />`
        );
      } else {
        const [cTop, cLeft, cRight] = theme.tiers[tierIdx];
        const delay = ((w * 0.018) + (d * 0.01)).toFixed(2);
        elements.push(
          `<g class="bar" style="animation-delay:${delay}s">` +
            `<polygon points="${leftX.toFixed(1)},${(leftY - h).toFixed(1)} ${botX.toFixed(1)},${(botY - h).toFixed(1)} ${botX.toFixed(1)},${botY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)}" fill="${cLeft}" />` +
            `<polygon points="${botX.toFixed(1)},${(botY - h).toFixed(1)} ${rightX.toFixed(1)},${(rightY - h).toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)} ${botX.toFixed(1)},${botY.toFixed(1)}" fill="${cRight}" />` +
            `<polygon points="${topX.toFixed(1)},${(topY - h).toFixed(1)} ${rightX.toFixed(1)},${(rightY - h).toFixed(1)} ${botX.toFixed(1)},${(botY - h).toFixed(1)} ${leftX.toFixed(1)},${(leftY - h).toFixed(1)}" fill="${cTop}" />` +
          `</g>`
        );
      }
    }
  }

  return elements.join("\n    ");
}

function renderWaveformPanel(stats, theme) {
  const x = 602;
  const y = 82;
  const w = 362;
  const h = 122;

  const innerX = x + 18;
  const innerW = w - 36;
  const midY = y + 66;
  const maxAmp = 28;
  const count = stats.weeklyTotals.length;
  const step = innerW / count;
  const barW = Math.max(2.4, step - 2.2);

  const bars = stats.weeklyTotals
    .map((total, i) => {
      const norm = total > 0 ? Math.pow(total / stats.maxWeek, 0.72) : 0;
      const amp = total > 0 ? Math.max(3, norm * maxAmp) : 1.5;
      const bx = innerX + i * step + (step - barW) / 2;
      const by = midY - amp;
      const bh = amp * 2;
      let fill = theme.waveBase;
      if (total > 0) {
        if (norm < 0.35) fill = theme.waveLow;
        else if (norm < 0.72) fill = theme.waveMid;
        else fill = theme.waveHigh;
      }
      return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="${(barW / 2).toFixed(1)}" fill="${fill}" />`;
    })
    .join("\n    ");

  return `
  <g aria-label="Weekly rhythm equalizer">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${theme.panelBg}" stroke="${theme.panelBorder}" stroke-width="1" />
    <text x="${x + 18}" y="${y + 24}" class="panel-label">WEEKLY RHYTHM</text>
    <text x="${x + w - 18}" y="${y + 24}" text-anchor="end" class="panel-meta">PEAK ${formatNum(stats.maxWeek)} / WK</text>
    <line x1="${innerX}" y1="${midY}" x2="${innerX + innerW}" y2="${midY}" stroke="${theme.hairline}" stroke-width="1" />
    ${bars}
    <text x="${x + 18}" y="${y + h - 13}" class="panel-meta">ACTIVE ${stats.activeDays} / ${stats.totalDays} DAYS</text>
    <text x="${x + w - 18}" y="${y + h - 13}" text-anchor="end" class="panel-meta">MAX ${formatNum(stats.maxDay)} / DAY</text>
  </g>`;
}

function renderLanguagesPanel(stats, theme) {
  const x = 36;
  const y = 290;
  const w = 344;
  const h = 152;

  const cx = x + 76;
  const cy = y + 86;
  const r = 40;
  const circ = 2 * Math.PI * r;
  const gap = 2.4;

  let offset = 0;
  const rings = stats.languages
    .map((lang) => {
      const segLen = Math.max(0, (lang.pct / 100) * circ - gap);
      const color = lang.name === "Other" ? theme.otherColor : lang.color;
      const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-dasharray="${segLen.toFixed(2)} ${(circ - segLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += (lang.pct / 100) * circ;
      return el;
    })
    .join("\n    ");

  const topLang = stats.languages[0] || { name: "—", pct: 0 };

  const legend = stats.languages
    .slice(0, 5)
    .map((lang, idx) => {
      const ly = y + 52 + idx * 19;
      const color = lang.name === "Other" ? theme.otherColor : lang.color;
      return (
        `<circle cx="${x + 150}" cy="${ly - 3.5}" r="3.8" fill="${color}" />` +
        `<text x="${x + 162}" y="${ly}" class="lang-name">${escapeXml(lang.name)}</text>` +
        `<text x="${x + w - 18}" y="${ly}" text-anchor="end" class="lang-pct">${lang.pct.toFixed(1)}%</text>`
      );
    })
    .join("\n    ");

  return `
  <g aria-label="Top languages">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${theme.panelBg}" stroke="${theme.panelBorder}" stroke-width="1" />
    <text x="${x + 18}" y="${y + 24}" class="panel-label">TOP LANGUAGES</text>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.hairline}" stroke-width="11" />
    ${rings}
    <text x="${cx}" y="${cy + 3}" text-anchor="middle" class="donut-pct">${Math.round(topLang.pct)}%</text>
    <text x="${cx}" y="${cy + 16}" text-anchor="middle" class="donut-sub">${escapeXml(topLang.name.slice(0, 10))}</text>
    ${legend}
  </g>`;
}

function generateSvg(stats, theme) {
  const skyline = renderIsometricSkyline(stats, theme);
  const waveform = renderWaveformPanel(stats, theme);
  const languages = renderLanguagesPanel(stats, theme);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 540" width="1000" height="540" role="img" aria-label="m4sak1 GitHub 3D Telemetry">
  <defs>
    <pattern id="dot-grid-${theme.id}" width="20" height="20" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="${theme.dot}" fill-opacity="${theme.dotOpacity}" />
    </pattern>
    <style>
      .wordmark {
        font-family: 'Arial Black', 'Hiragino Kaku Gothic StdN', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 23px;
        font-weight: 900;
        letter-spacing: -0.03em;
        fill: ${theme.textPrimary};
      }
      .pill-text {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.14em;
        fill: ${theme.textSecondary};
      }
      .header-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        fill: ${theme.textSecondary};
      }
      .panel-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.16em;
        fill: ${theme.textSecondary};
      }
      .panel-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 600;
        letter-spacing: 0.08em;
        fill: ${theme.textMuted};
      }
      .donut-pct {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 15px;
        font-weight: 800;
        fill: ${theme.textPrimary};
      }
      .donut-sub {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 600;
        fill: ${theme.textMuted};
      }
      .lang-name {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Hiragino Sans', sans-serif;
        font-size: 11.5px;
        font-weight: 600;
        fill: ${theme.textPrimary};
      }
      .lang-pct {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
        fill: ${theme.textSecondary};
      }
      .kpi-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.14em;
        fill: ${theme.textMuted};
      }
      .kpi-val {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.02em;
        fill: ${theme.textPrimary};
      }
      .kpi-accent {
        fill: ${theme.accent};
      }
      .sig {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.1em;
        fill: ${theme.textSecondary};
      }
      .sig-sub {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.12em;
        fill: ${theme.textMuted};
      }
      .bar {
        animation: fadeIn 0.55s ease-out backwards;
      }
      .pulse {
        animation: pulse 2.6s ease-in-out infinite;
      }
      @keyframes fadeIn {
        from { opacity: 0.25; }
        to { opacity: 1; }
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.35; }
      }
      @media (prefers-reduced-motion: reduce) {
        .bar { opacity: 1; animation: none; }
        .pulse { animation: none; }
      }
    </style>
  </defs>

  <!-- Canvas -->
  <rect x="0.5" y="0.5" width="999" height="539" rx="22" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />
  <rect x="1" y="1" width="998" height="538" rx="21.5" fill="url(#dot-grid-${theme.id})" />

  <!-- Top Editorial Bar -->
  <text x="36" y="42" class="wordmark">m4sak1</text>
  <rect x="138" y="24" width="102" height="22" rx="11" fill="${theme.pillBg}" stroke="${theme.pillBorder}" stroke-width="1" />
  <text x="189" y="38.5" text-anchor="middle" class="pill-text">CODE &amp; PHOTO</text>

  <circle cx="782" cy="35" r="3.5" fill="${theme.accent}" class="pulse" />
  <text x="964" y="39" text-anchor="end" class="header-meta">${escapeXml(stats.dateRange)}</text>
  <line x1="36" y1="62" x2="964" y2="62" stroke="${theme.hairline}" stroke-width="1" />

  <!-- Top-Right Weekly Rhythm Equalizer -->
  ${waveform}

  <!-- Centerpiece Isometric 3D Skyline -->
  <g aria-label="Isometric 3D contribution skyline">
    ${skyline}
  </g>

  <!-- Bottom-Left Top Languages -->
  ${languages}

  <!-- Bottom Telemetry Strip -->
  <line x1="36" y1="460" x2="964" y2="460" stroke="${theme.hairline}" stroke-width="1" />

  <text x="36" y="484" class="kpi-label">CONTRIBUTIONS</text>
  <text x="36" y="514" class="kpi-val kpi-accent">${formatNum(stats.totalContributions)}</text>

  <text x="220" y="484" class="kpi-label">REPOSITORIES</text>
  <text x="220" y="514" class="kpi-val">${formatNum(stats.totalRepos)}</text>

  <text x="392" y="484" class="kpi-label">STARS</text>
  <text x="392" y="514" class="kpi-val">${formatNum(stats.totalStars)}</text>

  <text x="524" y="484" class="kpi-label">LONGEST STREAK</text>
  <text x="524" y="514" class="kpi-val">${stats.longestStreak}d</text>

  <text x="964" y="492" text-anchor="end" class="sig">m4sak1.me</text>
  <text x="964" y="511" text-anchor="end" class="sig-sub">CUSTOM 3D TELEMETRY · DAILY SYNC</text>
</svg>
`;
}

async function main() {
  const user = await fetchUserData();
  const stats = processStats(user);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const theme of Object.values(THEMES)) {
    const svg = generateSvg(stats, theme);
    const outPath = path.join(OUT_DIR, `profile-${theme.id}.svg`);
    fs.writeFileSync(outPath, svg, "utf8");
    console.log(`Generated ${outPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
