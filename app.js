(function () {
  var regionsEl = document.getElementById("regions");
  var cardsEl = document.getElementById("cards");
  var statusEl = document.getElementById("status");
  var mapEl = document.getElementById("map");

  var data = { regions: [], places: [] };
  var selected = null;       // 선택한 지역 id
  var active = null;         // 강조 중인 장소
  var map = null;
  var markerLayer = null;
  var markers = new Map();   // 장소 -> 지도 핀
  var cards = new Map();     // 장소 -> 카드 요소

  /* ---------- 오늘 날짜와 다가오는 쉬는 날 ---------- */
  // 직접 관리하는 목록이다. 지난 날은 건너뛰고, 목록이 끝나면 D-day 줄을 숨긴다.
  var HOLIDAYS = [
    { name: "크리스마스", date: "2026-12-25" },
    { name: "신정", date: "2027-01-01" },
    { name: "설날", date: "2027-02-06" },
    { name: "삼일절", date: "2027-03-01" },
    { name: "어린이날", date: "2027-05-05" }
  ];

  function dayOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function renderToday() {
    var now = dayOnly(new Date());
    var todayEl = document.getElementById("today");
    var countEl = document.getElementById("countdown");
    todayEl.textContent = "오늘 " + now.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });

    var next = null;
    for (var i = 0; i < HOLIDAYS.length; i++) {
      var p = HOLIDAYS[i].date.split("-");
      var when = new Date(+p[0], +p[1] - 1, +p[2]);
      if (when >= now) { next = { name: HOLIDAYS[i].name, when: when }; break; }
    }
    if (!next) { countEl.hidden = true; return; }

    var diff = Math.round((next.when - now) / 86400000);
    var dateText = next.when.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" });
    countEl.textContent = "";
    var badge = document.createElement("span");
    badge.className = "dday";
    badge.textContent = diff === 0 ? "D-DAY" : "D-" + diff;
    countEl.appendChild(badge);
    countEl.appendChild(document.createTextNode(
      diff === 0 ? " 오늘은 " + next.name + "! 어디로 갈까요?" : " " + next.name + "까지 (" + dateText + ")"
    ));
    countEl.hidden = false;
  }

  function setStatus(text, isEmpty) {
    statusEl.textContent = text;
    statusEl.className = isEmpty ? "status empty" : "status";
  }

  function placesOf(regionId) {
    return data.places.filter(function (p) { return p.region === regionId; });
  }

  /* ---------- 지도 ---------- */
  function initMap() {
    if (typeof L === "undefined") {
      var msg = document.createElement("div");
      msg.className = "map-fail";
      msg.textContent = "지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요. (카드는 그대로 볼 수 있어요)";
      mapEl.appendChild(msg);
      return;
    }
    map = L.map(mapEl).setView([36.3, 127.8], 7);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    markerLayer = L.layerGroup().addTo(map);
  }

  function popupFor(place) {
    var box = document.createElement("div");
    var title = document.createElement("div");
    title.className = "popup-title";
    title.textContent = place.name;
    var kind = document.createElement("div");
    kind.className = "popup-kind";
    kind.textContent = place.kind;
    var desc = document.createElement("div");
    desc.textContent = place.desc;
    box.appendChild(title);
    box.appendChild(kind);
    box.appendChild(desc);
    return box;
  }

  function pinEl(marker) {
    var el = marker.getElement();
    return el ? el.firstChild : null;
  }

  // numbered=true: 카드 번호와 같은 번호 핀, false: 전체 보기용 작은 점
  function drawMarkers(list, numbered) {
    markers.clear();
    if (!map) return;
    markerLayer.clearLayers();
    list.forEach(function (place, i) {
      var html = numbered ? '<span class="pin">' + (i + 1) + "</span>" : '<span class="pin dot"></span>';
      var size = numbered ? 28 : 14;
      var marker = L.marker([place.lat, place.lng], {
        title: place.name,
        icon: L.divIcon({ className: "pin-wrap", html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
      });
      marker.bindPopup(popupFor(place), { offset: [0, -size / 2] });
      marker.on("click", function () { onMarkerClick(place); });
      marker.addTo(markerLayer);
      markers.set(place, marker);
    });
  }

  function fitTo(list, region) {
    if (!map) return;
    if (list.length === 0) {
      map.setView(region.center, region.zoom);
    } else if (list.length === 1) {
      map.setView([list[0].lat, list[0].lng], 14);
    } else {
      map.fitBounds(L.latLngBounds(list.map(function (p) { return [p.lat, p.lng]; })), {
        padding: [40, 40],
        maxZoom: 14
      });
    }
  }

  /* ---------- 강조(카드 ↔ 핀) ---------- */
  function setActive(place, opts) {
    opts = opts || {};
    if (active) {
      var oldCard = cards.get(active);
      if (oldCard) oldCard.classList.remove("active");
      var oldMarker = markers.get(active);
      if (oldMarker && pinEl(oldMarker)) pinEl(oldMarker).classList.remove("active");
    }
    active = place;
    if (!place) return;

    var card = cards.get(place);
    var marker = markers.get(place);
    if (card) {
      card.classList.add("active");
      if (opts.scrollCard) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    if (marker) {
      if (pinEl(marker)) pinEl(marker).classList.add("active");
      if (opts.flyTo && map) map.flyTo([place.lat, place.lng], Math.max(map.getZoom(), 14), { duration: 0.6 });
      marker.openPopup();
    }
  }

  function onMarkerClick(place) {
    if (selected !== place.region) {
      selectRegion(place.region, place);   // 전체 보기에서 점을 누르면 그 지역으로 이동
    } else {
      setActive(place, { scrollCard: true });
    }
  }

  /* ---------- 화면 ---------- */
  function renderRegions() {
    regionsEl.textContent = "";
    var all = document.createElement("button");
    all.type = "button";
    all.className = "region-btn";
    all.setAttribute("aria-pressed", String(selected === null));
    all.appendChild(document.createTextNode("전체"));
    var allCount = document.createElement("span");
    allCount.className = "count";
    allCount.textContent = data.places.length;
    all.appendChild(allCount);
    all.addEventListener("click", showAll);
    regionsEl.appendChild(all);
    data.regions.forEach(function (r) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "region-btn";
      btn.setAttribute("aria-pressed", String(r.id === selected));
      btn.appendChild(document.createTextNode(r.name));
      var count = document.createElement("span");
      count.className = "count";
      count.textContent = placesOf(r.id).length;
      btn.appendChild(count);
      btn.addEventListener("click", function () { selectRegion(r.id); });
      regionsEl.appendChild(btn);
    });
  }

  function makeCard(place, index) {
    var card = document.createElement("article");
    card.className = "card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", place.name + " 지도에서 보기");

    var num = document.createElement("span");
    num.className = "num";
    num.textContent = index + 1;

    var title = document.createElement("h3");
    title.textContent = place.name;

    var kind = document.createElement("span");
    kind.className = "kind";
    kind.textContent = place.kind;

    var desc = document.createElement("p");
    desc.textContent = place.desc;

    var src = document.createElement("div");
    src.className = "source";
    var link = document.createElement("a");
    link.href = place.source;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "참고한 곳";
    link.addEventListener("click", function (e) { e.stopPropagation(); });
    src.appendChild(link);

    card.appendChild(num);
    card.appendChild(title);
    card.appendChild(kind);
    card.appendChild(desc);
    card.appendChild(src);

    function choose() {
      setActive(place, { flyTo: true });
      // 좁은 화면(휴대폰)은 지도가 카드 위에 있으니, 지도가 보이도록 스크롤한다
      if (window.matchMedia("(max-width: 800px)").matches) {
        mapEl.scrollIntoView({ block: "center" });
      }
    }
    card.addEventListener("click", choose);
    card.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
    });
    return card;
  }

  function showAll() {
    selected = null;
    renderRegions();
    cardsEl.textContent = "";
    cards.clear();
    active = null;
    if (map) map.invalidateSize();
    drawMarkers(data.places, false);
    if (map && data.places.length) {
      map.fitBounds(L.latLngBounds(data.places.map(function (p) { return [p.lat, p.lng]; })), { padding: [30, 30] });
    }
    setStatus("↑ 가고 싶은 지역을 눌러 보세요. 갈 만한 곳이 카드와 지도에 나와요. (지도의 점은 전체 " + data.places.length + "곳)", true);
  }

  function selectRegion(id, focusPlace) {
    selected = id;
    renderRegions();
    cardsEl.textContent = "";
    cards.clear();
    active = null;

    var region = data.regions.find(function (r) { return r.id === id; });
    var list = placesOf(id);

    if (list.length === 0) {
      setStatus(region.name + " 장소는 아직 준비 중이에요.", true);
    } else {
      setStatus(region.name + " 갈 만한 곳 " + list.length + "곳", false);
    }
    list.forEach(function (p, i) {
      var card = makeCard(p, i);
      cards.set(p, card);
      cardsEl.appendChild(card);
    });

    // 카드가 채워지면 지도 폭이 바뀌므로, 크기를 다시 잰 뒤에 핀과 범위를 맞춘다
    if (map) map.invalidateSize();
    drawMarkers(list, true);
    fitTo(list, region);
    if (focusPlace) setActive(focusPlace, { scrollCard: true });
  }

  function init() {
    renderToday();
    initMap();
    setStatus("불러오는 중…", false);
    fetch("data/places.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (json) {
        data = json;
        renderRegions();
        showAll();
      })
      .catch(function () {
        setStatus(
          "장소 데이터를 불러오지 못했어요. index.html을 파일로 직접 열면 막힐 수 있어요. 간단한 로컬 서버로 열어 주세요.",
          true
        );
      });
  }

  init();
})();
