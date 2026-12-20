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

const MONTH_NAMES = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

function processStats(user) {
  const calendar = user.contributionsCollection.contributionCalendar;
  const weeks = calendar.weeks.slice(-53);
  const allDays = weeks.flatMap((w) => w.contributionDays).slice(-365);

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

  const top5Langs = [...langMap.values()]
    .sort((a, b) => b.size - a.size)
    .slice(0, 5)
    .map((l) => ({
      name: l.name,
      color: l.color,
      pct: totalLangSize > 0 ? (l.size / totalLangSize) * 100 : 0,
    }));

  const monthMarkers = [];
  allDays.forEach((d, idx) => {
    if (d.date.slice(8, 10) === "01") {
      const m = parseInt(d.date.slice(5, 7), 10) - 1;
      monthMarkers.push({
        label: MONTH_NAMES[m],
        angleDeg: (idx / allDays.length) * 360 - 90,
      });
    }
  });

  return {
    totalContributions: calendar.totalContributions,
    days: allDays,
    weeklyTotals,
    maxWeek,
    maxDay,
    activeDays,
    longestStreak,
    totalRepos,
    totalStars,
    top5Langs,
    monthMarkers,
    dateWindow: `${firstDate.slice(0, 7).replace("-", ".")} — ${lastDate.slice(0, 7).replace("-", ".")}`,
  };
}

// Strict Swiss / Braun palette: Black, White, Neutral Gray, Signal Orange (#ff4d00)
const THEMES = {
  dark: {
    id: "dark",
    bg: "#0a0a0a",
    border: "#222222",
    hairline: "#1e1e1e",
    textPrimary: "#ffffff",
    textSecondary: "#8a8a8a",
    textMuted: "#525252",
    accent: "#ff4d00",
    // Polar dial
    spokeZero: "#202020",
    spokeLow: "#4a4a4a",
    spokeMid: "#a3a3a3",
    spokeHigh: "#ffffff",
    spokePeak: "#ff4d00",
    ringGuide: "#191919",
    ringOuter: "#262626",
    tickMajor: "#5c5c5c",
    tickMinor: "#242424",
    hubBg: "#0a0a0a",
    hubRing: "#2a2a2a",
    // Inset display
    screenBg: "#050505",
    screenBorder: "#1f1f1f",
    screenGrid: "#161616",
    waveLine: "#ffffff",
    waveStem: "#2b2b2b",
    // Faders (pure monochrome + orange on #1)
    faderSlot: "#141414",
    faderSlotBorder: "#262626",
    faderFillTop: "#ff4d00",
    faderFillOther: "#5c5c5c",
    faderCapBg: "#f5f5f5",
    faderCapBorder: "#ffffff",
    faderCapNotchTop: "#ff4d00",
    faderCapNotchOther: "#0a0a0a",
    faderTick: "#292929",
  },
  light: {
    id: "light",
    bg: "#fafaf8",
    border: "#dadad5",
    hairline: "#e4e4df",
    textPrimary: "#111111",
    textSecondary: "#666662",
    textMuted: "#9c9c96",
    accent: "#ff4d00",
    // Polar dial
    spokeZero: "#e4e4df",
    spokeLow: "#b5b5af",
    spokeMid: "#52524e",
    spokeHigh: "#111111",
    spokePeak: "#ff4d00",
    ringGuide: "#ecece7",
    ringOuter: "#d6d6d0",
    tickMajor: "#85857f",
    tickMinor: "#d8d8d2",
    hubBg: "#fafaf8",
    hubRing: "#d6d6d0",
    // Inset display (matte black display recessed into light surface)
    screenBg: "#111111",
    screenBorder: "#111111",
    screenGrid: "#222222",
    waveLine: "#ffffff",
    waveStem: "#333333",
    // Faders
    faderSlot: "#eaeae5",
    faderSlotBorder: "#d2d2cc",
    faderFillTop: "#ff4d00",
    faderFillOther: "#262626",
    faderCapBg: "#111111",
    faderCapBorder: "#111111",
    faderCapNotchTop: "#ff4d00",
    faderCapNotchOther: "#ffffff",
    faderTick: "#d4d4ce",
  },
};

function renderPolarPane(stats, theme) {
  const cx = 230;
  const cy = 278;
  const rInner = 62;
  const rMaxBar = 136;
  const rBezel = 146;
  const rLabel = 160;
  const parts = [];

  // Subtle concentric scale rings
  for (const r of [84, 108, 132]) {
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.ringGuide}" stroke-width="0.8" />`
    );
  }
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="${rBezel}" fill="none" stroke="${theme.ringOuter}" stroke-width="1" />`
  );

  // 72 crisp perimeter ticks
  for (let i = 0; i < 72; i++) {
    const rad = ((i * 5 - 90) * Math.PI) / 180;
    const isMajor = i % 6 === 0;
    const r0 = rBezel;
    const r1 = rBezel + (isMajor ? 5 : 2.5);
    parts.push(
      `<line x1="${(cx + Math.cos(rad) * r0).toFixed(1)}" y1="${(cy + Math.sin(rad) * r0).toFixed(1)}" x2="${(cx + Math.cos(rad) * r1).toFixed(1)}" y2="${(cy + Math.sin(rad) * r1).toFixed(1)}" stroke="${isMajor ? theme.tickMajor : theme.tickMinor}" stroke-width="${isMajor ? "1" : "0.7"}" />`
    );
  }

  // 12 calendar month labels
  for (const m of stats.monthMarkers) {
    const rad = (m.angleDeg * Math.PI) / 180;
    const lx = cx + Math.cos(rad) * rLabel;
    const ly = cy + Math.sin(rad) * rLabel + 3;
    parts.push(
      `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="dial-month">${m.label}</text>`
    );
  }

  // 365 radial bars (strict monochrome + signal orange for peaks)
  const n = stats.days.length;
  const logMax = Math.log1p(Math.max(10, stats.maxDay));

  for (let i = 0; i < n; i++) {
    const count = stats.days[i].contributionCount;
    const rad = ((i / n) * 360 - 90) * (Math.PI / 180);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    if (count <= 0) {
      parts.push(
        `<line x1="${(cx + cos * rInner).toFixed(1)}" y1="${(cy + sin * rInner).toFixed(1)}" x2="${(cx + cos * (rInner + 3)).toFixed(1)}" y2="${(cy + sin * (rInner + 3)).toFixed(1)}" stroke="${theme.spokeZero}" stroke-width="1" />`
      );
    } else {
      const norm = Math.log1p(count) / logMax;
      const len = 7 + Math.pow(norm, 1.38) * (rMaxBar - rInner - 7);
      let stroke = theme.spokeLow;
      let width = 1.3;
      if (norm >= 0.82) {
        stroke = theme.spokePeak;
        width = 2.0;
      } else if (norm >= 0.56) {
        stroke = theme.spokeHigh;
        width = 1.65;
      } else if (norm >= 0.30) {
        stroke = theme.spokeMid;
        width = 1.45;
      }
      parts.push(
        `<line x1="${(cx + cos * rInner).toFixed(1)}" y1="${(cy + sin * rInner).toFixed(1)}" x2="${(cx + cos * (rInner + len)).toFixed(1)}" y2="${(cy + sin * (rInner + len)).toFixed(1)}" stroke="${stroke}" stroke-width="${width}" />`
      );
    }
  }

  // Crisp 12 o'clock origin notch
  parts.push(
    `<rect x="${cx - 1}" y="${cy - rBezel - 6}" width="2" height="7" fill="${theme.accent}" />`
  );

  // Clean hub — minimal, breathable
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="55" fill="${theme.hubBg}" stroke="${theme.hubRing}" stroke-width="1" />`
  );
  parts.push(
    `<text x="${cx}" y="${cy + 4}" text-anchor="middle" class="hub-num">${formatNum(stats.totalContributions)}</text>`
  );
  parts.push(
    `<text x="${cx}" y="${cy + 21}" text-anchor="middle" class="hub-label">contributions</text>`
  );

  return `
  <g aria-label="365-day contribution dial">
    <text x="28" y="84" class="section-label">365 DAYS</text>
    <text x="432" y="84" text-anchor="end" class="section-meta">${stats.activeDays} active · peak ${stats.maxDay}</text>
    ${parts.join("\n    ")}
  </g>`;
}

function renderWeeklyPane(stats, theme) {
  // Right column starts at x = 460; pane covers x = 460..1000, y = 56..232
  const sx = 488;
  const sy = 98;
  const sw = 484;
  const sh = 110;

  const gx = sx + 18;
  const gy = sy + 18;
  const gw = sw - 36;
  const gh = sh - 34;

  const n = stats.weeklyTotals.length;
  let peakIdx = 0;
  const pts = stats.weeklyTotals.map((val, i) => {
    if (val >= stats.weeklyTotals[peakIdx]) peakIdx = i;
    const px = gx + (i / Math.max(1, n - 1)) * gw;
    const norm = Math.pow(val / stats.maxWeek, 0.78);
    const py = gy + gh - norm * (gh - 6);
    return [px, py, val];
  });

  // Crisp oscilloscope grid
  const grid = [];
  for (let r = 0; r <= 3; r++) {
    const ly = gy + (r / 3) * gh;
    grid.push(
      `<line x1="${gx}" y1="${ly.toFixed(1)}" x2="${gx + gw}" y2="${ly.toFixed(1)}" stroke="${theme.screenGrid}" stroke-width="0.8" />`
    );
  }
  for (let c = 0; c <= 12; c++) {
    const lx = gx + (c / 12) * gw;
    grid.push(
      `<line x1="${lx.toFixed(1)}" y1="${gy}" x2="${lx.toFixed(1)}" y2="${gy + gh}" stroke="${theme.screenGrid}" stroke-width="0.8" />`
    );
  }

  // Crisp hairline vertical stems under each weekly sample (no cheesy blur/glow gradient!)
  const stems = pts
    .map(([px, py], i) => {
      const isPeak = i === peakIdx;
      return `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${(gy + gh).toFixed(1)}" stroke="${isPeak ? theme.accent : theme.waveStem}" stroke-width="${isPeak ? "1.6" : "1"}" />`;
    })
    .join("\n    ");

  // Sharp polyline trace (hardware oscilloscope precision)
  const polyPoints = pts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const peakPt = pts[peakIdx] || [gx, gy];

  const peakAnchor = peakPt[0] > sx + sw - 90 ? "end" : "start";
  const peakTextX = peakAnchor === "end" ? peakPt[0] - 8 : peakPt[0] + 8;

  return `
  <g aria-label="Weekly contribution trace">
    <text x="488" y="84" class="section-label">WEEKLY</text>
    <text x="972" y="84" text-anchor="end" class="section-meta">53 weeks · peak ${formatNum(stats.maxWeek)}</text>
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="6" fill="${theme.screenBg}" stroke="${theme.screenBorder}" stroke-width="1" />
    ${grid.join("\n    ")}
    ${stems}
    <polyline points="${polyPoints}" fill="none" stroke="${theme.waveLine}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" />
    <rect x="${(peakPt[0] - 3).toFixed(1)}" y="${(peakPt[1] - 3).toFixed(1)}" width="6" height="6" fill="${theme.accent}" />
    <text x="${peakTextX.toFixed(1)}" y="${(peakPt[1] + 3).toFixed(1)}" text-anchor="${peakAnchor}" class="screen-peak">${formatNum(stats.maxWeek)}</text>
  </g>`;
}

function renderFaderPane(stats, theme) {
  // Right column y = 232..424
  const x = 488;
  const w = 484;
  const langs = stats.top5Langs;
  const maxPct = Math.max(1, ...langs.map((l) => l.pct));
  const colW = w / Math.max(1, langs.length);

  const trackTop = 290;
  const trackH = 84;
  const trackW = 4;

  const channels = langs
    .map((lang, idx) => {
      const cx = x + idx * colW + colW / 2;
      const isTop = idx === 0;
      const ratio = Math.min(1, Math.max(0.12, (lang.pct / maxPct) * 0.88 + 0.08));
      const knobY = trackTop + trackH * (1 - ratio);
      const fillH = trackTop + trackH - knobY;

      const ticks = [];
      for (let t = 0; t <= 4; t++) {
        const ty = trackTop + (t / 4) * trackH;
        ticks.push(
          `<line x1="${(cx - 14).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(cx - 9).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${theme.faderTick}" stroke-width="0.9" />` +
          `<line x1="${(cx + 9).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(cx + 14).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${theme.faderTick}" stroke-width="0.9" />`
        );
      }

      const shortName =
        lang.name.length > 10 ? lang.name.slice(0, 9) + "…" : lang.name;

      return `
    <g>
      <text x="${cx.toFixed(1)}" y="279" text-anchor="middle" class="fader-pct">${lang.pct.toFixed(1)}%</text>
      ${ticks.join("")}
      <rect x="${(cx - trackW / 2).toFixed(1)}" y="${trackTop}" width="${trackW}" height="${trackH}" rx="1.5" fill="${theme.faderSlot}" stroke="${theme.faderSlotBorder}" stroke-width="0.7" />
      <rect x="${(cx - trackW / 2).toFixed(1)}" y="${knobY.toFixed(1)}" width="${trackW}" height="${Math.max(2, fillH).toFixed(1)}" rx="1" fill="${lang.color}" />
      <rect x="${(cx - 14).toFixed(1)}" y="${(knobY - 4.5).toFixed(1)}" width="28" height="9" rx="1.5" fill="${theme.faderCapBg}" stroke="${theme.faderCapBorder}" stroke-width="0.7" />
      <line x1="${(cx - 8).toFixed(1)}" y1="${knobY.toFixed(1)}" x2="${(cx + 8).toFixed(1)}" y2="${knobY.toFixed(1)}" stroke="${theme.faderCapNotchOther}" stroke-width="1.5" />
      <text x="${cx.toFixed(1)}" y="400" text-anchor="middle" class="fader-name"><tspan fill="${lang.color}">●</tspan><tspan dx="3">${escapeXml(shortName)}</tspan></text>
    </g>`;
    })
    .join("\n");

  return `
  <g aria-label="Language distribution faders">
    <text x="488" y="256" class="section-label">LANGUAGES</text>
    <text x="972" y="256" text-anchor="end" class="section-meta">top 5</text>
    ${channels}
  </g>`;
}

function renderMetricsStrip(stats, theme) {
  // Right column bottom strip y = 424..480 (clean Swiss hairline cells)
  return `
  <g aria-label="Repository metrics">
    <text x="488" y="446" class="metric-key">REPOS</text>
    <text x="488" y="467" class="metric-val">${formatNum(stats.totalRepos)}</text>

    <line x1="600" y1="436" x2="600" y2="470" stroke="${theme.hairline}" stroke-width="1" />
    <text x="620" y="446" class="metric-key">STARS</text>
    <text x="620" y="467" class="metric-val">${formatNum(stats.totalStars)}</text>

    <line x1="724" y1="436" x2="724" y2="470" stroke="${theme.hairline}" stroke-width="1" />
    <text x="744" y="446" class="metric-key">STREAK</text>
    <text x="744" y="467" class="metric-val">${stats.longestStreak}d</text>

    <line x1="846" y1="436" x2="846" y2="470" stroke="${theme.hairline}" stroke-width="1" />
    <text x="972" y="460" text-anchor="end" class="domain">m4sak1.me</text>
  </g>`;
}

function generateSvg(stats, theme) {
  const polar = renderPolarPane(stats, theme);
  const weekly = renderWeeklyPane(stats, theme);
  const faders = renderFaderPane(stats, theme);
  const metrics = renderMetricsStrip(stats, theme);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 488" width="1000" height="488" role="img" aria-label="m4sak1 GitHub Activity">
  <defs>
    <style>
      .wordmark {
        font-family: 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 21px;
        font-weight: 800;
        letter-spacing: -0.03em;
        fill: ${theme.textPrimary};
      }
      .top-date {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 500;
        letter-spacing: 0.04em;
        fill: ${theme.textSecondary};
      }
      .section-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.14em;
        fill: ${theme.textPrimary};
      }
      .section-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 500;
        letter-spacing: 0.02em;
        fill: ${theme.textMuted};
      }
      .dial-month {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8px;
        font-weight: 600;
        letter-spacing: 0.06em;
        fill: ${theme.textMuted};
      }
      .hub-num {
        font-family: 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 26px;
        font-weight: 700;
        letter-spacing: -0.03em;
        fill: ${theme.textPrimary};
      }
      .hub-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 500;
        letter-spacing: 0.04em;
        fill: ${theme.textMuted};
      }
      .screen-peak {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        fill: ${theme.accent};
      }
      .fader-pct {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 600;
        fill: ${theme.textSecondary};
      }
      .fader-pct-top {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        fill: ${theme.accent};
      }
      .fader-name {
        font-family: 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 11px;
        font-weight: 600;
        fill: ${theme.textPrimary};
      }
      .metric-key {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.12em;
        fill: ${theme.textMuted};
      }
      .metric-val {
        font-family: 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 17px;
        font-weight: 700;
        letter-spacing: -0.02em;
        fill: ${theme.textPrimary};
      }
      .domain {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 600;
        fill: ${theme.textPrimary};
      }
    </style>
  </defs>

  <!-- Unified Flat Architectural Surface -->
  <rect x="0.5" y="0.5" width="999" height="487" rx="12" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />

  <!-- Top Header Bar -->
  <text x="28" y="34" class="wordmark">m4sak1</text>
  <text x="972" y="32" text-anchor="end" class="top-date">${escapeXml(stats.dateWindow)}</text>

  <!-- Swiss Architectural Grid Dividers -->
  <line x1="0" y1="56" x2="1000" y2="56" stroke="${theme.hairline}" stroke-width="1" />
  <line x1="460" y1="56" x2="460" y2="488" stroke="${theme.hairline}" stroke-width="1" />
  <line x1="460" y1="228" x2="1000" y2="228" stroke="${theme.hairline}" stroke-width="1" />
  <line x1="460" y1="422" x2="1000" y2="422" stroke="${theme.hairline}" stroke-width="1" />

  <!-- Left Pane: 365-Day Radial Dial -->
  ${polar}

  <!-- Right Top Pane: Weekly Oscilloscope Trace -->
  ${weekly}

  <!-- Right Middle Pane: 5-Band Monochrome + Orange Faders -->
  ${faders}

  <!-- Right Bottom Pane: Clean Tabular Metrics -->
  ${metrics}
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
