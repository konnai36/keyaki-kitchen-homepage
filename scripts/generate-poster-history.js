const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const sourceCsv = "/srv/dev-disk-by-uuid-4ab24df5-6b22-423b-8f1d-dfb70ed9b32c/531_地域食堂/歴代ポスター/list.csv";
const posterDir = path.join(root, "html/assets/poster_original");
const thumbDir = path.join(posterDir, "thumbs");
const outJson = path.join(root, "html/data/poster-history.json");
const publicOutJson = path.join(root, "html/data/history.json");

const parseCsv = (input) => {
  const rows = [];
  let field = "";
  let row = [];
  let quoted = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];

    if (char === '"' && quoted && next === '"') {
      field += '"';
      i += 1;
      continue;
    }

    if (char === '"') {
      quoted = !quoted;
      continue;
    }

    if (char === "," && !quoted) {
      row.push(field);
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      row.push(field);
      if (row.some((value) => value !== "")) {
        rows.push(row);
      }
      row = [];
      field = "";
      continue;
    }

    field += char;
  }

  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows;
};

const toNumber = (value) => {
  if (value === undefined || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const normalizeRow = (row) => ({
  year: toNumber(row[0]),
  round: row[1],
  date: row[2],
  day: row[3],
  poster: row[10],
  title: row[11] || "",
});

const posterNumber = (poster) => {
  const match = String(poster || "").match(/^(\d+)\.png$/);
  return match ? Number(match[1]) : null;
};

async function main() {
  fs.mkdirSync(thumbDir, { recursive: true });

  const csv = fs.readFileSync(sourceCsv, "utf8").replace(/^\uFEFF/, "");
  const rows = parseCsv(csv).slice(1).map((row) => {
    const item = normalizeRow(row);
    item.posterNumber = posterNumber(item.poster);
    return item;
  });
  const existing = rows.filter((item) => item.posterNumber !== null && fs.existsSync(path.join(posterDir, item.poster)));
  const latestNumber = Math.max(...existing.map((item) => item.posterNumber));
  const past = existing.filter((item) => item.posterNumber < latestNumber);
  const current = existing.find((item) => item.posterNumber === latestNumber);
  const plans = rows
    .filter((item) => item.date && item.round && item.posterNumber !== null && item.posterNumber > latestNumber)
    .slice(0, 12);

  for (const item of existing) {
    const source = path.join(posterDir, item.poster);
    const baseName = String(item.posterNumber).padStart(3, "0");
    const thumbName = `kitchen_archive_${baseName}_thumb.jpg`;
    const fullName = `kitchen_archive_${baseName}_full.jpg`;
    const thumb = path.join(root, "html/assets", thumbName);
    const full = path.join(root, "html/assets", fullName);
    await sharp(source)
      .resize({ width: 360 })
      .jpeg({ quality: 78, mozjpeg: true })
      .toFile(thumb);
    await sharp(source)
      .resize({ width: 1440, withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(full);
    item.thumb = `assets/${thumbName}`;
    item.image = `assets/${fullName}`;
  }

  if (current) {
    const currentSource = path.join(posterDir, current.poster);
    const displayThumbName = `kitchen_archive_${String(current.posterNumber).padStart(3, "0")}_display.jpg`;
    const displayThumb = path.join(root, "html/assets", displayThumbName);
    await sharp(currentSource)
      .resize({ width: 720 })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(displayThumb);
    current.displayThumb = `assets/${displayThumbName}`;
  }

  const payload = {
    summary: {
      latestPosterNumber: latestNumber,
      pastCount: past.length,
    },
    current,
    pastPosters: past,
    posters: existing,
    plans,
  };

  fs.writeFileSync(outJson, `${JSON.stringify(payload, null, 2)}\n`);
  fs.writeFileSync(publicOutJson, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`wrote ${outJson}`);
  console.log(`wrote ${publicOutJson}`);
  console.log(`latest poster: ${String(latestNumber).padStart(3, "0")}.png`);
  console.log(`generated ${existing.length} thumbnails`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
