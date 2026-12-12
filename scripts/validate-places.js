// data/places.json 검사. 사용법: node scripts/validate-places.js [파일 경로]
// 실패하면 종료 코드 1로 끝나고, 어느 장소의 어떤 칸이 왜 문제인지 한 줄씩 보여 준다.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const file = path.resolve(process.argv[2] || path.join(root, "data", "places.json"));

// 아직 데이터에 없는 칸이라 "있으면 검사"로 둔다. 모든 장소에 꼭 있어야 하면 true로 바꾼다.
const REQUIRE_INDOOR = false;
const REQUIRE_IMAGE = false;
const DESC_MAX = 30;   // desc 최대 글자 수 (공백 포함)
const PLACEHOLDER = "images/placeholder.svg";
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

const errors = [];
const fail = function (place, i, msg) {
  errors.push("- " + (place && place.name ? place.name : "#" + (i + 1)) + " (places[" + i + "]): " + msg);
};

function isBlank(v) {
  return typeof v !== "string" || v.trim() === "";
}

async function imageOpens(src) {
  if (/^https?:\/\//i.test(src)) {
    try {
      const res = await fetch(src, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "weekend-places-check" } });
      if (!res.ok) return "주소가 열리지 않아요 (HTTP " + res.status + ")";
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      if (!type.startsWith("image/")) return "이미지가 아니에요 (content-type: " + (type || "없음") + ")";
      return null;
    } catch (e) {
      return "주소에 접속하지 못했어요 (" + e.message + ")";
    }
  }
  const local = path.resolve(root, src);
  if (!local.startsWith(root + path.sep)) return "저장소 밖의 경로예요";
  if (!IMAGE_EXT.test(src)) return "이미지 확장자가 아니에요";
  if (!fs.existsSync(local)) return "파일이 없어요";
  return null;
}

async function main() {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    console.error("데이터 파일을 읽지 못했어요: " + e.message);
    process.exit(1);
  }
  if (!Array.isArray(data.regions) || !Array.isArray(data.places)) {
    console.error("regions와 places가 배열이어야 해요.");
    process.exit(1);
  }
  const regionIds = new Set(data.regions.map(function (r) { return r.id; }));

  const imageJobs = [];
  data.places.forEach(function (p, i) {
    if (isBlank(p.region)) fail(p, i, "region이 비어 있어요");
    else if (!regionIds.has(p.region)) fail(p, i, 'region "' + p.region + '"이 regions에 없어요');
    if (isBlank(p.name)) fail(p, i, "name이 비어 있어요");
    if (isBlank(p.desc)) fail(p, i, "desc가 비어 있어요");
    else if (Array.from(p.desc.trim()).length > DESC_MAX) {
      fail(p, i, "desc가 " + DESC_MAX + "자를 넘어요 (" + Array.from(p.desc.trim()).length + "자): " + p.desc);
    }

    if (p.indoor === undefined) {
      if (REQUIRE_INDOOR) fail(p, i, "indoor가 없어요 (true 또는 false)");
    } else if (typeof p.indoor !== "boolean") {
      fail(p, i, "indoor는 true 또는 false여야 해요 (지금 값: " + JSON.stringify(p.indoor) + ")");
    }

    if (p.image === undefined) {
      if (REQUIRE_IMAGE) fail(p, i, "image가 없어요");
    } else if (isBlank(p.image)) {
      fail(p, i, "image가 비어 있어요");
    } else {
      imageJobs.push({ p: p, i: i });
    }
  });

  const results = await Promise.all(imageJobs.map(function (j) { return imageOpens(j.p.image); }));
  results.forEach(function (msg, k) {
    if (msg) fail(imageJobs[k].p, imageJobs[k].i, "image " + msg + ": " + imageJobs[k].p.image + "  → 열리는 그림으로 바꾸거나 " + PLACEHOLDER + " 로 임시 대체하세요");
  });

  if (errors.length) {
    console.error("데이터 검사 실패 (" + errors.length + "건)\n" + errors.join("\n"));
    process.exit(1);
  }
  console.log("데이터 검사 통과: 장소 " + data.places.length + "곳, 이미지 " + imageJobs.length + "개 확인");
}

main();
