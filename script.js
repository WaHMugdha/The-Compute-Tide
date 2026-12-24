const $ = id => document.getElementById(id);
const domains = ["Language","Multimodal","Vision","Biology","Other"], colours = ["#4cc9f0","#ff5da2","#ffbe0b","#80ed99","#8d99ae"];
const types = ["Industry","Academia","Government","Research collective","Unknown"], typeColours = ["#e9d8a6","#0a9396","#ee9b00","#94d2bd","#3b5873"];
const split = s => (s || "").split(",").map(x => x.trim()).filter(Boolean);
const orgNames = s => split((s || "").replace(/,\s*(?=(Ltd|Inc|LLC)\b)/g, " "));
const num = s => s ? +s.replace(/,/g, "") : null;
let data = [], records = [], timer = null, domain = "All";

const box = i => $("c" + i).querySelector("div");
const put = (i, options) => box(i).replaceChildren(Plot.plot({width: box(i).clientWidth, style: {fontSize: i > 2 ? "13px" : "11px"}, ...options}));
const time = {type: "time", domain: [new Date(2010,0,1), new Date(2027,0,1)], label: null};
const x1 = d => new Date(d.year,0,1), x2 = d => new Date(d.year+1,0,1);

function load(text) {
  data = d3.csvParse(text).map(d => {
    const date = new Date(d["Publication date"]), all = split(d["Domain"]);
    return {model: d["Model"], date, y: date.getFullYear(),
      c: num(d["Training compute (FLOP)"]), lo: num(d["Training compute lower bound"]), hi: num(d["Training compute upper bound"]),
      orgs: orgNames(d["Organization"]), domains: all, type: split(d["Organization categorization"])[0] ?? "Unknown",
      group: ["Biology","Multimodal","Language","Vision"].find(g => all.includes(g)) ?? "Other"};
  }).filter(d => !isNaN(d.date));
  let max = 0;
  records = data.filter(d => d.c > 0).sort((a, b) => a.date - b.date).filter(d => d.c > max && (max = d.c));
  if (!records.length) { $("status").textContent = "No usable rows found. Check all_ai_models.csv."; return; }
  const top = d3.groupSort(data.flatMap(d => d.orgs), v => -v.length, d => d).slice(0, 25);
  $("org").replaceChildren(...["All", ...top].map(o => new Option(o)));
  drawStill();
  draw();
}

// charts that show all years and do not move
function drawStill() {
  const recent = data.filter(d => d.y >= 2010);
  const years = d3.rollups(recent, v => v, d => d.y);
  const shares = years.flatMap(([year, v]) => d3.rollups(v, g => g.length, d => d.type).map(([type, n]) => ({year, type, n, total: v.length})));
  const unknown = years.map(([year, v]) => ({year, share: d3.mean(v, d => d.c > 0 ? 0 : 1)}));
  put(3, {height: 300, x: time, y: {tickFormat: "%", label: null},
    color: {legend: true, domain: types, range: typeColours},
    marks: [Plot.rectY(shares, {x1, x2, y: "n", fill: "type", offset: "normalize", tip: true,
      title: d => `${d.type}, ${d.year}\n${d.n} of ${d.total} models (${Math.round(100 * d.n / d.total)}%)`})]});
  put(4, {height: 350, x: time, y: {domain: [0,1], tickFormat: "%", label: null, grid: true},
    marks: [Plot.rectY(unknown, {x1, x2, y: "share", fill: "#8d99ae", tip: true,
      title: d => `${d.year}\n${Math.round(100 * d.share)}% of models have no compute estimate`})]});
  const rows = data.filter(d => d.y >= 2015).flatMap(d => d.domains.map(domain => ({domain, y: d.y})));
  const fields = d3.groupSort(rows, v => -v.length, d => d.domain).slice(0, 8);
  put(5, {height: 310, marginLeft: 130, padding: 0.05,
    x: {tickFormat: d => "’" + String(d).slice(2), label: null}, y: {domain: fields, label: null},
    color: {type: "sqrt", range: ["#163a5c", "#f1e9da"], interpolate: "rgb", legend: true, label: "Models per field per year", width: box(5).clientWidth, marginLeft: 130, marginRight: 20},
    marks: [Plot.cell(rows.filter(d => fields.includes(d.domain)), Plot.group({fill: "count", title: v => `${v[0].domain}, ${v[0].y}\n${v.length} models`}, {x: "y", y: "domain", tip: true}))]});
}

// charts that follow the slider and Play button
function draw() {
  if (!records.length) return;
  const year = +$("year").value, org = $("org").value;
  $("yl").textContent = year;
  const inDomain = d => domain === "All" || d.group === domain;
  const all = data.filter(d => d.y >= 2010 && d.c > 0);
  const shown = all.filter(d => d.y <= year && inDomain(d));
  const picked = shown.filter(d => org === "All" || d.orgs.includes(org));
  const line = records.filter(d => d.y <= year);
  $("status").textContent = `Showing ${picked.length} models with compute estimates · ${org === "All" ? "All organisations" : org} · ${domain === "All" ? "All domains" : domain} · 2010–${year}`;
  const pos = {x: "date", y: "c"};
  const sup = v => "10" + String(Math.round(Math.log10(v))).replace(/\d/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]);

  put(1, {height: 360, marginLeft: 55, x: time,
    y: {type: "log", domain: d3.extent(all, d => d.c), tickFormat: sup, label: "Training compute (FLOP)"},
    color: {legend: true, domain: domains, range: colours},
    marks: [
      Plot.dot(shown, {...pos, fill: "#3b5873", r: 2}),
      org === "All" ? null : Plot.ruleX(picked.filter(d => d.lo && d.hi), {x: "date", y1: "lo", y2: "hi", stroke: "group", strokeOpacity: 0.5}),
      Plot.dot(picked, {...pos, fill: "group", r: org === "All" ? 2.5 : 5, title: d => `${d.model}\nDomains: ${d.domains.join(", ") || "not listed"}`, tip: true}),
      Plot.line([...line, ...line.slice(-1).map(d => ({...d, date: new Date(year, 11, 31)}))], {...pos, curve: "step-after", stroke: "#fff", strokeWidth: 2, clip: true}),
      Plot.text(line.slice(-1), {x: d => new Date(Math.max(d.date, time.domain[0])), y: "c", text: d => `Record: ${d.model}`,
        textAnchor: year < 2014 ? "start" : "end", dx: year < 2014 ? 8 : -8, dy: -10, fontWeight: "bold", stroke: "#0e2740", fill: "#fff"}),
      Plot.text(["── White line: compute record to date"], {frameAnchor: "top-left", dx: 12, dy: 66, fontSize: 13, fill: "#fff"}),
      Plot.text([String(year)], {frameAnchor: "top-left", dx: 10, dy: 10, fontSize: 44, fill: "#5f86a3"})
    ]});

  const gaps = shown.filter(d => d.type !== "Unknown").map(d => ({year: d.y, type: d.type,
    gap: Math.log10(records.findLast(r => r.date <= d.date).c / d.c)}));
  const medians = d3.rollups(gaps, v => v, d => d.type, d => d.year).flatMap(([type, years]) =>
    d3.range(2010, year + 1).map(y => {
      const v = new Map(years).get(y);
      return {type, date: new Date(y,6,1), gap: v && v.length >= 5 ? d3.median(v, d => d.gap) : NaN};
    }));
  put(2, {height: 340, x: time, y: {reverse: true, domain: [0, 6], grid: true, label: "Orders of magnitude behind"},
    color: {legend: true, domain: types.slice(0, 4), range: typeColours.slice(0, 4)},
    marks: [
      Plot.ruleY([0], {stroke: "#fff"}),
      Plot.line(medians, {x: "date", y: "gap", stroke: "type", strokeWidth: 3, clip: true}),
      Plot.dot(medians, {x: "date", y: "gap", fill: "type", r: 4, clip: true, tip: true,
        title: d => `${d.type}, ${d.date.getFullYear()}\n${d.gap.toFixed(1)} orders of magnitude behind`})]});

  const count = list => d3.rollups(list.flatMap(d => d.orgs), v => v.length, d => d);
  const orgs = count(data.filter(d => d.y >= 2010 && d.y <= year && inDomain(d))).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([name, n]) => ({name, n}));
  put(6, {height: 350, marginLeft: 175, marginRight: 40,
    x: {label: null, ticks: 4, domain: [0, d3.max(count(data.filter(d => d.y >= 2010)), d => d[1])]},
    y: {domain: orgs.map(d => d.name), label: null, tickFormat: d => d.length > 22 ? d.slice(0, 21) + "…" : d},
    marks: [
      Plot.barX(orgs, {x: "n", y: "name", fill: d => d.name === org ? "#ffffff" : "#6c8ebf", tip: true, title: d => `${d.name}\n${d.n} models`}),
      Plot.text(orgs, {x: "n", y: "name", text: "n", dx: 4, textAnchor: "start"})]});
  box(6).querySelectorAll('g[aria-label="bar"] rect').forEach((bar, i) => {
    bar.style.cursor = "pointer";
    bar.onclick = () => pick(orgs[i].name);
  });
  fit();
}

// clicking a bar highlights that organisation; clicking it again clears it
function pick(name) {
  const menu = $("org");
  if (![...menu.options].some(o => o.value === name)) menu.add(new Option(name));
  menu.value = menu.value === name ? "All" : name;
  draw();
}

document.querySelectorAll("#domains button").forEach(b => b.onclick = () => {
  domain = b.textContent;
  document.querySelectorAll("#domains button").forEach(x => x.classList.toggle("on", x === b));
  draw();
});

function fit() {
  if (innerWidth < 900) { document.body.style.transform = "none"; return; }
  const k = Math.min(innerWidth / 1800, innerHeight / document.body.offsetHeight);
  document.body.style.transform = `translateX(${(innerWidth - 1800 * k) / 2}px) scale(${k})`;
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
let lastWidth = innerWidth;
window.onresize = () => {
  if (innerWidth === lastWidth) return fit();   // phones resize when the address bar moves
  lastWidth = innerWidth;
  if (records.length) { drawStill(); draw(); }
};
document.fonts.ready.then(fit);
fetch("all_ai_models.csv")
  .then(r => { if (!r.ok) throw new Error(`all_ai_models.csv was not found (${r.status}). Check the file name and folder.`); return r.text(); })
  .then(load)
  .catch(e => { $("status").textContent = location.protocol === "file:"
    ? "This page was opened from your computer. Open your github.io link instead."
    : "Could not show the data: " + e.message; });