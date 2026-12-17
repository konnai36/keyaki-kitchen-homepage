const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const port = Number(process.env.PORT || 80);
const publicDir = path.join(__dirname, "html");
const dataDir = process.env.ANALYTICS_DATA_DIR || path.join(__dirname, "data");
const dataFile = path.join(dataDir, "analytics.json");
const visitorCookie = "kk_visitor_id";
const timezone = "Asia/Tokyo";
const staffPassword = process.env.STAFF_PASSWORD || "";
const previewMode = process.env.PREVIEW_MODE === "1";


const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const emptyStore = () => ({
  startedAt: new Date().toISOString(),
  events: [],
});

const ensureDataFile = () => {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(emptyStore(), null, 2));
  }
};

const readStore = () => {
  ensureDataFile();
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    return {
      startedAt: parsed.startedAt || new Date().toISOString(),
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return emptyStore();
  }
};

const writeStore = (store) => {
  const tmpFile = `${dataFile}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2));
  fs.renameSync(tmpFile, dataFile);
};

const getTokyoParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const day = `${byType.year}-${byType.month}-${byType.day}`;
  return {
    day,
    month: day.slice(0, 7),
  };
};

const parseCookies = (header = "") =>
  Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf("=");
        if (index === -1) {
          return [part, ""];
        }
        return [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
      }),
  );

const getVisitorId = (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[visitorCookie] && /^[a-f0-9-]{32,36}$/i.test(cookies[visitorCookie])) {
    return cookies[visitorCookie];
  }

  const id = crypto.randomUUID();
  res.setHeader(
    "Set-Cookie",
    `${visitorCookie}=${encodeURIComponent(id)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`,
  );
  return id;
};

const classifyDevice = (ua = "") => {
  const value = ua.toLowerCase();
  if (/tablet|ipad/.test(value)) {
    return "tablet";
  }
  if (/mobile|iphone|android/.test(value)) {
    return "mobile";
  }
  return "desktop";
};

const normalizePath = (value) => {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return "/";
  }
  try {
    const parsed = new URL(value, "http://local.example");
    return parsed.pathname === "" ? "/" : parsed.pathname;
  } catch {
    return "/";
  }
};

const normalizeReferrer = (value) => {
  if (!value) {
    return "直接訪問";
  }
  try {
    const parsed = new URL(value);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "その他";
  }
};

const sortEntries = (map, limit = 10) =>
  Object.entries(map)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ja"))
    .slice(0, limit);

const summarize = (store) => {
  const now = getTokyoParts();
  const visitorsAll = new Set();
  const visitorsMonth = new Set();
  const visitorsToday = new Set();
  const daily = {};
  const pages = {};
  const referrers = {};
  const devices = {};

  for (const event of store.events) {
    if (!event || !event.visitorId || !event.day) {
      continue;
    }
    visitorsAll.add(event.visitorId);
    daily[event.day] = daily[event.day] || { date: event.day, pageViews: 0, visitors: new Set() };
    daily[event.day].pageViews += 1;
    daily[event.day].visitors.add(event.visitorId);
    pages[event.path] = (pages[event.path] || 0) + 1;
    referrers[event.referrer] = (referrers[event.referrer] || 0) + 1;
    devices[event.device] = (devices[event.device] || 0) + 1;

    if (event.month === now.month) {
      visitorsMonth.add(event.visitorId);
    }
    if (event.day === now.day) {
      visitorsToday.add(event.visitorId);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    timezone,
    totals: {
      pageViews: store.events.length,
      visitorsAll: visitorsAll.size,
      visitorsMonth: visitorsMonth.size,
      visitorsToday: visitorsToday.size,
    },
    daily: Object.values(daily)
      .map((item) => ({
        date: item.date,
        pageViews: item.pageViews,
        visitors: item.visitors.size,
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-31),
    pages: sortEntries(pages),
    referrers: sortEntries(referrers),
    devices: sortEntries(devices),
  };
};

const sendJson = (res, status, payload) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
};

const unauthorized = (res) => {
  res.writeHead(401, {
    "Content-Type": "text/plain; charset=utf-8",
    "WWW-Authenticate": 'Basic realm="Keyaki Staff"',
    "Cache-Control": "no-store",
  });
  res.end("Authentication required");
};

const isStaffAuthorized = (req) => {
  const header = req.headers.authorization || "";
  const match = header.match(/^Basic\s+(.+)$/i);
  if (!match) {
    return false;
  }

  try {
    const decoded = Buffer.from(match[1], "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    const password = separator === -1 ? "" : decoded.slice(separator + 1);
    return Boolean(staffPassword) && password === staffPassword;
  } catch {
    return false;
  }
};

const readBody = (req) =>
  new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 8192) {
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
  });

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatEventDate = (isoDate) => {
  const match = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return { month: "--", day: "--", weekday: "" };
  const date = new Date(`${isoDate}T00:00:00+09:00`);
  if (Number.isNaN(date.getTime())) return { month: "--", day: "--", weekday: "" };
  return {
    month: `${Number(match[2])}月`,
    day: String(Number(match[3])),
    weekday: new Intl.DateTimeFormat("ja-JP", { timeZone: timezone, weekday: "long" }).format(date),
  };
};

const eventCountdown = (isoDate) => {
  const eventDate = new Date(`${isoDate}T00:00:00+09:00`);
  const todayParts = getTokyoParts();
  const today = new Date(`${todayParts.day}T00:00:00+09:00`);
  const days = Math.round((eventDate - today) / 86400000);
  if (!Number.isFinite(days) || days < 0) return "次回開催は準備中です";
  if (days === 0) return "本日開催です";
  return `開催まであと${days}日`;
};

const renderEvent = (event, mapUrl) => {
  if (!event || event.status !== "scheduled") {
    return '<div class="event-pending"><h3>次回開催は準備中です</h3><p>決まり次第、こちらとSNSでお知らせします。</p></div>';
  }
  const date = new Date(`${event.date}T00:00:00+09:00`);
  const today = new Date(`${getTokyoParts().day}T00:00:00+09:00`);
  if (Number.isNaN(date.getTime()) || date < today) {
    return '<div class="event-pending"><h3>次回開催は準備中です</h3><p>新しい日程が決まり次第、こちらとSNSでお知らせします。</p></div>';
  }
  const parts = formatEventDate(event.date);
  const kind = event.type === "breakfast" ? "breakfast" : "dinner";
  const reservationLabels = { required: "要予約", recommended: "予約推奨", none: "予約不要" };
  const title = event.title;
  const menu = event.menu === title ? "" : event.menu;
  const accepting = event.reservationOpen === true;
  const reservation = event.reservationStatus === "none" ? "予約不要" : accepting ? (reservationLabels[event.reservationStatus] || "") : "予約受付前";
  const reservationButton = accepting && event.reservationStatus !== "none" && event.reservationUrl
    ? `<a class="button event-reserve" href="${escapeHtml(event.reservationUrl)}">予約</a>` : "";
  return `<article class="event-card event-${kind}" data-event-type="${kind}" data-reservation-open="${accepting ? "true" : "false"}" data-event-date="${escapeHtml(event.date)}">
    <div class="event-date"><span class="month">${escapeHtml(parts.month)}</span><span class="day">${escapeHtml(parts.day)}</span><span class="weekday">${escapeHtml(parts.weekday)}</span></div>
    <div class="event-body">
      <h3 class="event-title"><img src="/assets/lucide/${kind === "breakfast" ? "sun" : "moon"}.svg" alt="" width="17" height="17"><span>${escapeHtml(title)}</span></h3>
      <p class="event-time">${escapeHtml(event.time)}<span class="event-price">大人${escapeHtml(event.adultPrice)}</span></p>
      ${menu ? `<p class="event-menu">${escapeHtml(menu)}</p>` : ""}
      ${event.capacity ? `<p class="event-note">定員：${escapeHtml(event.capacity)}</p>` : ""}
      <div class="event-actions">${reservation ? `<span class="event-policy">${escapeHtml(reservation)}</span>` : ""}${reservationButton}</div>
    </div>
  </article>`;
};

const renderUpcomingEvents = (data, eventTypes) => {
  const today = getTokyoParts().day;
  const events = [data.nextEvent, ...(data.upcomingEvents || [])]
    .filter(event => event?.status === "scheduled" && event.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  return events.length
    ? events.map(event => renderEvent({ ...(eventTypes[event.type] || {}), ...event }, data.organization?.mapUrl || "#")).join("")
    : renderEvent(null, data.organization?.mapUrl || "#");
};

const renderFaq = (items = []) => items.map((item) =>
  `<details><summary>${escapeHtml(item.question)}</summary><p>${escapeHtml(item.answer)}</p></details>`,
).join("");

const renderNews = (items = []) => {
  if (!items.length) return "";
  const cards = items.map((item, index) => `<article class="news-card${index === 0 ? " is-latest" : ""}${item.important ? " is-important" : ""}"><div class="news-card-head">${index === 0 ? `<span class="news-latest">最新</span>` : ""}${item.category ? `<span class="news-category">${escapeHtml(item.category)}</span>` : ""}<p class="news-meta">${escapeHtml(item.date)}</p></div><h3>${escapeHtml(item.title)}</h3><p class="news-body">${escapeHtml(item.body)}</p>${item.linkUrl && item.linkLabel ? `<p class="news-action"><a class="button" href="${escapeHtml(item.linkUrl)}">${escapeHtml(item.linkLabel)}</a></p>` : ""}</article>`);
  const split = cards.slice(0,1).join("") + (cards.length > 1 ? `<details class="news-older"><summary>過去のお知らせ（${cards.length-1}件）</summary><div class="news-list">${cards.slice(1).join("")}</div></details>` : ""); 
  return `<section class="news-section" aria-labelledby="news-title"><div class="shell"><div class="section-head"><h2 id="news-title">お知らせ</h2></div><div class="news-list">${split}</div></div></section>`;
};

const renderProgram = (item, index) => {
  const isPending = item.status === "paused" || item.status === "planning";
  const className = `program-card ${item.name === "朝ごはん" ? "event-breakfast" : "event-dinner"}${isPending ? " is-paused" : ""}`;
  if (isPending) {
    return `<article class="${className}"><span class="tag">${escapeHtml(item.name)}</span><h3>${escapeHtml(item.currentNotice || "今月はお休みです")}</h3><p>${escapeHtml(item.note)}</p></article>`;
  }
  return `<article class="${className}">${item.currentNotice ? `<p class="program-notice"><strong>${escapeHtml(item.currentNotice)}</strong></p>` : ""}<span class="tag">${escapeHtml(item.name)}</span><h3>${escapeHtml(item.schedule)}</h3><p class="price">大人 ${escapeHtml(item.adultPrice)} ／ 子ども（${escapeHtml(item.childAge)}）${escapeHtml(item.childPrice)}</p><p><strong>${escapeHtml(item.reservationStatus === "required" ? "予約必須" : item.reservationStatus === "recommended" ? "予約推奨" : "予約不要")}</strong><br>${escapeHtml(item.reservationMessage)}</p><p>会場：${escapeHtml(item.venue)}</p><p>${escapeHtml(item.note)}</p>${item.reservationStatus !== "none" && item.reservationUrl ? `<a class="button secondary" href="${escapeHtml(item.reservationUrl)}">${escapeHtml(item.name)}を予約する</a>` : ""}</article>`;
};

const renderHome = ({strict = false} = {}) => {
  const template = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
  try {
    const data = JSON.parse(fs.readFileSync(path.join(publicDir, "data", "site.json"), "utf8"));
    const eventTypes = data.events || {};
    const programs = Object.values(eventTypes).map(renderProgram).join("");
    const stats = (data.stats || []).map((item) =>
      `<div class="stat"><strong>${escapeHtml(item.value)}</strong><span>${escapeHtml(item.label)}</span></div>`,
    ).join("");
    return template
      .replace(/<!-- NEWS_START -->[\s\S]*?<!-- NEWS_END -->/, `<!-- NEWS_START -->${renderNews(data.news)}<!-- NEWS_END -->`)
      .replace(/<!-- EVENT_START -->[\s\S]*?<!-- EVENT_END -->/, `<!-- EVENT_START -->${renderUpcomingEvents(data, eventTypes)}<!-- EVENT_END -->`)
      .replace(/<!-- PROGRAMS_START -->[\s\S]*?<!-- PROGRAMS_END -->/, `<!-- PROGRAMS_START -->${programs}<!-- PROGRAMS_END -->`)
      .replace(/<!-- PARTICIPANT_FAQ_START -->[\s\S]*?<!-- PARTICIPANT_FAQ_END -->/, `<!-- PARTICIPANT_FAQ_START -->${renderFaq(data.faq?.participants)}<!-- PARTICIPANT_FAQ_END -->`)
      .replace(/<!-- SUPPORT_FAQ_START -->[\s\S]*?<!-- SUPPORT_FAQ_END -->/, `<!-- SUPPORT_FAQ_START -->${renderFaq(data.faq?.support)}<!-- SUPPORT_FAQ_END -->`)
      .replace(/<!-- STATS_START -->[\s\S]*?<!-- STATS_END -->/, `<!-- STATS_START -->${stats}<!-- STATS_END -->`);
  } catch (error) {
    if (strict) throw error;
    console.error("site content could not be rendered", error);
    return template;
  }
};

const handleTrack = async (req, res) => {
  const visitorId = getVisitorId(req, res);
  const body = await readBody(req);
  let payload = {};
  try {
    payload = body ? JSON.parse(body) : {};
  } catch {
    payload = {};
  }

  const date = new Date();
  const parts = getTokyoParts(date);
  const store = readStore();
  store.events.push({
    at: date.toISOString(),
    day: parts.day,
    month: parts.month,
    visitorId,
    path: normalizePath(payload.path),
    referrer: normalizeReferrer(payload.referrer),
    device: classifyDevice(req.headers["user-agent"]),
  });
  writeStore(store);
  sendJson(res, 200, { ok: true });
};

const previewHome = (body) => {
  if (!previewMode) return body;
  return body
    .replace(/<script\b[^>]*src=["'][^"']*googletagmanager\.com[^"']*["'][^>]*>\s*<\/script>/gi, "")
    .replace(/<script>\s*window\.dataLayer[\s\S]*?<\/script>/gi, "")
    .replace(/<\/head>/i, '<meta name="robots" content="noindex,nofollow"><script>document.addEventListener("click",function(e){const a=e.target.closest("a[href]");if(!a)return;const u=new URL(a.href,location.href);if(u.origin!==location.origin||/^\\/reserve(?:\\/|$)/.test(u.pathname)){e.preventDefault();alert("プレビューでは外部リンク・予約操作は無効です。");}},true);</script></head>')
    .replace(/<body>/i, '<body><div role="status" style="background:#854d0e;color:#fff;text-align:center;padding:8px;font-weight:bold">プレビュー・確認用（未公開）／予約・外部リンクは無効です</div>');
};

const serveStatic = (req, res, url) => {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/staff" || pathname.startsWith("/staff/")) {
    pathname = pathname.replace(/^\/staff/, "/analytics") || "/analytics";
  }
  if (pathname.endsWith("/")) {
    pathname += "index.html";
  }

  if (pathname === "/index.html") {
    const body = previewHome(renderHome());
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    if (req.method === "HEAD") res.end();
    else res.end(body);
    return;
  }

  const requestedPath = path.normalize(path.join(publicDir, pathname));
  if (!requestedPath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(requestedPath, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const extension = path.extname(requestedPath).toLowerCase();
    const cacheControl = extension === ".json"
      ? "no-store"
      : extension === ".html"
        ? "no-cache"
        : "public, max-age=3600";
    res.writeHead(200, {
      "Content-Type": contentTypes[extension] || "application/octet-stream",
      "Cache-Control": cacheControl,
    });
    fs.createReadStream(requestedPath).pipe(res);
  });
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (previewMode) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Content-Security-Policy", "script-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-src 'none'; img-src 'self' data:; base-uri 'self'");
    if (/^\/reserve(?:\/|$)/.test(url.pathname)) {
      res.writeHead(403, {"Content-Type":"text/plain; charset=utf-8"});
      res.end("プレビューでは予約操作は無効です");
      return;
    }
  }

  if (req.method === "POST" && url.pathname === "/api/analytics/track") {
    await handleTrack(req, res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/analytics/summary") {
    if (!isStaffAuthorized(req)) {
      unauthorized(res);
      return;
    }
    sendJson(res, 200, summarize(readStore()));
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end("Method not allowed");
    return;
  }

  if (
    (url.pathname === "/staff" || url.pathname.startsWith("/staff/") ||
      url.pathname === "/analytics" || url.pathname.startsWith("/analytics/")) &&
    !isStaffAuthorized(req)
  ) {
    unauthorized(res);
    return;
  }

  serveStatic(req, res, url);
});

if (require.main === module) {
  server.listen(port, () => {
    ensureDataFile();
    console.log(`keyaki kitchen site listening on ${port}`);
  });
}

module.exports = { eventCountdown, renderEvent, renderHome };
