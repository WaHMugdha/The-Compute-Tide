const $ = id => document.getElementById(id);
const domains = ["Language","Multimodal","Vision","Biology","Other"], colours = ["#4cc9f0","#ff5da2","#ffbe0b","#80ed99","#8d99ae"];
const types = ["Industry","Academia","Government","Research collective","Unknown"], typeColours = ["#ff7a59","#ffab8f","#ffd3c2","#c9b6e4","#3b5873"];
const split = s => (s || "").split(",").map(x => x.trim()).filter(Boolean);
const num = s => s ? +s.replace(/,/g, "") : null;
let data = [], records = [], timer = null;

function load(text) {
  data = d3.csvParse(text).map(d => {
    const date = new Date(d["Publication date"]);
    const all = split(d["Domain"]);
    return {model: d["Model"], date, y: date.getFullYear(),
      c: num(d["Training compute (FLOP)"]), lo: num(d["Training compute lower bound"]), hi: num(d["Training compute upper bound"]),
      orgs: split(d["Organization"]), domains: all, type: split(d["Organization categorization"])[0] ?? "Unknown",
      group: domains.find(g => all.includes(g)) ?? "Other"};
  }).filter(d => !isNaN(d.date));
  let max = 0;
  records = data.filter(d => d.c > 0).sort((a, b) => a.date - b.date).filter(d => d.c > max && (max = d.c));
  if (!records.length) { $("status").textContent = "No usable rows found. Check all_ai_models.csv."; return; }
  const top = d3.groupSort(data.flatMap(d => d.orgs), v => -v.length, d => d).slice(0, 25);
  $("org").replaceChildren(...["All", ...top].map(o => new Option(o)));
  draw();
}

function draw() {
  if (!records.length) return;
  const year = +$("year").value, org = $("org").value;
  $("yl").textContent = year;
  const recent = data.filter(d => d.y >= 2010);
  const all = recent.filter(d => d.c > 0);
  const shown = all.filter(d => d.y <= year);
  const picked = shown.filter(d => org === "All" || d.orgs.includes(org));
  const line = records.filter(d => d.y <= year);
  $("status").textContent = `Showing ${picked.length} models with compute estimates · ${org === "All" ? "All organisations" : org} · 2010–${year}`;

  const W = $("left").clientWidth - 34, H = 500;
  const base = {width: W, marginLeft: 55, x: {type: "time", domain: [new Date(2010,0,1), new Date(2027,0,1)], label: null}};
  const x1 = d => new Date(d.year,0,1), x2 = d => new Date(d.year+1,0,1);
  const pos = {x: "date", y: "c"};
  const sup = v => "10" + String(Math.round(Math.log10(v))).replace(/\d/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]);

  const tide = Plot.plot({...base, height: H * 0.68,
    y: {type: "log", domain: d3.extent(all, d => d.c), tickFormat: sup, label: "Training compute (FLOP)"},
    color: {legend: true, domain: domains, range: colours},
    marks: [
      Plot.dot(shown, {...pos, fill: "#3b5873", r: 2}),
      org === "All" ? null : Plot.ruleX(picked.filter(d => d.lo && d.hi), {x: "date", y1: "lo", y2: "hi", stroke: "group", strokeOpacity: 0.5}),
      Plot.dot(picked, {...pos, fill: "group", r: org === "All" ? 2.5 : 5, title: "model", tip: true}),
      Plot.line(line, {...pos, curve: "step-after", stroke: "#ffffff", strokeWidth: 2, clip: true}),
      Plot.text(line.slice(-1), {...pos, text: d => `Record: ${d.model}`, textAnchor: "end", dx: -8, dy: -10, fontWeight: "bold", stroke: "#0e2740", fill: "#ffffff"}),
      Plot.text([String(year)], {frameAnchor: "top-left", dx: 10, dy: 10, fontSize: 40, fill: "#5f86a3"})
    ]});

  const years = d3.rollups(recent, v => v, d => d.y);
  const shares = years.flatMap(([y, v]) => d3.rollups(v, g => g.length, d => d.type).map(([type, n]) => ({year: y, type, n})));
  const unknown = years.map(([y, v]) => ({year: y, share: d3.mean(v, d => d.c > 0 ? 0 : 1)}));

  const strip = Plot.plot({...base, height: H * 0.17,
    y: {label: "Share of models", tickFormat: "%", ticks: 2},
    color: {legend: true, domain: types, range: typeColours},
    marks: [Plot.rectY(shares, {x1, x2, y: "n", fill: "type", offset: "normalize"})]});
  const fog = Plot.plot({...base, height: H * 0.15,
    y: {label: "Compute unknown", domain: [0,1], tickFormat: "%", ticks: 2},
    marks: [Plot.rectY(unknown, {x1, x2, y: "share", fill: "#8d99ae"}), Plot.ruleY([0])]});
  const title = (t, k) => { const h = Object.assign(document.createElement("h2"), {textContent: t}); h.style.setProperty("--k", k); return h; };
  const note = t => Object.assign(document.createElement("p"), {textContent: t});
  $("left").replaceChildren(
    title("The rising tide", "#4cc9f0"),
    note("Training compute by publication date (logarithmic scale). Each point is a model; the white line traces the largest value recorded to date."), tide,
    title("Who releases the models", "#ff7a59"), note("Annual share of models by type of releasing organisation."), strip,
    title("What we do not know", "#8d99ae"), note("Data coverage: annual share of models with no reported compute estimate (excluded from the main chart)."), fog);
  drawExtra(year, org, title, note);
  drawGap();
  fit();
}

function drawExtra(year, org, title, note) {
  const sel = data.filter(d => d.y >= 2015);
  const upTo = data.filter(d => d.y >= 2010 && d.y <= year);
  const most = d3.max(d3.rollups(data.filter(d => d.y >= 2010).flatMap(d => d.orgs), v => v.length, d => d), d => d[1]);
  const rows = sel.filter(d => org === "All" || d.orgs.includes(org)).flatMap(d => d.domains.map(domain => ({domain, y: d.y})));
  const fields = d3.groupSort(rows, v => -v.length, d => d.domain).slice(0, 8);
  const cells = rows.filter(d => fields.includes(d.domain));
  const orgs = d3.rollups(upTo.flatMap(d => d.orgs), v => v.length, d => d).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, n]) => ({name, n}));
  const W = $("extra").clientWidth - 34;
  const heat = Plot.plot({width: W, height: 300, marginLeft: 110, padding: 0.05,
    x: {tickFormat: d => "’" + String(d).slice(2), label: null}, y: {domain: fields, label: null},
    color: {type: "sqrt", range: ["#163a5c", "#4cc9f0"], interpolate: "rgb"},
    marks: [Plot.cell(cells, Plot.group({fill: "count", title: "count"}, {x: "y", y: "domain"}))]});
  const bars = Plot.plot({width: W, height: 300, marginLeft: 150, marginRight: 40,
    x: {label: "Models", domain: [0, most]}, y: {domain: orgs.map(d => d.name), label: null},
    marks: [
      Plot.barX(orgs, {x: "n", y: "name", fill: d => d.name === org ? "#ffbe0b" : "#ff5da2"}),
      Plot.text(orgs, {x: "n", y: "name", text: "n", dx: 4, textAnchor: "start"})]});
  $("extra").replaceChildren(
    title("Fields on the rise", "#80ed99"), note("Models per field and year since 2015; brighter cells mean more models. A model can count in several fields."), heat,
    title("Most prolific organisations", "#ff5da2"), note("Ten organisations with the most models from 2010 to the selected year. Joint releases count for each partner."), bars);
}

function drawGap() {
  if (!records.length) return;
  const year = +$("year").value;
  const gapOf = d => Math.log10(records.findLast(r => r.date <= d.date).c / d.c);
  const usable = data.filter(d => d.c > 0 && d.y >= 2010);
  const far = d3.max(usable, gapOf);
  const gaps = usable.filter(d => d.y <= year).map(d => ({
    gap: Math.log10(records.findLast(r => r.date <= d.date).c / d.c), type: d.type,
    period: d.y < 2016 ? "2010–15" : d.y < 2021 ? "2016–20" : "2021–26"}));
  const h = document.createElement("h2"); h.textContent = "Distance from the frontier"; h.style.setProperty("--k", "#ffbe0b");
  const p = document.createElement("p"); p.textContent = "Orders of magnitude below the record at the time of publication (1 = one tenth; 2 = one hundredth). Yellow lines mark medians. Builds up to the selected year; covers all organisations.";
  $("right").replaceChildren(h, p, Plot.plot({
    width: $("right").clientWidth - 34, height: 620, marginLeft: 140, marginRight: 15,
    x: {label: "Orders of magnitude →", ticks: 3, domain: [0, far]}, fx: {domain: ["2010–15", "2016–20", "2021–26"]}, y: {axis: null}, fy: {domain: types, label: null},
    marks: [
      Plot.areaY(gaps, Plot.binX({y: "proportion-facet"}, {x: "gap", fx: "period", fy: "type", fill: "#4cc9f0", curve: "basis"})),
      Plot.ruleX(gaps, Plot.groupZ({x: "median"}, {x: "gap", fx: "period", fy: "type", stroke: "#ffbe0b", strokeWidth: 2}))
    ]}));
  fit();
}

function stop() { clearInterval(timer); timer = null; $("play").textContent = "Play"; }
$("play").onclick = () => {
  if (timer) return stop();
  if (!records.length) return;
  $("year").value = 2010; draw(); $("play").textContent = "Pause";
  timer = setInterval(() => { $("year").value = +$("year").value + 1; draw(); if (+$("year").value >= 2026) stop(); }, 900);
};
$("year").oninput = () => { stop(); draw(); };
$("org").onchange = draw;
function fit() {
  const k = Math.min(innerWidth / 2000, innerHeight / document.body.offsetHeight);
  document.body.style.transform = `translateX(${(innerWidth - 2000 * k) / 2}px) scale(${k})`;
}
window.onresize = fit;
document.fonts.ready.then(fit);
fetch("all_ai_models.csv")
  .then(r => { if (!r.ok) throw new Error(); return r.text(); })
  .then(t => { load(t); drawGap(); })
  .catch(() => { $("status").textContent = "Could not load all_ai_models.csv. It must be uploaded next to index.html on GitHub Pages."; });
