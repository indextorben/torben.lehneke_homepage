(() => {
  "use strict";
  // Gleiche Verteilung wie StudyPlanner.swift in der BeeFocus-App.
  const day = (date, add = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + add, 12);
  const parseDate = (value) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
  };
  const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  /** weekdays: 0 = Sonntag … 6 = Samstag */
  const plan = ({ subject, topics, exam, today, minutes, weekdays, review }) => {
    const days = [];
    for (let d = day(today); isoDate(d) < isoDate(exam); d = day(d, 1)) if (weekdays.includes(d.getDay())) days.push(d);
    if (!days.length) return [];
    const list = topics.length ? topics : [subject];
    const reviewCount = Math.min(Math.max(review, 0), days.length - 1);
    const learn = days.slice(0, days.length - reviewCount);
    const n = learn.length, t = list.length;
    const sessions = [];
    if (t <= n) {
      learn.forEach((date, i) => sessions.push({ date, topic: list[Math.floor((i * t) / n)], minutes, review: false }));
    } else {
      learn.forEach((date, i) => {
        const group = list.filter((_, k) => Math.floor((k * n) / t) === i);
        group.forEach((topic, j) => sessions.push({ date, topic, minutes: Math.floor(minutes / group.length) + (j < minutes % group.length ? 1 : 0), review: false }));
      });
    }
    days.slice(n).forEach((date) => sessions.push({ date, topic: subject, minutes, review: true }));
    return sessions;
  };

  const icsText = (text) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  /** Zeilen höchstens 75 Byte lang, wie im iCalendar-Standard (RFC 5545) verlangt. */
  const fold = (line) => {
    const out = [];
    let part = "", size = 0;
    for (const char of line) {
      const bytes = new TextEncoder().encode(char).length;
      if (size + bytes > 75) { out.push(part); part = " "; size = 1; }
      part += char; size += bytes;
    }
    return [...out, part].join("\r\n");
  };
  const ics = (sessions, subject, exam, stamp) => {
    const compact = (d) => isoDate(d).replace(/-/g, "");
    const event = (date, title, i) => ["BEGIN:VEVENT", `UID:${stamp}-${i}@torbenlehneke.de`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(day(date, 1))}`, `SUMMARY:${icsText(title)}`, "TRANSP:TRANSPARENT", "END:VEVENT"];
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Torben Lehneke//Lernplan-Rechner//DE",
      ...sessions.flatMap((s, i) => event(s.date, `${s.review ? "Wiederholung: " : "Lernen: "}${s.topic} (${s.minutes} Min.)`, i)),
      ...event(exam, `Prüfung: ${subject}`, "exam"), "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
  };

  if (typeof module !== "undefined") { module.exports = { plan, ics, isoDate, parseDate, fold }; return; }

  const $ = (id) => document.getElementById(id);
  const label = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
  const hours = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} Std.`;
  const today = day(new Date());
  let current = null;

  const read = () => ({
    subject: $("subject").value.trim() || "Prüfung",
    topics: $("topics").value.split("\n").map((x) => x.trim()).filter(Boolean),
    exam: parseDate($("exam").value),
    today: day(new Date()),
    minutes: Number($("minutes").value),
    weekdays: [...document.querySelectorAll(".plan-days input:checked")].map((x) => Number(x.value)),
    review: Math.floor(Number($("review").value)),
  });
  const problem = (v) => {
    if (!v.exam) return "Bitte das Datum der Prüfung eintragen.";
    if (isoDate(v.exam) <= isoDate(v.today)) return "Das Prüfungsdatum muss in der Zukunft liegen.";
    if (v.exam - v.today > 366 * 864e5) return "Bitte ein Datum innerhalb der nächsten 12 Monate wählen.";
    if (!Number.isInteger(v.minutes) || v.minutes < 5 || v.minutes > 720) return "Bitte 5 bis 720 Minuten Lernzeit pro Tag eintragen.";
    if (!v.weekdays.length) return "Bitte mindestens einen Lerntag auswählen.";
    return "";
  };
  const row = (date, topic, minutes, kind) => {
    const li = document.createElement("li");
    if (kind) li.className = kind;
    const time = Object.assign(document.createElement("time"), { dateTime: isoDate(date), textContent: label.format(date) });
    const text = Object.assign(document.createElement("span"), { className: "plan-topic", textContent: topic });
    const min = Object.assign(document.createElement("span"), { className: "plan-min", textContent: minutes });
    li.append(time, text, min);
    return li;
  };
  const update = () => {
    const v = read();
    let message = problem(v);
    const sessions = message ? [] : plan(v);
    if (!message && !sessions.length) message = "Bis zur Prüfung liegt keiner deiner Lerntage. Wähle weitere Wochentage aus.";
    current = sessions.length ? { sessions, v } : null;
    const learnDays = new Set(sessions.map((s) => isoDate(s.date))).size;
    $("sum-days").textContent = message ? "–" : String(Math.round((v.exam - v.today) / 864e5));
    $("sum-learn").textContent = message ? "–" : String(learnDays);
    $("sum-hours").textContent = message ? "–" : hours(sessions.reduce((a, s) => a + s.minutes, 0));
    $("status").textContent = message;
    $("plan-title").textContent = current ? `Lernplan: ${v.subject}` : "Dein Lernplan";
    $("plan").replaceChildren(...sessions.map((s) => row(s.date, s.review ? `Wiederholung: ${s.topic}` : s.topic, `${s.minutes} Min.`, s.review ? "is-review" : "")),
      ...(current ? [row(v.exam, `Prüfung: ${v.subject}`, "", "is-exam")] : []));
    $("print").disabled = $("ics").disabled = !current;
  };

  $("exam").min = isoDate(day(today, 1));
  $("exam").value = isoDate(day(today, 28));
  $("calc").addEventListener("input", update);
  $("calc").addEventListener("submit", (event) => event.preventDefault());
  $("print").addEventListener("click", () => window.print());
  $("ics").addEventListener("click", () => {
    if (!current) return;
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
    const url = URL.createObjectURL(new Blob([ics(current.sessions, current.v.subject, current.v.exam, stamp)], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: url, download: "lernplan.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
  update();
})();
