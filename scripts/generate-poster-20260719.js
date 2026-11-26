const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const oldPoster = path.join(root, "html/assets/poster-20260419.png");
const qrOut = path.join(root, "html/assets/qr-instagram-line.png");
const qrInstagramOut = path.join(root, "html/assets/qr-instagram.png");
const qrLineOut = path.join(root, "html/assets/qr-line.png");
const posterOut = path.join(root, "html/assets/20260719_12.png");

const W = 2480;
const H = 3508;

const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const text = (content, x, y, size, options = {}) => {
  const {
    weight = 700,
    fill = "#231f18",
    anchor = "start",
    family = "Noto Sans CJK JP, Noto Sans JP, sans-serif",
    letter = 0,
  } = options;
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${family}" font-weight="${weight}" font-size="${size}" letter-spacing="${letter}" fill="${fill}">${esc(content)}</text>`;
};

const multiline = (lines, x, y, size, lineHeight, options = {}) =>
  lines.map((line, index) => text(line, x, y + index * lineHeight, size, options)).join("\n");

const pill = (x, y, w, h, fill, stroke = "none") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;

const infoRow = (label, value, x, y, w) => `
  <g>
    <rect x="${x}" y="${y}" width="${w}" height="168" rx="30" fill="#fffdf8" stroke="#ded4c0" stroke-width="5"/>
    ${pill(x + 38, y + 45, 190, 78, "#516b45")}
    ${text(label, x + 133, y + 98, 38, { anchor: "middle", fill: "#fffdf8", weight: 800 })}
    ${text(value, x + 268, y + 104, 58, { weight: 800, fill: "#231f18" })}
  </g>`;

async function main() {
  await sharp(oldPoster)
    .extract({ left: 4300, top: 7050, width: 1800, height: 1020 })
    .resize({ width: 760 })
    .png()
    .toFile(qrOut);

  await sharp(oldPoster)
    .extract({ left: 4360, top: 7310, width: 650, height: 650 })
    .resize({ width: 540 })
    .png()
    .toFile(qrInstagramOut);

  await sharp(oldPoster)
    .extract({ left: 5160, top: 7300, width: 650, height: 650 })
    .resize({ width: 540 })
    .png()
    .toFile(qrLineOut);

  const instagramBase64 = fs.readFileSync(qrInstagramOut).toString("base64");
  const lineBase64 = fs.readFileSync(qrLineOut).toString("base64");

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#ffffff"/>
  <rect x="96" y="92" width="2288" height="3324" rx="0" fill="#ffffff" stroke="#d8ccb6" stroke-width="8"/>
  <rect x="96" y="92" width="2288" height="360" fill="#b54835"/>
  <rect x="96" y="452" width="2288" height="18" fill="#516b45"/>

  <g opacity="0.12">
    <circle cx="2050" cy="210" r="210" fill="#ffffff"/>
    <circle cx="2180" cy="320" r="130" fill="#ffffff"/>
    <circle cx="205" cy="3180" r="180" fill="#516b45"/>
    <circle cx="2240" cy="3150" r="150" fill="#b54835"/>
  </g>

  ${text("毎月第3日曜日に開催", 205, 207, 58, { fill: "#fff7e8", weight: 800 })}
  ${text("第12回", 205, 335, 118, { fill: "#fffdf8", weight: 900 })}
  ${text("けやきが丘地域食堂", 620, 335, 128, { fill: "#fffdf8", weight: 900 })}

  <g transform="translate(205 560)">
    ${pill(0, 0, 740, 118, "#516b45")}
    ${text("夏野菜たっぷり", 370, 78, 56, { anchor: "middle", fill: "#fffdf8", weight: 900 })}
    ${text("豚カレー", 0, 318, 218, { fill: "#2a231d", weight: 900 })}
    ${text("地域のみんなで、あたたかいごはんを囲む日。", 12, 418, 54, { fill: "#5b5246", weight: 700 })}
  </g>

  <g transform="translate(1480 585)">
    <ellipse cx="380" cy="390" rx="430" ry="245" fill="#efe2c9"/>
    <ellipse cx="380" cy="345" rx="388" ry="205" fill="#fffaf0" stroke="#d3c2a2" stroke-width="10"/>
    <path d="M95 356 C170 218, 590 204, 676 350 C598 492, 178 505, 95 356Z" fill="#a84b2c"/>
    <path d="M138 344 C222 250, 510 236, 625 338 C530 438, 250 460, 138 344Z" fill="#c16633"/>
    <ellipse cx="260" cy="340" rx="78" ry="42" fill="#f2a331" transform="rotate(-18 260 340)"/>
    <ellipse cx="430" cy="312" rx="72" ry="38" fill="#f0d76a" transform="rotate(16 430 312)"/>
    <ellipse cx="520" cy="382" rx="70" ry="38" fill="#6c8c3f" transform="rotate(-12 520 382)"/>
    <ellipse cx="342" cy="414" rx="68" ry="36" fill="#8db24a" transform="rotate(20 342 414)"/>
    <circle cx="580" cy="288" r="34" fill="#d14835"/>
    <circle cx="194" cy="398" r="31" fill="#d14835"/>
    <rect x="140" y="160" width="180" height="84" rx="38" fill="#f4e6c4" transform="rotate(-18 230 202)"/>
    <rect x="490" y="152" width="210" height="88" rx="40" fill="#e7d294" transform="rotate(16 595 196)"/>
  </g>

  <g transform="translate(205 1245)">
    <rect x="0" y="0" width="2070" height="560" rx="46" fill="#f0eadc" stroke="#d8ccb6" stroke-width="5"/>
    ${text("7月19日（日）", 92, 188, 126, { weight: 900, fill: "#b54835" })}
    ${text("17:00〜20:00", 96, 346, 122, { weight: 900, fill: "#231f18" })}
    ${text("けやきが丘集会所 2階", 100, 476, 78, { weight: 800, fill: "#31442c" })}
    <line x1="1270" y1="88" x2="1270" y2="472" stroke="#d8ccb6" stroke-width="6"/>
    ${text("参加費", 1390, 172, 58, { weight: 900, fill: "#516b45" })}
    ${text("こども：100円", 1390, 292, 82, { weight: 900, fill: "#231f18" })}
    ${text("大人：400円", 1390, 414, 82, { weight: 900, fill: "#231f18" })}
  </g>

  <g transform="translate(205 1905)">
    ${infoRow("参加", "地域の人誰でも参加可能", 0, 0, 990)}
    ${infoRow("歓迎", "初めての方も大歓迎！", 1080, 0, 990)}
    ${infoRow("歓迎", "お一人様も大歓迎！", 0, 210, 990)}
    ${infoRow("開催", "毎月第3日曜日に開催", 1080, 210, 990)}
  </g>

  <g transform="translate(205 2505)">
    <rect x="0" y="0" width="2070" height="525" rx="44" fill="#fffdf8" stroke="#d8ccb6" stroke-width="5"/>
    ${text("Instagram / LINE　QRコード", 78, 116, 66, { weight: 900, fill: "#516b45" })}
    ${multiline(["最新のお知らせ、開催案内、", "メニューの更新はこちらから。"], 80, 212, 42, 66, { weight: 700, fill: "#3d382f" })}
    <g transform="translate(1040 54)">
      <rect x="0" y="0" width="420" height="420" rx="34" fill="#ffffff" stroke="#e4d8c4" stroke-width="12"/>
      <image x="42" y="42" width="336" height="336" href="data:image/png;base64,${instagramBase64}"/>
      ${text("Instagram", 210, 394, 36, { anchor: "middle", weight: 900, fill: "#3457d5" })}
    </g>
    <g transform="translate(1536 54)">
      <rect x="0" y="0" width="420" height="420" rx="34" fill="#ffffff" stroke="#e4d8c4" stroke-width="12"/>
      <image x="42" y="42" width="336" height="336" href="data:image/png;base64,${lineBase64}"/>
      ${text("LINE", 210, 394, 36, { anchor: "middle", weight: 900, fill: "#08b84f" })}
    </g>
  </g>

  <g transform="translate(205 3155)">
    <line x1="0" y1="0" x2="2070" y2="0" stroke="#d8ccb6" stroke-width="6" stroke-dasharray="18 18"/>
    ${text("けやきが丘地域食堂実行チーム", 1035, 128, 62, { anchor: "middle", weight: 900, fill: "#231f18" })}
  </g>
</svg>`;

  await sharp(Buffer.from(svg)).png().toFile(posterOut);
  console.log(posterOut);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
