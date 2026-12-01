import sharp from "sharp";
import { writeFile } from "node:fs/promises";

// 브랜드 마크(TeddiMark, src/components/TeddiMark.tsx)와 같은 모양의 테니스공에
// 귀여운 눈/미소를 더한 마스코트를 짙은 그린 배경 위에 그린 뒤, 홈 화면/파비콘용
// 여러 크기로 래스터화한다. 배경을 불투명하게 채우는 이유는 mascotSvg() 안 주석 참고.
//
// 아이콘에는 글자를 넣지 않는다 — 서비스명이 한글("테디베어")로 바뀌었는데, 이
// 스크립트는 웹폰트 의존을 피하려고 시스템 기본 sans-serif(Arial 등)로 그리므로
// 한글이 두부(□□□)로 깨진다. 작은 크기에서는 어차피 글자가 안 읽히기도 해서
// 마스코트만 남긴다.
const PRIMARY = "#2fbf71";
const DARK = "#1f3b30";
// 앱 배경색(globals.css의 --background)이자 manifest.json의 background_color와
// 같은 값. 아이콘 배경을 이 색으로 채워야 PWA 스플래시에서 아이콘이 배경과
// 한 몸으로 이어진다(아래 bg 주석 참고).
const BACKGROUND = "#f5fbf7";

// 100x100 디자인 그리드에서 좌표를 잡고, 실제 출력은 원하는 픽셀 크기로 벡터
// 그대로 래스터화한다(비율 계산 실수를 줄이기 위해 그리드를 고정).
function mascotSvg({ size }) {
  const ballCenter = { x: 50, y: 50 };
  // 마스커블 아이콘 안전 영역(가운데 80%) 안에 들어오도록 공 지름을 76%로 잡는다 —
  // 안드로이드가 아이콘을 원/둥근네모로 잘라도 공이 잘리지 않는다.
  const ballRadius = 38;
  // 배경은 "투명"도 "짙은 그린"도 아닌 앱 배경색으로 채운다.
  // - 투명하게 두면 iOS/Android가 홈 화면 아이콘의 빈 곳을 흰색으로 채워버려
  //   ("흰 테두리") 브랜드와 무관한 흰 사각형이 생긴다.
  // - 짙은 그린으로 채우면 PWA 스플래시(배경 = manifest의 background_color
  //   #f5fbf7)에서 아이콘만 짙은 사각형으로 떠 경계가 보인다.
  // 앱 배경색과 같은 값으로 꽉 채우면 두 문제가 동시에 사라진다.
  const bg = `<rect x="0" y="0" width="100" height="100" fill="${BACKGROUND}" />`;
  // 원본 마크(TeddiMark)는 64x64 그리드에서 반지름 30짜리 원으로 그려져 있다 —
  // 그 비율을 유지한 채 원하는 반지름에 맞춰 통째로 확대/이동한다.
  const scale = ballRadius / 30;
  const tx = ballCenter.x - 32 * scale;
  const ty = ballCenter.y - 32 * scale;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    ${bg}
    <g transform="translate(${tx} ${ty}) scale(${scale})">
      <circle cx="32" cy="32" r="30" fill="${PRIMARY}" />
      <path
        d="M4 21c14 9 42 9 56 0M4 43c14-9 42-9 56 0"
        fill="none"
        stroke="#ffffff"
        stroke-width="3.5"
        stroke-linecap="round"
      />
      <ellipse cx="20" cy="19" rx="7" ry="4.2" fill="#ffffff" opacity="0.35" transform="rotate(-25 20 19)" />
      <circle cx="23" cy="30" r="2.6" fill="${DARK}" />
      <circle cx="41" cy="30" r="2.6" fill="${DARK}" />
      <path d="M24 38q8 7 16 0" fill="none" stroke="${DARK}" stroke-width="2.6" stroke-linecap="round" />
    </g>

  </svg>`;
}

async function renderPng(svg, outPath) {
  await sharp(Buffer.from(svg)).png().toFile(outPath);
  console.log("wrote", outPath);
}

// 최신 브라우저는 .ico 안에 PNG를 그대로 담는 방식(PNG-in-ICO)을 지원한다 —
// 별도의 BMP 변환 라이브러리 없이도 표준을 만족하는 favicon.ico를 만들 수 있다.
async function buildIco(pngBuffers, outPath) {
  const count = pngBuffers.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  const chunks = [header];
  for (let i = 0; i < count; i++) {
    const { size, buf } = pngBuffers[i];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buf.length, 8); // image data size
    entry.writeUInt32LE(offset, 12); // offset
    header.set(entry, 6 + i * 16);
    chunks.push(buf);
    offset += buf.length;
  }
  await writeFile(outPath, Buffer.concat(chunks));
  console.log("wrote", outPath);
}

// 1) Next.js 파일 컨벤션 아이콘 — src/app/icon.png, src/app/apple-icon.png
//    (별도 코드 없이 Next가 자동으로 <link rel="icon"/apple-touch-icon">을 만들어준다)
await renderPng(mascotSvg({ size: 512 }), "src/app/icon.png");
await renderPng(mascotSvg({ size: 180 }), "src/app/apple-icon.png");

// 2) public/apple-touch-icon.png — Safari가 <link> 태그 없이도 사이트 루트에서
//    직접 찾는 관례 경로라 별도로 하나 더 둔다(내용은 apple-icon.png와 동일).
await renderPng(mascotSvg({ size: 180 }), "public/apple-touch-icon.png");

// 3) 안드로이드 홈 화면(manifest.json)용 아이콘 — 같은 디자인으로 재생성.
await renderPng(mascotSvg({ size: 192 }), "public/brand/teddi-icon-192.png");
await renderPng(mascotSvg({ size: 512 }), "public/brand/teddi-icon-512.png");
await renderPng(mascotSvg({ size: 460 }), "public/brand/teddi-logo.png");

// 4) favicon.ico — 16/32/48px는 텍스트가 읽히지 않으므로 마스코트만 담는다.
const icoSizes = [16, 32, 48];
const icoBuffers = await Promise.all(
  icoSizes.map(async (size) => ({
    size,
    buf: await sharp(Buffer.from(mascotSvg({ size }))).png().toBuffer(),
  }))
);
await buildIco(icoBuffers, "src/app/favicon.ico");

console.log("brand icons regenerated");
