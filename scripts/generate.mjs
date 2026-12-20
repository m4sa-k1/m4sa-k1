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
      "User-Agent": "m4sa-k1-instrument-generator",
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

  // Place all 12 calendar months accurately at each 1st-of-month boundary (zero duplicates)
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
    activePct: Math.round((activeDays / Math.max(1, allDays.length)) * 100),
    longestStreak,
    totalRepos,
    totalStars,
    top5Langs,
    monthMarkers,
    dateWindow: `${firstDate.slice(0, 7).replace("-", ".")} — ${lastDate.slice(0, 7).replace("-", ".")}`,
  };
}

const THEMES = {
  dark: {
    id: "dark",
    chassisBg: "#0d0d10",
    chassisBorder: "#24242b",
    chassisInnerBorder: "#18181f",
    screwFill: "#1c1c23",
    screwStroke: "#2d2d37",
    moduleBg: "#121217",
    moduleBorder: "#23232c",
    oledBg: "#070709",
    oledBorder: "#24242f",
    oledGrid: "#1a1a22",
    hairline: "#23232c",
    textPrimary: "#f5f5f7",
    textSecondary: "#9494a3",
    textMuted: "#585866",
    accent: "#ff4d00",
    accentGlow: "#ff6a2b",
    spokeBase: "#24242f",
    spokeLow: "#525260",
    spokeMid: "#c8c8d4",
    spokeHigh: "#ffffff",
    spokePeak: "#ff4d00",
    hubBg: "#0b0b0e",
    hubRing: "#2c2c36",
    ringGuide: "#1e1e27",
    tickMajor: "#686878",
    tickMinor: "#2a2a35",
    waveStroke: "#f5f5f7",
    waveGradTop: "#ff4d00",
    waveGradBot: "#070709",
    faderTrack: "#09090c",
    faderTrackBorder: "#23232d",
    faderCapBg: "#e4e4ec",
    faderCapBorder: "#ffffff",
    faderCapNotch: "#111116",
    faderTick: "#2c2c38",
    badgeBg: "#1a1a22",
    badgeBorder: "#2e2e3a",
  },
  light: {
    id: "light",
    chassisBg: "#f2f2ef",
    chassisBorder: "#d4d4cf",
    chassisInnerBorder: "#ffffff",
    screwFill: "#e4e4e0",
    screwStroke: "#c4c4be",
    moduleBg: "#fafaf8",
    moduleBorder: "#dcdcd6",
    // Authentic OP-1 Field dark recessed OLED screen on light anodized aluminum!
    oledBg: "#0e0e12",
    oledBorder: "#27272e",
    oledGrid: "#202028",
    hairline: "#dcdcd6",
    textPrimary: "#111114",
    textSecondary: "#5e5e68",
    textMuted: "#92929c",
    accent: "#ff4d00",
    accentGlow: "#ff6a2b",
    spokeBase: "#dfdfd9",
    spokeLow: "#a1a1aa",
    spokeMid: "#3f3f46",
    spokeHigh: "#111114",
    spokePeak: "#ff4d00",
    hubBg: "#ffffff",
    hubRing: "#d4d4cf",
    ringGuide: "#e5e5df",
    tickMajor: "#71717a",
    tickMinor: "#d4d4cf",
    waveStroke: "#f5f5f7",
    waveGradTop: "#ff4d00",
    waveGradBot: "#0e0e12",
    faderTrack: "#e5e5df",
    faderTrackBorder: "#ccccC5",
    faderCapBg: "#18181c",
    faderCapBorder: "#09090b",
    faderCapNotch: "#ffffff",
    faderTick: "#ccccC5",
    badgeBg: "#e8e8e3",
    badgeBorder: "#d0d0c9",
  },
};

function renderPolarDeck(stats, theme) {
  const cx = 242;
  const cy = 268;
  const rInner = 64;
  const rMaxBar = 132;
  const rBezel = 142;
  const rLabel = 155;
  const parts = [];

  // Concentric calibration / vinyl groove rings
  for (const r of [60, 82, 104, 126, rBezel]) {
    const dash = r === rBezel || r === 60 ? "" : ` stroke-dasharray="2 4"`;
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${r === rBezel ? theme.hairline : theme.ringGuide}" stroke-width="${r === rBezel ? "1" : "0.8"}"${dash} />`
    );
  }

  // 72 precision lens-barrel ticks around outer bezel
  for (let i = 0; i < 72; i++) {
    const rad = ((i * 5 - 90) * Math.PI) / 180;
    const isMajor = i % 6 === 0;
    const r0 = rBezel;
    const r1 = rBezel + (isMajor ? 6 : 3);
    const x1 = cx + Math.cos(rad) * r0;
    const y1 = cy + Math.sin(rad) * r0;
    const x2 = cx + Math.cos(rad) * r1;
    const y2 = cy + Math.sin(rad) * r1;
    parts.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isMajor ? theme.tickMajor : theme.tickMinor}" stroke-width="${isMajor ? "1.2" : "0.8"}" />`
    );
  }

  // Month labels engraved around bezel
  for (const m of stats.monthMarkers) {
    const rad = (m.angleDeg * Math.PI) / 180;
    const lx = cx + Math.cos(rad) * rLabel;
    const ly = cy + Math.sin(rad) * rLabel + 3;
    parts.push(
      `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="bezel-month">${m.label}</text>`
    );
  }

  // 365 radial contribution spokes
  const n = stats.days.length;
  const logMax = Math.log1p(Math.max(10, stats.maxDay));

  for (let i = 0; i < n; i++) {
    const count = stats.days[i].contributionCount;
    const rad = ((i / n) * 360 - 90) * (Math.PI / 180);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    if (count <= 0) {
      const x1 = cx + cos * rInner;
      const y1 = cy + sin * rInner;
      const x2 = cx + cos * (rInner + 3.5);
      const y2 = cy + sin * (rInner + 3.5);
      parts.push(
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${theme.spokeBase}" stroke-width="1.1" stroke-linecap="round" />`
      );
    } else {
      const norm = Math.log1p(count) / logMax;
      const len = 8 + Math.pow(norm, 1.35) * (rMaxBar - rInner - 8);
      const x1 = cx + cos * rInner;
      const y1 = cy + sin * rInner;
      const x2 = cx + cos * (rInner + len);
      const y2 = cy + sin * (rInner + len);

      let stroke = theme.spokeLow;
      let width = 1.4;
      if (norm >= 0.82) {
        stroke = theme.spokePeak;
        width = 2.1;
      } else if (norm >= 0.58) {
        stroke = theme.spokeHigh;
        width = 1.8;
      } else if (norm >= 0.32) {
        stroke = theme.spokeMid;
        width = 1.55;
      }
      parts.push(
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" />`
      );
    }
  }

  // 12 o'clock alignment index triangle (marks today / year seam)
  parts.push(
    `<polygon points="${cx},${cy - rBezel + 1} ${cx - 4},${cy - rBezel - 6} ${cx + 4},${cy - rBezel - 6}" fill="${theme.accent}" />`
  );

  // Center vinyl / click-wheel hub
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="54" fill="${theme.hubBg}" stroke="${theme.hubRing}" stroke-width="1.2" />`
  );
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="48" fill="none" stroke="${theme.ringGuide}" stroke-width="0.8" />`
  );
  parts.push(
    `<text x="${cx}" y="${cy - 12}" text-anchor="middle" class="hub-kicker">365D TOTAL</text>`
  );
  parts.push(
    `<text x="${cx}" y="${cy + 13}" text-anchor="middle" class="hub-num">${formatNum(stats.totalContributions)}</text>`
  );
  parts.push(
    `<text x="${cx}" y="${cy + 29}" text-anchor="middle" class="hub-sub">${stats.activeDays} ACTIVE DAYS</text>`
  );

  return `
  <g aria-label="365-day radial contribution spectrogram">
    <rect x="28" y="76" width="428" height="376" rx="16" fill="${theme.moduleBg}" stroke="${theme.moduleBorder}" stroke-width="1" />
    <text x="46" y="100" class="mod-label">OPTICAL // 365D RADIAL</text>
    <text x="438" y="100" text-anchor="end" class="mod-meta">ISO ${stats.totalContributions}</text>
    ${parts.join("\n    ")}
    <text x="46" y="438" class="mod-meta">f/1.4 · 1/365s</text>
    <text x="438" y="438" text-anchor="end" class="mod-meta">PEAK ${stats.maxDay} / DAY</text>
  </g>`;
}

function buildSmoothPath(points, minY, maxY) {
  if (points.length < 2) return "";
  const clamp = (v) => Math.max(minY, Math.min(maxY, v));
  let d = `M ${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = clamp(p1[1] + (p2[1] - p0[1]) / 6);
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = clamp(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function renderOledOscilloscope(stats, theme) {
  const x = 472;
  const y = 76;
  const w = 500;
  const h = 152;

  const gx = x + 20;
  const gy = y + 40;
  const gw = w - 40;
  const gh = 86;

  // Build points from weeklyTotals
  const n = stats.weeklyTotals.length;
  let peakIdx = 0;
  const pts = stats.weeklyTotals.map((val, i) => {
    if (val >= stats.weeklyTotals[peakIdx]) peakIdx = i;
    const px = gx + (i / Math.max(1, n - 1)) * gw;
    const norm = Math.pow(val / stats.maxWeek, 0.78);
    const py = gy + gh - norm * (gh - 8) - 2;
    return [px, py];
  });

  const linePath = buildSmoothPath(pts, gy + 2, gy + gh - 1);
  const areaPath =
    `${linePath} L ${(gx + gw).toFixed(1)},${(gy + gh).toFixed(1)} L ${gx.toFixed(1)},${(gy + gh).toFixed(1)} Z`;

  // Oscilloscope grid
  const gridLines = [];
  for (let r = 0; r <= 3; r++) {
    const ly = gy + (r / 3) * gh;
    gridLines.push(
      `<line x1="${gx}" y1="${ly.toFixed(1)}" x2="${gx + gw}" y2="${ly.toFixed(1)}" stroke="${theme.oledGrid}" stroke-width="0.9" stroke-dasharray="2 3" />`
    );
  }
  for (let c = 0; c <= 8; c++) {
    const lx = gx + (c / 8) * gw;
    gridLines.push(
      `<line x1="${lx.toFixed(1)}" y1="${gy}" x2="${lx.toFixed(1)}" y2="${gy + gh}" stroke="${theme.oledGrid}" stroke-width="0.9" stroke-dasharray="2 3" />`
    );
  }

  const peakPt = pts[peakIdx] || [gx, gy];
  const peakLabelAnchor = peakPt[0] > x + w - 120 ? "end" : "start";
  const peakLabelX = peakLabelAnchor === "end" ? peakPt[0] - 9 : peakPt[0] + 9;

  return `
  <g aria-label="OLED weekly cadence oscilloscope">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${theme.oledBg}" stroke="${theme.oledBorder}" stroke-width="1.2" />
    <text x="${x + 20}" y="${y + 24}" class="oled-label">CH.01 // CADENCE ENVELOPE</text>
    <text x="${x + w - 20}" y="${y + 24}" text-anchor="end" class="oled-meta">STREAK ${stats.longestStreak}D · ACTIVE ${stats.activePct}%</text>
    ${gridLines.join("\n    ")}
    <path d="${areaPath}" fill="url(#oled-fill-${theme.id})" />
    <path d="${linePath}" fill="none" stroke="${theme.waveStroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    <line x1="${peakPt[0].toFixed(1)}" y1="${gy}" x2="${peakPt[0].toFixed(1)}" y2="${gy + gh}" stroke="${theme.accent}" stroke-width="1" stroke-dasharray="2 2" opacity="0.7" />
    <circle cx="${peakPt[0].toFixed(1)}" cy="${peakPt[1].toFixed(1)}" r="4" fill="${theme.accent}" />
    <circle cx="${peakPt[0].toFixed(1)}" cy="${peakPt[1].toFixed(1)}" r="8" fill="${theme.accent}" opacity="0.22" />
    <text x="${peakLabelX.toFixed(1)}" y="${(peakPt[1] + 3).toFixed(1)}" text-anchor="${peakLabelAnchor}" class="oled-peak">PEAK ${formatNum(stats.maxWeek)}/WK</text>
    <text x="${x + 20}" y="${y + h - 10}" class="oled-foot">53 WEEKS · CONTINUOUS WAVE</text>
    <text x="${x + w - 20}" y="${y + h - 10}" text-anchor="end" class="oled-foot">SYNCED</text>
  </g>`;
}

function renderMixerDeck(stats, theme) {
  const x = 472;
  const y = 242;
  const w = 500;
  const h = 152;

  const langs = stats.top5Langs;
  const maxPct = Math.max(1, ...langs.map((l) => l.pct));
  const colW = (w - 36) / Math.max(1, langs.length);

  const trackTop = y + 52;
  const trackH = 66;
  const trackW = 6;

  const channels = langs
    .map((lang, idx) => {
      const cx = x + 18 + idx * colW + colW / 2;
      // Scale fader travel nicely between 14% and 92% of track so visual hierarchy pops
      const ratio = Math.min(1, Math.max(0.14, (lang.pct / maxPct) * 0.88 + 0.08));
      const knobY = trackTop + trackH * (1 - ratio);
      const fillH = trackTop + trackH - knobY;

      // Subtle tick marks beside the fader slot
      const ticks = [];
      for (let t = 0; t <= 4; t++) {
        const ty = trackTop + (t / 4) * trackH;
        ticks.push(
          `<line x1="${(cx - 12).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(cx - 8).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${theme.faderTick}" stroke-width="0.9" />` +
          `<line x1="${(cx + 8).toFixed(1)}" y1="${ty.toFixed(1)}" x2="${(cx + 12).toFixed(1)}" y2="${ty.toFixed(1)}" stroke="${theme.faderTick}" stroke-width="0.9" />`
        );
      }

      const shortName =
        lang.name.length > 10 ? lang.name.slice(0, 9) + "…" : lang.name;

      return `
    <g>
      <text x="${cx.toFixed(1)}" y="${y + 42}" text-anchor="middle" class="fader-pct">${lang.pct.toFixed(1)}%</text>
      ${ticks.join("")}
      <rect x="${(cx - trackW / 2).toFixed(1)}" y="${trackTop}" width="${trackW}" height="${trackH}" rx="3" fill="${theme.faderTrack}" stroke="${theme.faderTrackBorder}" stroke-width="0.8" />
      <rect x="${(cx - trackW / 2 + 1).toFixed(1)}" y="${knobY.toFixed(1)}" width="${trackW - 2}" height="${Math.max(2, fillH).toFixed(1)}" rx="2" fill="${lang.color}" />
      <rect x="${(cx - 14).toFixed(1)}" y="${(knobY - 5.5).toFixed(1)}" width="28" height="11" rx="3" fill="${theme.faderCapBg}" stroke="${theme.faderCapBorder}" stroke-width="0.8" />
      <line x1="${(cx - 8).toFixed(1)}" y1="${knobY.toFixed(1)}" x2="${(cx + 8).toFixed(1)}" y2="${knobY.toFixed(1)}" stroke="${theme.faderCapNotch}" stroke-width="1.3" stroke-linecap="round" />
      <text x="${cx.toFixed(1)}" y="${y + h - 12.5}" text-anchor="middle" class="fader-name"><tspan fill="${lang.color}">●</tspan><tspan dx="3">${escapeXml(shortName)}</tspan></text>
    </g>`;
    })
    .join("\n");

  return `
  <g aria-label="Language mixer faders">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${theme.moduleBg}" stroke="${theme.moduleBorder}" stroke-width="1" />
    <text x="${x + 18}" y="${y + 22}" class="mod-label">MIXER // LANGUAGE EQ</text>
    <text x="${x + w - 18}" y="${y + 22}" text-anchor="end" class="mod-meta">5-BAND MASTER</text>
    ${channels}
  </g>`;
}

function renderTransportStrip(stats, theme) {
  const x = 472;
  const y = 408;
  const w = 500;
  const h = 44;
  const cy = y + h / 2;

  return `
  <g aria-label="Transport and repository telemetry">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${theme.moduleBg}" stroke="${theme.moduleBorder}" stroke-width="1" />
    <!-- Minimalist hardware transport icons -->
    <g fill="${theme.textSecondary}">
      <rect x="${x + 18}" y="${cy - 4.5}" width="1.8" height="9" rx="0.8" />
      <polygon points="${x + 28},${cy - 4.5} ${x + 21},${cy} ${x + 28},${cy + 4.5}" />
      <polygon points="${x + 41},${cy - 5} ${x + 49},${cy} ${x + 41},${cy + 5}" fill="${theme.accent}" />
      <polygon points="${x + 61},${cy - 4.5} ${x + 68},${cy} ${x + 61},${cy + 4.5}" />
      <rect x="${x + 69.5}" y="${cy - 4.5}" width="1.8" height="9" rx="0.8" />
    </g>
    <line x1="${x + 86}" y1="${y + 12}" x2="${x + 86}" y2="${y + h - 12}" stroke="${theme.hairline}" stroke-width="1" />
    <text x="${x + 100}" y="${cy + 3.5}" class="transport-domain">m4sak1.me</text>

    <text x="${x + 276}" y="${cy + 3.5}" text-anchor="end" class="transport-key">REPOS</text>
    <text x="${x + 284}" y="${cy + 3.5}" class="transport-val">${formatNum(stats.totalRepos)}</text>

    <text x="${x + 372}" y="${cy + 3.5}" text-anchor="end" class="transport-key">STARS</text>
    <text x="${x + 380}" y="${cy + 3.5}" class="transport-val">${formatNum(stats.totalStars)}</text>

    <text x="${x + 452}" y="${cy + 3.5}" text-anchor="end" class="transport-key">STREAK</text>
    <text x="${x + 460}" y="${cy + 3.5}" class="transport-val">${stats.longestStreak}d</text>
  </g>`;
}

function generateSvg(stats, theme) {
  const polar = renderPolarDeck(stats, theme);
  const oled = renderOledOscilloscope(stats, theme);
  const mixer = renderMixerDeck(stats, theme);
  const transport = renderTransportStrip(stats, theme);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500" role="img" aria-label="m4sak1 M4-01 Audio-Optical GitHub Instrument">
  <defs>
    <linearGradient id="oled-fill-${theme.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${theme.waveGradTop}" stop-opacity="0.34" />
      <stop offset="100%" stop-color="${theme.waveGradBot}" stop-opacity="0.0" />
    </linearGradient>
    <style>
      .wordmark {
        font-family: 'Arial Black', 'Hiragino Kaku Gothic StdN', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 22px;
        font-weight: 900;
        letter-spacing: -0.03em;
        fill: ${theme.textPrimary};
      }
      .model-tag {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.14em;
        fill: ${theme.textPrimary};
      }
      .top-center {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.22em;
        fill: ${theme.textMuted};
      }
      .top-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        fill: ${theme.textSecondary};
      }
      .rec-text {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.14em;
        fill: ${theme.accent};
      }
      .mod-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.15em;
        fill: ${theme.textSecondary};
      }
      .mod-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.1em;
        fill: ${theme.textMuted};
      }
      .bezel-month {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8px;
        font-weight: 700;
        letter-spacing: 0.08em;
        fill: ${theme.textMuted};
      }
      .hub-kicker {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 7.5px;
        font-weight: 700;
        letter-spacing: 0.16em;
        fill: ${theme.textMuted};
      }
      .hub-num {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.03em;
        fill: ${theme.textPrimary};
      }
      .hub-sub {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 7.5px;
        font-weight: 700;
        letter-spacing: 0.09em;
        fill: ${theme.accent};
      }
      .oled-label {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.14em;
        fill: #d4d4df;
      }
      .oled-meta {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.1em;
        fill: #848496;
      }
      .oled-peak {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.08em;
        fill: ${theme.accentGlow};
      }
      .oled-foot {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 600;
        letter-spacing: 0.12em;
        fill: #5f5f70;
      }
      .fader-pct {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        fill: ${theme.textSecondary};
      }
      .fader-name {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Hiragino Sans', sans-serif;
        font-size: 10.5px;
        font-weight: 700;
        fill: ${theme.textPrimary};
      }
      .transport-domain {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        fill: ${theme.textPrimary};
      }
      .transport-key {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 700;
        letter-spacing: 0.1em;
        fill: ${theme.textMuted};
      }
      .transport-val {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 11.5px;
        font-weight: 800;
        fill: ${theme.textPrimary};
      }
      .serial {
        font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Consolas, monospace;
        font-size: 8.5px;
        font-weight: 600;
        letter-spacing: 0.16em;
        fill: ${theme.textMuted};
      }
      .led {
        animation: blink 2.2s ease-in-out infinite;
      }
      @keyframes blink {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.28; }
      }
      @media (prefers-reduced-motion: reduce) {
        .led { animation: none; }
      }
    </style>
  </defs>

  <!-- Machined Hardware Chassis -->
  <rect x="0.5" y="0.5" width="999" height="499" rx="24" fill="${theme.chassisBg}" stroke="${theme.chassisBorder}" stroke-width="1" />
  <rect x="4.5" y="4.5" width="991" height="491" rx="20" fill="none" stroke="${theme.chassisInnerBorder}" stroke-width="0.9" />

  <!-- Corner Precision Hardware Mounts -->
  <circle cx="16" cy="16" r="3" fill="${theme.screwFill}" stroke="${theme.screwStroke}" stroke-width="0.8" />
  <circle cx="984" cy="16" r="3" fill="${theme.screwFill}" stroke="${theme.screwStroke}" stroke-width="0.8" />
  <circle cx="16" cy="484" r="3" fill="${theme.screwFill}" stroke="${theme.screwStroke}" stroke-width="0.8" />
  <circle cx="984" cy="484" r="3" fill="${theme.screwFill}" stroke="${theme.screwStroke}" stroke-width="0.8" />

  <!-- Top Bezel Bar -->
  <rect x="28" y="25" width="52" height="20" rx="5" fill="${theme.badgeBg}" stroke="${theme.badgeBorder}" stroke-width="1" />
  <text x="54" y="38.5" text-anchor="middle" class="model-tag">M4-01</text>
  <text x="92" y="42" class="wordmark">m4sak1</text>

  <text x="500" y="39" text-anchor="middle" class="top-center">CODE / PHOTO / SOUND</text>

  <circle cx="776" cy="35" r="3.4" fill="${theme.accent}" class="led" />
  <text x="786" y="38.5" class="rec-text">REC</text>
  <text x="972" y="38.5" text-anchor="end" class="top-meta">${escapeXml(stats.dateWindow)}</text>
  <line x1="28" y1="60" x2="972" y2="60" stroke="${theme.hairline}" stroke-width="1" />

  <!-- Left Module: 365-Day Optical / Vinyl Radial Spectrogram -->
  ${polar}

  <!-- Right Module A: Recessed OLED Cadence Oscilloscope -->
  ${oled}

  <!-- Right Module B: 5-Band Studio Language EQ Mixer -->
  ${mixer}

  <!-- Right Module C: Transport & Telemetry Strip -->
  ${transport}

  <!-- Bottom Chassis Serial Engraving -->
  <text x="32" y="479" class="serial">SN // M4SAK1-DECK-2026</text>
  <text x="968" y="479" text-anchor="end" class="serial">AUDIO-OPTICAL CONTRIBUTION DECK · DAILY SYNC</text>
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
