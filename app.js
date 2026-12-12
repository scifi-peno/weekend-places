(function () {
  var regionsEl = document.getElementById("regions");
  var cardsEl = document.getElementById("cards");
  var statusEl = document.getElementById("status");

  var data = { regions: [], places: [] };
  var selected = null;

  function setStatus(text, isEmpty) {
    statusEl.textContent = text;
    statusEl.className = isEmpty ? "status empty" : "status";
  }

  function countFor(regionId) {
    return data.places.filter(function (p) { return p.region === regionId; }).length;
  }

  function renderRegions() {
    regionsEl.textContent = "";
    data.regions.forEach(function (r) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "region-btn";
      btn.setAttribute("aria-pressed", String(r.id === selected));
      btn.appendChild(document.createTextNode(r.name));
      var count = document.createElement("span");
      count.className = "count";
      count.textContent = countFor(r.id);
      btn.appendChild(count);
      btn.addEventListener("click", function () {
        selected = r.id;
        renderRegions();
        renderCards();
      });
      regionsEl.appendChild(btn);
    });
  }

  function makeCard(place) {
    var card = document.createElement("article");
    card.className = "card";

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
    src.appendChild(link);

    card.appendChild(title);
    card.appendChild(kind);
    card.appendChild(desc);
    card.appendChild(src);
    return card;
  }

  function renderCards() {
    cardsEl.textContent = "";
    if (!selected) {
      setStatus("", false);
      return;
    }
    var region = data.regions.find(function (r) { return r.id === selected; });
    var places = data.places.filter(function (p) { return p.region === selected; });

    if (places.length === 0) {
      setStatus(region.name + " 장소는 아직 준비 중이에요.", true);
      return;
    }
    setStatus(region.name + " 갈 만한 곳 " + places.length + "곳", false);
    places.forEach(function (p) { cardsEl.appendChild(makeCard(p)); });
  }

  function init() {
    setStatus("불러오는 중…", false);
    fetch("data/places.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (json) {
        data = json;
        renderRegions();
        setStatus("위에서 지역을 하나 골라 보세요.", true);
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
