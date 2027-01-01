(() => {
  "use strict";
  const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

  /** "08:30" → 510, leer oder ungültig → null */
  const toMinutes = (value) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(value || "");
    return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
  };
  /** "38,5" oder "38.5" → Minuten, sonst null */
  const hoursToMinutes = (value) => {
    const text = String(value).trim().replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
    return Math.round(parseFloat(text) * 60);
  };
  const format = (min) => `${Math.floor(Math.abs(min) / 60)}:${String(Math.abs(min) % 60).padStart(2, "0")}`;
  const signed = (min) => (min > 0 ? "+" : min < 0 ? "−" : "") + format(min);

  /** Ein Tag: { state: "empty" | "error" | "ok", worked, message, hints } */
  const calcDay = ({ start, end, pause }) => {
    const from = toMinutes(start), to = toMinutes(end);
    if (from === null && to === null) return { state: "empty", worked: 0, hints: [] };
    if (from === null || to === null) return { state: "error", worked: 0, hints: [], message: "Beginn und Ende eintragen" };
    const rest = pause === "" ? 0 : Number(pause);
    if (!Number.isInteger(rest) || rest < 0) return { state: "error", worked: 0, hints: [], message: "Pause in ganzen Minuten eintragen" };
    if (from === to) return { state: "error", worked: 0, hints: [], message: "Beginn und Ende sind gleich" };
    const span = to > from ? to - from : to + 1440 - from; // Ende vor Beginn = Schicht über Mitternacht
    const worked = span - rest;
    if (worked <= 0) return { state: "error", worked: 0, hints: [], message: "Die Pause ist länger als die Schicht" };
    const hints = [];
    if (worked > 600) hints.push("mehr als 10 Stunden Arbeitszeit");
    const needed = worked > 540 ? 45 : worked > 360 ? 30 : 0;
    if (rest < needed) hints.push(`weniger als ${needed} Minuten Pause`);
    return { state: "ok", worked, hints };
  };

  if (typeof module !== "undefined") { module.exports = { toMinutes, hoursToMinutes, format, signed, calcDay }; return; }

  const $ = (id) => document.getElementById(id);
  const body = $("rows");
  DAYS.forEach((day, i) => {
    const row = document.createElement("tr");
    row.innerHTML = `<th scope="row">${day}</th>
      <td data-label="Beginn"><input type="time" id="s${i}" aria-label="${day}: Beginn" /></td>
      <td data-label="Ende"><input type="time" id="e${i}" aria-label="${day}: Ende" /></td>
      <td data-label="Pause (Min.)"><input type="number" inputmode="numeric" min="0" step="5" id="p${i}" aria-label="${day}: Pause in Minuten" /></td>
      <td class="calc-day" data-label="Arbeitszeit"><output id="o${i}" for="s${i} e${i} p${i}">–</output></td>`;
    body.append(row);
  });

  const read = (i) => ({ start: $(`s${i}`).value, end: $(`e${i}`).value, pause: $(`p${i}`).value });
  const update = () => {
    let total = 0, errors = 0;
    const hints = [];
    DAYS.forEach((day, i) => {
      const result = calcDay(read(i));
      const out = $(`o${i}`);
      out.textContent = result.state === "ok" ? `${format(result.worked)} Std.` : result.message || "–";
      out.classList.toggle("is-error", result.state === "error");
      if (result.state === "error") errors += 1;
      total += result.worked;
      result.hints.forEach((hint) => hints.push(`${day}: ${hint}`));
    });
    const target = hoursToMinutes($("target").value), before = hoursToMinutes($("before").value || "0");
    const valid = target !== null && target >= 0 && before !== null;
    $("sum-worked").textContent = `${format(total)} Std.`;
    $("sum-week").textContent = valid ? `${signed(total - target)} Std.` : "–";
    $("sum-account").textContent = valid ? `${signed(total - target + before)} Std.` : "–";
    $("status").textContent = !valid ? "Bitte Wochenstunden und Stundenkonto als Zahl eintragen, zum Beispiel 38,5."
      : errors ? `${errors === 1 ? "Ein Tag ist" : `${errors} Tage sind`} unvollständig und ${errors === 1 ? "zählt" : "zählen"} nicht mit.` : "";
    const list = $("hints");
    list.replaceChildren(...hints.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
    $("hints-box").hidden = hints.length === 0;
  };

  $("calc").addEventListener("input", update);
  $("calc").addEventListener("submit", (event) => event.preventDefault());
  $("copy-day").addEventListener("click", () => {
    const first = read(0);
    for (let i = 1; i < 5; i += 1) { $(`s${i}`).value = first.start; $(`e${i}`).value = first.end; $(`p${i}`).value = first.pause; }
    update();
  });
  $("clear-week").addEventListener("click", () => { $("calc").reset(); update(); });
  $("print").addEventListener("click", () => window.print());
  update();
})();
