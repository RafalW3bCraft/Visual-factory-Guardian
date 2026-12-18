const data = [
  {
    shift: "A",
    t: 1,
    ch: 0.9,
    prior: 0,
    saved: false,
    route: "Log for routine review",
    tokens: 222,
    steps: [
      [
        ["conversation_create", 341],
        ["memory_search", 889],
        ["conversation_add_message", 750],
        ["conversation_get", 6838],
      ],
    ],
    ms: 10404,
  },
  {
    shift: "A",
    t: 3,
    ch: 11.3,
    prior: 0,
    saved: true,
    route: "Queue human inspection",
    tokens: 235,
    steps: [
      [
        ["conversation_create", 576],
        ["memory_search", 1200],
        ["conversation_add_message", 360],
        ["conversation_get", 427],
      ],
      [
        ["conversation_create", 282],
        ["memory_search", 1197],
        ["conversation_add_message", 316],
        ["conversation_get", 7630],
        ["memory_add", 518],
      ],
    ],
    ms: 17287,
  },
  {
    shift: "A",
    t: 5,
    ch: 4.8,
    prior: 0,
    saved: false,
    route: "Log for routine review",
    tokens: 237,
    steps: [
      [
        ["conversation_create", 338],
        ["memory_search", 846],
        ["conversation_add_message", 750],
        ["conversation_get", 6850],
      ],
    ],
    ms: 10634,
  },
  {
    shift: "A",
    t: 7,
    ch: 2.4,
    prior: 0,
    saved: false,
    route: "Log for routine review",
    tokens: 226,
    steps: [
      [
        ["conversation_create", 311],
        ["memory_search", 748],
        ["conversation_add_message", 811],
        ["conversation_get", 6846],
      ],
    ],
    ms: 10587,
  },
  {
    shift: "A",
    t: 15,
    ch: 6.9,
    prior: 1,
    saved: false,
    route: "Queue human inspection",
    tokens: 263,
    steps: [
      [
        ["conversation_create", 321],
        ["memory_search", 1132],
        ["conversation_add_message", 735],
        ["conversation_get", 6820],
      ],
    ],
    ms: 11054,
  },
  {
    shift: "B",
    t: 3,
    ch: 10.2,
    prior: 1,
    saved: false,
    route: "Queue human inspection",
    tokens: 247,
    steps: [
      [
        ["conversation_create", 724],
        ["memory_search", 1189],
        ["conversation_add_message", 1297],
        ["conversation_get", 6929],
      ],
    ],
    ms: 11999,
  },
  {
    shift: "B",
    t: 9,
    ch: 3.2,
    prior: 0,
    saved: false,
    route: "Log for routine review",
    tokens: 163,
    steps: [
      [
        ["conversation_create", 351],
        ["memory_search", 882],
        ["conversation_add_message", 791],
        ["conversation_get", 8064],
      ],
    ],
    ms: 13639,
  },
  {
    shift: "B",
    t: 11,
    ch: 5.3,
    prior: 1,
    saved: false,
    route: "Queue human inspection",
    tokens: 174,
    steps: [
      [
        ["conversation_create", 301],
        ["memory_search", 1091],
        ["conversation_add_message", 1704],
        ["conversation_get", 6827],
      ],
    ],
    ms: 11092,
  },
  {
    shift: "B",
    t: 13,
    ch: 6.1,
    prior: 1,
    saved: false,
    route: "Queue human inspection",
    tokens: 174,
    steps: [
      [
        ["conversation_create", 328],
        ["memory_search", 1244],
        ["conversation_add_message", 767],
        ["conversation_get", 6797],
      ],
    ],
    ms: 10539,
  },
  {
    shift: "B",
    t: 17,
    ch: 3.9,
    prior: 0,
    saved: false,
    route: "Log for routine review",
    tokens: 164,
    steps: [
      [
        ["conversation_create", 305],
        ["memory_search", 759],
        ["conversation_add_message", 679],
        ["conversation_get", 6771],
      ],
    ],
    ms: 9740,
  },
];
const list = document.getElementById("list"),
  story = document.getElementById("story");
const words = {
  conversation_create: "Open conversation",
  memory_search: "Look up prior labels",
  conversation_add_message: "Save the review turn",
  conversation_get: "Read back the turn",
  memory_add: "Save the approved label",
};
function pick(r) {
  document
    .querySelectorAll("button.entry")
    .forEach((b) =>
      b.setAttribute("aria-current", String(b.dataset.k === r.shift + r.t)),
    );
  const review = r.route.startsWith("Queue");
  const prior = r.prior
    ? "Meko found “expected activity” for a previous scene change. A prior label cannot clear this capture."
    : "Meko returned no matching prior label.";
  const status = r.saved
    ? "The operator checked the replay and approved “expected activity” for this capture. This is the only explicit label write."
    : "The operator has not labeled this capture.";
  story.innerHTML =
    "<small>SHIFT " +
    r.shift +
    " &nbsp; / &nbsp; " +
    r.t +
    " SECONDS</small><h2>" +
    r.route +
    '</h2><p id="reason"><b>' +
    r.ch +
    "%</b> of sampled pixels changed. That was " +
    (review ? "above" : "below") +
    " the 5% threshold.</p><h3>Prior labels in Meko</h3><p>" +
    prior +
    "</p><h3>Operator decision</h3><p>" +
    status +
    "</p>" +
    (r.shift === "B" && r.t === 11
      ? "<p>NVIDIA suggested comparing frames immediately before and after this capture.</p>"
      : "") +
    "<details open><summary>Tool calls and timing</summary>" +
    r.steps
      .map(
        (s, i) =>
          "<b>" +
          (i ? "Approval" : "Review") +
          "</b>" +
          s
            .map(
              ([k, v]) =>
                '<div class="metric"><span>' +
                words[k] +
                "</span><span>" +
                v +
                " ms</span></div>",
            )
            .join(""),
      )
      .join("") +
    "<h3>" +
    r.ms.toLocaleString("en-US") +
    " ms overall · " +
    r.tokens +
    " NVIDIA tokens</h3><small>Overall time includes other processing.</small></details>";
}
function render(key) {
  document
    .querySelectorAll("button[data-s]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(key === b.dataset.s)),
    );
  list.innerHTML =
    '<div class="entry"><span>Shift / time</span><span>Change</span><span>Route</span></div>';
  const rows = data.filter((r) => key === "all" || key === r.shift);
  rows.forEach((r) => {
    const b = document.createElement("button");
    b.className = "entry";
    b.dataset.k = r.shift + r.t;
    b.innerHTML =
      "<b>" +
      r.shift +
      " &nbsp; " +
      r.t +
      " s</b><span>" +
      r.ch +
      "%</span><span>" +
      (r.saved
        ? "Inspected"
        : r.route.startsWith("Queue")
          ? "<em>Inspect</em>"
          : "Routine") +
      "</span>";
    b.onclick = () => pick(r);
    list.append(b);
  });
  pick(rows.find((r) => r.t === 3 && r.shift === (key === "A" ? "A" : "B")));
}
document
  .querySelectorAll("button[data-s]")
  .forEach((b) => (b.onclick = () => render(b.dataset.s)));
render("all");
