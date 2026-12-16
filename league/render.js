/*
 * Draws an exported page from its payload (docs/PLAN.md M4b). The payload is built by
 * sleeper_analysis/export.py: figures come from charts.py, the same builder the dashboard
 * uses, and table HTML and captions are escaped in Python. Holds no data itself.
 */
(function (root) {
  "use strict";

  const doc = root.document;
  const PLOTLY_CONFIG = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ["lasso2d", "select2d"] };
  // On a phone the chart keeps a minimum width per team and scrolls sideways, because
  // squeezing 12 columns into 390 pixels makes the cell numbers and headers overlap. The
  // header lines are kept under about 75 pixels at desktop sizes and measure about 60 here.
  const MIN_COLUMN_PX = 66;
  const AXES_AND_COLORBAR_PX = 200;
  const TITLE_SPACE_PX = 50;
  // On a phone the manager names under the bar chart are a long scroll below the top rounds,
  // so the phone layout repeats each name above its column. Names longer than this are cut
  // with an ellipsis to fit the column; tapping the header shows the full name.
  const NAME_LINE_PX = 16;
  const NAME_MAX_CHARS = 10;

  function make(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function captions(lines) {
    const box = make("div", "captions");
    for (const line of lines) box.appendChild(make("p", "caption", line));
    return box;
  }

  function header(payload, locked) {
    const top = make("header", "top");
    top.appendChild(make("h1", "", payload.title));
    if (locked) {
      const link = make("a", "lock-link", "Lock");
      link.href = "#";
      link.title = "Forget the password on this device";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        root.SiteUnlock.lock();
      });
      top.appendChild(link);
    }
    if (payload.links && payload.links.length) top.appendChild(siteNav(payload));
    return top;
  }

  // Links to the site's other pages (the position study, all leagues), as buttons on their own
  // row under the title, so they're easy to find on a phone. Only site pages carry them.
  function siteNav(payload) {
    const nav = make("nav", "site-nav");
    for (const link of payload.links || []) {
      const a = make("a", "site-nav-link", link.name);
      a.href = link.href;
      nav.appendChild(a);
    }
    return nav;
  }

  function footer(payload) {
    return make("footer", "data-line", "Data as of " + payload.data_as_of + ".");
  }

  function renderIndex(payload, app, locked) {
    app.appendChild(header(payload, locked));
    const list = make("ul", "league-list");
    for (const league of payload.leagues) {
      const item = make("li");
      const link = make("a", "", league.name);
      link.href = league.href;
      item.appendChild(link);
      list.appendChild(item);
    }
    app.appendChild(list);
    if (payload.tools && payload.tools.length) {
      const tools = make("ul", "league-list");
      for (const tool of payload.tools) {
        const item = make("li");
        const link = make("a", "", tool.name);
        link.href = tool.href;
        item.appendChild(link);
        tools.appendChild(item);
      }
      app.appendChild(make("h2", "", "Your own league"));
      app.appendChild(tools);
    }
    if (payload.studies && payload.studies.length) {
      const studies = make("ul", "league-list");
      for (const study of payload.studies) {
        const item = make("li");
        const link = make("a", "", study.name);
        link.href = study.href;
        item.appendChild(link);
        studies.appendChild(item);
      }
      app.appendChild(make("h2", "", "Across many leagues"));
      app.appendChild(studies);
    }
    app.appendChild(footer(payload));
  }

  // ---- League picker (docs/PLAN.md M10) ----
  // The site's league list comes from the encrypted payload, so the shell names no league.
  // Switching opens the other page with the season in the URL fragment; the derived key is
  // already stored for this tab, so the other page unlocks without asking again.
  // The Index scale (M9) rides along as "&scale=index", the injury-adjusted reading (M11b)
  // as "&points=adjusted", the Historical method (M13) as "&method=historical" and the tab
  // (M14) as "&tab=career" and the POR tab's position (M16) as "&pos=rb", so all of them
  // survive a league switch too. Parameters may come
  // in any order; unknown ones and unknown values are ignored, and defaults are left out when
  // the page writes the fragment, so a plain view still writes exactly "#season=2026".
  const FRAGMENT_VALUES = {
    season: /^\d{4}$/,
    scale: /^(points|index)$/,
    points: /^(total|adjusted)$/,
    method: /^(rank|historical)$/,
    tab: /^(draft|best|por|career|picks|patterns)$/,
    pos: /^[a-z0-9_]{1,12}$/,
  };

  function parseFragment(hash) {
    const out = {};
    const text = typeof hash === "string" && hash.charAt(0) === "#" ? hash.slice(1) : "";
    for (const part of text.split("&")) {
      const at = part.indexOf("=");
      if (at < 0) continue;
      const key = part.slice(0, at);
      const value = part.slice(at + 1);
      if (Object.prototype.hasOwnProperty.call(FRAGMENT_VALUES, key) && FRAGMENT_VALUES[key].test(value)) {
        out[key] = value;
      }
    }
    return out;
  }

  function fragmentSeason(hash) {
    const season = parseFragment(hash).season;
    return season ? Number(season) : null;
  }

  function fragment(season, scale, reading, method, tab, pos) {
    return "#season=" + season + (scale === "index" ? "&scale=index" : "") +
      (reading === "adjusted" ? "&points=adjusted" : "") +
      (method === "historical" ? "&method=historical" : "") +
      (tab && tab !== DEFAULT_TAB ? "&tab=" + tab : "") +
      (tab === "por" && pos ? "&pos=" + pos.toLowerCase() : "");
  }

  // The season named in the fragment when this league has it, otherwise the newest (index 0).
  function initialSeasonIndex(seasons, hash) {
    const wanted = fragmentSeason(hash);
    const index = seasons.findIndex((season) => season.season === wanted);
    return index < 0 ? 0 : index;
  }

  function leagueHref(league, season, scale, reading, method, tab, pos) {
    return league.href + fragment(season, scale, reading, method, tab, pos);
  }

  function leaguePicker(leagues, seasonNow) {
    const label = make("label", "league-field", "League ");
    const select = make("select");
    select.id = "league";
    leagues.forEach((league, i) => {
      const option = make("option", "", league.name);
      option.value = String(i);
      if (league.current) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener("change", () => {
      const league = leagues[Number(select.value)];
      if (!league.current) {
        root.location.href = leagueHref(
          league, seasonNow(), scaleState.scale, readingState.reading, methodState.method, tabState.tab,
          porState.pos,
        );
      }
    });
    label.appendChild(select);
    return label;
  }

  // ---- Tabs (docs/PLAN.md M14) ----
  // The league page groups its sections by the question a reader brings, from this season to
  // all seasons. A tab with nothing to show is left out, and one tab alone shows no tab bar.
  // `season` and `scale` say whether the Season picker and the Team scores toggle change it,
  // and `method` (M16) whether the Expectation method does (it shows unless false).
  const TABS = [
    { key: "draft", label: "Draft", season: true, scale: true },
    { key: "best", label: "Best draft", season: true, scale: false },
    { key: "por", label: "POR", season: true, scale: false, method: false },
    { key: "career", label: "Career", season: false, scale: true },
    { key: "picks", label: "Picks", season: false, scale: false },
    { key: "patterns", label: "Patterns", season: false, scale: false },
  ];
  const DEFAULT_TAB = "draft";
  // Which League history section (M5) goes in which tab, in the tab's order.
  const HISTORY_TABS = { alltime: "career", kept: "career", picks: "picks", rounds: "patterns", positions: "patterns" };
  const CAREER_TITLE = "Career: managers across complete seasons";
  const KEEPER_NOTE = " (keepers at the pick they used)";
  // Remembered across a re-render (the bring-your-own-league page draws again on a change).
  const tabState = { tab: DEFAULT_TAB };


  function tabsFor(payload) {
    const keys = new Set(["draft"]);
    if (payload.seasons.some((season) => season.hindsight)) keys.add("best");
    if (payload.seasons.some((season) => season.por)) keys.add("por");
    if (payload.career) keys.add("career");
    for (const section of (payload.history && payload.history.sections) || []) keys.add(HISTORY_TABS[section.key]);
    return TABS.filter((tab) => keys.has(tab.key));
  }

  // The WAI-ARIA tabs pattern: a tablist of buttons, each controlling a tabpanel.
  function tabBar(tabs, onPick) {
    const bar = make("div", "tab-bar");
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "Sections");
    const buttons = tabs.map((tab) => {
      const button = make("button", "tab", tab.label);
      button.type = "button";
      button.id = "tab-" + tab.key;
      button.dataset.tab = tab.key;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "panel-" + tab.key);
      bar.appendChild(button);
      return button;
    });
    bar.addEventListener("click", (event) => {
      const button = event.target && event.target.closest ? event.target.closest(".tab") : event.target;
      if (button && button.dataset && button.dataset.tab) onPick(button.dataset.tab, false);
    });
    bar.addEventListener("keydown", (event) => {
      const at = buttons.findIndex((b) => b.dataset.tab === tabState.tab);
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: buttons.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      onPick(buttons[(to + buttons.length) % buttons.length].dataset.tab, true);
    });
    function sync(chosen) {
      for (const button of buttons) {
        const on = button.dataset.tab === chosen;
        button.setAttribute("aria-selected", String(on));
        button.setAttribute("tabindex", on ? "0" : "-1");
        if (on && button.scrollIntoView && bar.scrollWidth > bar.clientWidth) {
          button.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }
    }
    return { bar: bar, buttons: buttons, sync: sync };
  }

  function tabPanel(tab) {
    const panel = make("section", "tab-panel");
    panel.id = "panel-" + tab.key;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", "tab-" + tab.key);
    panel.hidden = true;
    return panel;
  }

  function optionLabel(spec, key) {
    const option = spec.options.find((o) => o.key === key) || spec.options[0];
    return option.short || option.label.replace(/ \(.*\)$/, "");
  }

  function renderLeague(payload, app, locked) {
    app.appendChild(header(payload, locked));
    const hash = root.location && root.location.hash;
    const site = Boolean(payload.leagues);
    let current = initialSeasonIndex(payload.seasons, hash);
    const wanted = site ? parseFragment(hash) : {};
    if (payload.scales && wanted.scale) scaleState.scale = wanted.scale;
    if (wanted.points) readingState.reading = wanted.points;
    // The method (M13): the page opens on the payload's default ("This season" on the site),
    // and a site page takes the fragment's choice, even one this league can't show, so it
    // is remembered for the next season or league.
    methodState.method = (payload.methods && payload.methods.default) || "rank";
    if (wanted.method) methodState.method = wanted.method;
    const tabs = tabsFor(payload);
    if (site) tabState.tab = wanted.tab || DEFAULT_TAB;
    if (site) porState.pos = wanted.pos ? wanted.pos.toUpperCase() : null;
    if (!tabs.some((tab) => tab.key === tabState.tab)) tabState.tab = DEFAULT_TAB;
    if (site && payload.leagues.length > 1) {
      app.appendChild(leaguePicker(payload.leagues, () => payload.seasons[current].season));
    }
    const controls = make("div", "controls");
    const label = make("label", "season-field", "Season ");
    const select = make("select");
    select.id = "season";
    payload.seasons.forEach((season, i) => {
      const option = make("option", "", season.picker_label);
      option.value = String(i);
      if (i === current) option.selected = true;
      select.appendChild(option);
    });
    label.appendChild(select);
    if (payload.seasons.length > 1) controls.appendChild(label);
    const methodToggle = payload.methods ? segControl(payload.methods, methodState, "method") : null;
    const scaleToggle = payload.scales ? segControl(payload.scales, scaleState, "scale") : null;
    const readingToggle = payload.readings ? segControl(payload.readings, readingState, "reading") : null;
    const toggles = [methodToggle, scaleToggle, readingToggle].filter(Boolean);
    // On a phone the toggles sit behind one button naming the current choices, closed on
    // first load, so the heatmap starts on the first screen; on a desktop they stay inline.
    const viewButton = make("button", "view-toggle");
    viewButton.type = "button";
    viewButton.id = "view-toggle";
    viewButton.setAttribute("aria-expanded", "false");
    viewButton.setAttribute("aria-controls", "view-options");
    const options = make("div", "view-options");
    options.id = "view-options";
    for (const toggle of toggles) options.appendChild(toggle.field);
    if (toggles.length) {
      controls.appendChild(viewButton);
      controls.appendChild(options);
    }
    let viewOpen = false;
    viewButton.addEventListener("click", () => {
      viewOpen = !viewOpen;
      viewButton.setAttribute("aria-expanded", String(viewOpen));
    });
    app.appendChild(controls);

    const bar = tabs.length > 1 ? tabBar(tabs, pick) : null;
    // Marks where the bar sits before it sticks, so a tab change can scroll back to it.
    const barAnchor = make("div", "tab-anchor");
    if (bar) {
      app.appendChild(barAnchor);
      app.appendChild(bar.bar);
    }
    const panels = {};
    for (const tab of tabs) panels[tab.key] = app.appendChild(tabPanel(tab));

    // Draft: the heatmap, team totals and value kept this season (M5e).
    const draft = panels.draft;
    const chartTitle = draft.appendChild(make("h2", "chart-title"));
    const scroller = draft.appendChild(make("div", "chart-scroll"));
    const chart = scroller.appendChild(make("div", "chart"));
    const heatmapNotes = draft.appendChild(make("div", "explainers"));
    const totalsHeading = draft.appendChild(make("h2"));
    const totals = draft.appendChild(make("div", "table-wrap totals"));
    const keptHeading = draft.appendChild(make("h2"));
    const kept = draft.appendChild(make("div", "table-wrap kept"));
    app.appendChild(footer(payload));

    // What each tab was last drawn from; a tab is drawn when shown and its inputs changed,
    // so a Plotly chart is never drawn at the wrong size in a hidden panel.
    const drawnFrom = {};
    let heatmapCompact = null;

    function choices() {
      const raw = payload.seasons[current];
      const method = methodState.method === "historical" && Boolean(raw.historical) ? "historical" : "rank";
      const season = seasonFor(raw, method, readingState.reading);
      const texts = textsFor(payload, method, readingState.reading);
      return { raw: raw, method: method, season: season, texts: texts };
    }

    function drawDraft(c) {
      const season = c.season;
      const indexed = scaleState.scale === "index" && Boolean(season.index);
      const base = indexed ? withIndex(season.figure, season.index) : season.figure;
      const needed = minChartWidth(base);
      heatmapCompact = scroller.clientWidth < needed;
      const fig = heatmapCompact ? compactFigure(base) : base;
      chart.style.minWidth = heatmapCompact ? needed + "px" : "";
      chartTitle.hidden = !heatmapCompact;
      chartTitle.textContent = heatmapCompact ? titleText(season.figure) : "";
      const config = heatmapCompact
        ? Object.assign({}, PLOTLY_CONFIG, { displayModeBar: false })
        : PLOTLY_CONFIG;
      root.Plotly.react(chart, fig.data, fig.layout, config);
      totalsHeading.textContent = "Team totals, " + season.label + (indexed ? " (index, 100 = league average)" : "") +
        (c.raw.keepers ? KEEPER_NOTE : "");
      totals.innerHTML = indexed ? season.index.totals_html : season.totals_html;
      const keptData = season.kept;
      keptHeading.hidden = kept.hidden = !keptData;
      keptHeading.textContent = keptData ? keptData.heading : "";
      kept.innerHTML = keptData ? keptData.html : "";
      drawNotes(heatmapNotes, payload.explanations, "draft", "heatmap", noteMethod(payload, c));
    }

    function drawHistory(panel, c, key, scale) {
      const history = c.texts.history;
      const compact = isCompact(panel);
      // Each part goes into the page before its figure is drawn, so Plotly sizes it to its box.
      panel.replaceChildren();
      let careerShown = key !== "career";
      for (const section of (history && history.sections) || []) {
        if (HISTORY_TABS[section.key] !== key) continue;
        if (!careerShown && section.key === "kept") {
          careerTable(panel, c, scale);
          careerShown = true;
        }
        const part = panel.appendChild(make("div", "history-part history-" + section.key));
        historySection(part, section, scale, compact);
      }
      if (!careerShown) careerTable(panel, c, scale);
    }

    // The career table, after the all-time grid and before value kept across seasons.
    function careerTable(panel, c, scale) {
      const careerData = scale === "index" && c.texts.career_index ? c.texts.career_index : c.texts.career;
      panel.appendChild(make("h2", "", CAREER_TITLE));
      const table = panel.appendChild(make("div", "table-wrap career"));
      table.innerHTML = careerData ? careerData.html : "";
    }

    // The inputs a tab is drawn from, as one string; the width only for figures that change
    // with it.
    function inputsFor(key, c) {
      const indexed = scaleState.scale === "index";
      if (key === "draft") return [current, c.method, readingState.reading, indexed && Boolean(c.season.index), scroller.clientWidth < minChartWidth(c.season.figure)].join("|");
      if (key === "best") return [current, c.method, readingState.reading].join("|");
      if (key === "por") return [current, readingState.reading, porState.pos].join("|");
      const compact = isCompact(panels[key]);
      if (key === "career") return [c.method, readingState.reading, indexed, compact].join("|");
      if (key === "picks") return [c.method, readingState.reading].join("|");
      return [c.method, readingState.reading, compact].join("|");
    }

    function draw(key, c) {
      const inputs = inputsFor(key, c);
      if (drawnFrom[key] === inputs) return;
      drawnFrom[key] = inputs;
      if (key === "draft") drawDraft(c);
      else if (key === "best") {
        renderHindsight(panels.best, c.season.hindsight);
        if (!c.season.hindsight) panels.best.replaceChildren(make("p", "data-line", "No best possible draft for this season."));
      } else if (key === "por") drawPor(panels.por, c);
      else drawHistory(panels[key], c, key, scaleState.scale === "index" ? "index" : "points");
    }

    // The POR table (M16): always "This season"; the Points toggle picks the reading.
    function drawPor(panel, c) {
      const por = c.raw.por;
      panel.replaceChildren();
      if (!por) {
        panel.appendChild(make("p", "data-line", "No POR table for this season."));
        return;
      }
      const adjusted = readingState.reading === "adjusted" && Boolean(payload.readings);
      if (porState.pos !== null && !por.positions.includes(porState.pos)) porState.pos = null;
      panel.appendChild(make("h2", "", por.heading + (adjusted ? ", injury-adjusted" : "")));
      const keys = [null].concat(por.positions);
      const names = payload.por_names || [];
      const subBar = subTabBar(keys, (key, focus) => {
        if (key === porState.pos) return;
        porState.pos = key;
        drawnFrom.por = inputsFor("por", choices());
        subBar.sync();
        const button = subBar.buttons[keys.indexOf(key)];
        if (focus && button.focus) button.focus();
        fillPorTable(box, por, adjusted, names);
        syncFragment();
      });
      panel.appendChild(subBar.bar);
      const box = panel.appendChild(make("div", "table-wrap por"));
      box.id = "panel-por-table";
      box.setAttribute("role", "tabpanel");
      fillPorTable(box, por, adjusted, names);
      // A position this season lacks fell back to All Players above.
      drawnFrom.por = inputsFor("por", c);
    }

    function viewText(tab) {
      const parts = [];
      if (methodToggle && tab.method !== false) parts.push(optionLabel(payload.methods, choices().method));
      if (scaleToggle && tab.scale) parts.push(optionLabel(payload.scales, scaleState.scale));
      if (readingToggle) parts.push(optionLabel(payload.readings, readingState.reading));
      return "View: " + parts.join(" · ");
    }

    // The controls, the visible panel and the button text for the current choices.
    function show() {
      const c = choices();
      const tab = tabs.find((t) => t.key === tabState.tab);
      if (methodToggle) {
        const reason = c.raw.historical_unavailable || "";
        methodToggle.sync(c.method, { historical: !c.raw.historical }, { historical: reason });
      }
      if (scaleToggle) scaleToggle.sync();
      if (readingToggle) readingToggle.sync();
      label.hidden = !tab.season;
      if (scaleToggle) scaleToggle.field.hidden = !tab.scale;
      if (methodToggle) methodToggle.field.hidden = tab.method === false;
      viewButton.textContent = viewText(tab);
      if (bar) bar.sync(tab.key);
      for (const t of tabs) panels[t.key].hidden = t.key !== tab.key;
      draw(tab.key, c);
    }

    // The address always names the season (and the other choices) on show, so a reload or
    // a shared link opens the same view; only pages in a league list use the fragment.
    function syncFragment() {
      if (site && root.history && root.history.replaceState) {
        root.history.replaceState(
          null, "", fragment(
            payload.seasons[current].season, scaleState.scale, readingState.reading, methodState.method,
            tabState.tab, porState.pos,
          ),
        );
      }
    }

    function pick(key, focus) {
      if (key === tabState.tab) return;
      // Read where the reader is before the panels swap: drawing a tab for the first time
      // measures its still-empty panel, and the browser clamps the scroll on that shorter page.
      const measurable = barAnchor.getBoundingClientRect && root.scrollTo;
      // The anchor's bottom is where the bar sits before it sticks.
      const barTop = () => barAnchor.getBoundingClientRect().bottom + (root.scrollY || 0);
      const pastBar = measurable && (root.scrollY || 0) > barTop();
      tabState.tab = key;
      show();
      syncFragment();
      if (focus) {
        const button = bar.buttons.find((b) => b.dataset.tab === key);
        if (button.focus) button.focus();
      }
      // Scrolled past the bar (so it was stuck to the top): bring the new panel's start up
      // under it, instead of leaving the reader in the middle of the new tab or at the top.
      // Measured again after show(): hiding or showing the Season picker moves the bar.
      if (pastBar) root.scrollTo(0, barTop());
    }

    select.addEventListener("change", () => {
      current = Number(select.value);
      show();
      syncFragment();
    });
    for (const toggle of toggles) {
      toggle.onChange(() => {
        show();
        syncFragment();
      });
    }
    root.addEventListener("resize", show);
    show();
    syncFragment();
  }

  // ---- The POR table (docs/PLAN.md M16) ----
  // export.por_block's rows: [name (index into payload.por_names), position, rank, rank_adj,
  // pos_rank, pos_rank_adj, points, points_adj, replacement, por, por_adj, pick, manager,
  // expected, expected_adj, value, value_adj, shown (1 season total, 2 adjusted)]. Numbers
  // come rounded to one decimal; this only filters, orders by the given rank and formats.
  // The sub-tab is kept by position (null = All Players), across seasons and re-renders.
  const porState = { pos: null };
  const POR = {
    name: 0, position: 1, rank: 2, pos_rank: 4, points: 6, replacement: 8, por: 9, pick: 11,
    manager: 12, expected: 13, value: 15, shown: 17,
  };
  const ALL_PLAYERS = "All Players";

  function oneDecimal(x) {
    if (x === null || x === undefined) return "";
    const parts = Math.abs(x).toFixed(1).split(".");
    return (x < 0 ? "-" : "") + parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + parts[1];
  }

  // The rows a reading and sub-tab show, in rank order (a fresh array; rows stay as given).
  // K and DEF list every pool player at the position, past the row cap (M17).
  const EVERY_TEAM = ["K", "DEF"];
  function porRows(por, adjusted, pos) {
    const shift = adjusted ? 1 : 0;
    const flag = adjusted ? 2 : 1;
    const everyTeam = EVERY_TEAM.indexOf(pos) >= 0;
    return por.rows
      .filter((r) => (everyTeam || (r[POR.shown] & flag)) && (pos === null || r[POR.position] === pos))
      .sort((a, b) => a[POR.rank + shift] - b[POR.rank + shift]);
  }

  function porHeaders(adjusted, pos) {
    return ["Rank", "Player"].concat(pos === null ? ["Pos"] : [], [
      "Pos rank", adjusted ? "Adj. points" : "Points", "Replacement", "POR", "Pick", "Drafted by",
      "Expected POR", "Value",
    ]);
  }

  function fillPorTable(box, por, adjusted, names) {
    const pos = porState.pos;
    const shift = adjusted ? 1 : 0;
    const table = make("table", "por-table");
    const head = table.appendChild(make("thead")).appendChild(make("tr"));
    for (const header of porHeaders(adjusted, pos)) {
      const text = header === "Player" || header === "Pos" || header === "Pick" || header === "Drafted by";
      head.appendChild(make("th", header === "Player" ? "player" : text ? "" : "num", header));
    }
    const body = table.appendChild(make("tbody"));
    for (const r of porRows(por, adjusted, pos)) {
      const drafted = r[POR.pick] !== null;
      const tr = body.appendChild(make("tr"));
      tr.appendChild(make("td", "num", String(r[POR.rank + shift])));
      // Plain text (textContent), so a name can never inject markup.
      tr.appendChild(make("td", "player", names[r[POR.name]]));
      if (pos === null) tr.appendChild(make("td", "", r[POR.position]));
      tr.appendChild(make("td", "num", String(r[POR.pos_rank + shift])));
      tr.appendChild(make("td", "num", oneDecimal(r[POR.points + shift])));
      tr.appendChild(make("td", "num", oneDecimal(r[POR.replacement])));
      tr.appendChild(make("td", "num", oneDecimal(r[POR.por + shift])));
      tr.appendChild(make("td", "pick", drafted ? r[POR.pick] : ""));
      tr.appendChild(make("td", "", drafted ? r[POR.manager] : "Undrafted"));
      tr.appendChild(make("td", "num", oneDecimal(r[POR.expected + shift])));
      tr.appendChild(make("td", "num", oneDecimal(r[POR.value + shift])));
    }
    box.replaceChildren(table);
  }

  // The sub-tabs: their own WAI-ARIA tablist (Left/Right/Home/End), not sticky.
  function subTabBar(keys, onPick) {
    const bar = make("div", "sub-tab-bar");
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "Positions");
    const buttons = keys.map((key) => {
      const button = make("button", "sub-tab", key === null ? ALL_PLAYERS : key);
      button.type = "button";
      button.id = "por-tab-" + (key === null ? "all" : key.toLowerCase());
      button.dataset.pos = key === null ? "" : key;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "panel-por-table");
      bar.appendChild(button);
      return button;
    });
    const keyOf = (button) => (button.dataset.pos === "" ? null : button.dataset.pos);
    bar.addEventListener("click", (event) => {
      const button = event.target && event.target.closest ? event.target.closest(".sub-tab") : event.target;
      if (button && button.dataset && button.dataset.pos !== undefined) onPick(keyOf(button), false);
    });
    bar.addEventListener("keydown", (event) => {
      const at = keys.indexOf(porState.pos);
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: keys.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      onPick(keys[(to + keys.length) % keys.length], true);
    });
    function sync() {
      for (const button of buttons) {
        const on = keyOf(button) === porState.pos;
        button.setAttribute("aria-selected", String(on));
        button.setAttribute("tabindex", on ? "0" : "-1");
      }
    }
    sync();
    return { bar: bar, buttons: buttons, sync: sync };
  }

  // ---- League history (docs/PLAN.md M5) ----
  // Grids of managers by season, round or position, from history_charts.py. A section's
  // figure can differ by team-score scale (points or index). On a phone the grid drops its
  // colour bar and title (the heading above says it) so every column fits without scrolling.
  const GRID_COMPACT_PX = 600;
  const GRID_NAME_CHARS = 13;
  const historyState = {};

  function isCompact(box) {
    return (box.clientWidth || root.innerWidth || 1000) < GRID_COMPACT_PX;
  }

  function gridFigure(figure, compact) {
    const fig = JSON.parse(JSON.stringify(figure));
    fig.layout.title = { text: "" };
    fig.layout.margin = Object.assign({}, fig.layout.margin, { t: compact ? 40 : 50 });
    fig.layout.height = (fig.layout.height || 0) - 30;
    fig.layout.dragmode = false;
    fig.layout.xaxis = Object.assign({}, fig.layout.xaxis, { fixedrange: true });
    fig.layout.yaxis = Object.assign({}, fig.layout.yaxis, { fixedrange: true });
    if (compact) {
      fig.data[0].showscale = false;
      fig.layout.margin = Object.assign(fig.layout.margin, { l: 108, r: 4 });
      fig.data[1].textfont = Object.assign({}, fig.data[1].textfont, { size: 11 });
      const ticks = fig.layout.yaxis.ticktext || [];
      fig.layout.yaxis.ticktext = ticks.map((label) => {
        const text = label.replace(/<[^>]*>/g, "");
        if (text.length <= GRID_NAME_CHARS) return label;
        return label.replace(text, text.slice(0, GRID_NAME_CHARS - 1) + "…");
      });
      // Column labels stay level on a phone: long ones break onto a second line.
      fig.layout.xaxis.tickangle = 0;
      fig.layout.xaxis.ticktext = (fig.layout.xaxis.ticktext || []).map((label) =>
        String(label).replace(/ \(partial, wk (\d+)\)/, "<br>wk $1").replace(/ \(partial\)/, "<br>partial").replace(/ /g, "<br>"));
      fig.layout.xaxis.tickfont = Object.assign({}, fig.layout.xaxis.tickfont, { size: 11 });
    }
    return fig;
  }

  // Best and worst picks (M5b): two pickers over lists computed at export time.
  // Columns hidden on a phone: Season, Points, POR and Expected POR; the pick cell then
  // carries the season as '22.
  const PICK_WIDE_ONLY = [0, 5, 6, 7];
  const PICK_NUMERIC = [5, 6, 7, 8];
  historyState.picks = { manager: null, season: 0 };

  function picksTable(section, indexes) {
    const table = make("table", "picks-table");
    const head = make("tr");
    section.columns.forEach((title, i) => {
      const th = make("th", (PICK_WIDE_ONLY.includes(i) ? "wide-only " : "") + (PICK_NUMERIC.includes(i) ? "num" : ""), title);
      head.appendChild(th);
    });
    const thead = make("thead");
    thead.appendChild(head);
    table.appendChild(thead);
    const body = make("tbody");
    for (const index of indexes) {
      const pick = section.picks[index];
      const tr = make("tr");
      section.columns.forEach((_, i) => {
        const value = pick[i];
        const text = i === 8 ? (value > 0 ? "+" : "") + value.toFixed(1) : PICK_NUMERIC.includes(i) ? value.toFixed(1) : String(value);
        const td = make("td", (PICK_WIDE_ONLY.includes(i) ? "wide-only " : "") + (PICK_NUMERIC.includes(i) ? "num" : ""), i === 1 ? "" : text);
        if (i === 1) {
          td.appendChild(make("span", "phone-only", "\u2019" + String(pick[0]).slice(2) + " "));
          td.appendChild(make("span", "", text));
        }
        if (i === 8) {
          td.style.background = pick[9];
          td.style.color = pick[10];
        }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
    table.appendChild(body);
    return table;
  }

  function picksSection(box, section) {
    box.appendChild(make("h3", "history-title", section.title));
    const controls = make("div", "hs-controls");
    function picker(text, options) {
      const label = make("label", "hs-field picks-field", text + " ");
      const select = make("select");
      options.forEach((option, i) => {
        const item = make("option", "", option);
        item.value = String(i);
        select.appendChild(item);
      });
      label.appendChild(select);
      controls.appendChild(label);
      return select;
    }
    const managerSelect = picker("Manager", section.managers.map((m) => m.name + (m.unowned ? " (unowned)" : "")));
    const seasonSelect = picker("Season", section.seasons);
    box.appendChild(controls);
    const tables = make("div");
    box.appendChild(tables);
    const state = historyState.picks;
    function draw() {
      let m = section.managers.findIndex((manager) => manager.name === state.manager);
      if (m < 0) m = 0;
      const key = m + "|" + state.season;
      managerSelect.value = String(m);
      seasonSelect.value = String(state.season);
      const lists = section.lists[key];
      const parts = [];
      if (!lists) {
        parts.push(make("p", "data-line", "No picks for this choice."));
      } else {
        ["Best picks", "Worst picks"].forEach((title, i) => {
          parts.push(make("h4", "picks-heading", title));
          const wrap = make("div", "table-wrap");
          wrap.appendChild(picksTable(section, lists[i]));
          parts.push(wrap);
        });
      }
      tables.replaceChildren(...parts);
    }
    managerSelect.addEventListener("change", () => {
      state.manager = section.managers[Number(managerSelect.value)].name;
      draw();
    });
    seasonSelect.addEventListener("change", () => {
      state.season = Number(seasonSelect.value);
      draw();
    });
    draw();
  }

  function historySection(box, section, scale, compact) {
    if (section.kind === "picks") {
      picksSection(box, section);
      return;
    }
    if (section.kind === "table") {
      box.appendChild(make("h3", "history-title", section.title));
      const wrap = make("div", "table-wrap history-" + section.key);
      wrap.innerHTML = section.html;
      box.appendChild(wrap);
      return;
    }
    const entry = section.scales ? section.scales[scale] || section.scales.points : section;
    box.appendChild(make("h3", "history-title", entry.title || section.title));
    const chart = make("div", "grid-chart");
    box.appendChild(chart);
    const config = Object.assign({}, PLOTLY_CONFIG, { displayModeBar: false });
    const fig = gridFigure(entry.figure, compact);
    root.Plotly.react(chart, fig.data, fig.layout, config);
  }

  // ---- Team scores: points or indexed to 100 (docs/PLAN.md M9) ----
  // Both scales are computed at export time; picking Index swaps in the season's index bar
  // trace, bar axis and 100 line, and the index tables. The choice outlives a season change
  // and, on the bring-your-own-league page, a re-render after another control changes.
  const scaleState = { scale: "points" };

  // ---- Points: season total or injury-adjusted (docs/PLAN.md M11b) ----
  // Both readings are computed ahead (in Python for exports, in the browser on the M6 page);
  // the adjusted one is a layer on each season: its own heatmap, labels, bar and texts, with
  // only the layout keys that differ. The choice, like the scale, outlives a season change.
  const readingState = { reading: "total" };

  function withReading(season) {
    return withLayer(season, season.adjusted);
  }

  // A layer replaces the season's parts it carries; its figure brings the traces and only the
  // layout keys that differ from the base season's.
  function withLayer(season, layer) {
    if (!layer) return season;
    const figure = {
      data: layer.figure.data,
      layout: Object.assign({}, season.figure.layout, layer.figure.layout),
    };
    const merged = Object.assign({}, season, layer, { figure: figure });
    delete merged.adjusted;
    delete merged.historical;
    return merged;
  }

  // ---- Ian's "How this is calculated" notes (docs/PLAN.md M15) ----
  // From assets/explanations.json, carried in the payload. Each is a closed <details>; which
  // are open is kept here, by note id, so a note stays open across a change of season,
  // points or method, and across the M6 page's re-renders.
  const explainerState = { open: {} };
  const DEFAULT_NOTE_TITLE = "How this is calculated";

  // The method the heatmap shows. The M6 page picks it outside this script and says which in
  // payload.view; a page with the method toggle uses the toggle's choice for this season.
  function noteMethod(payload, c) {
    if (!payload.methods && payload.view && payload.view.method) return payload.view.method;
    return c.method;
  }

  function drawNotes(box, notes, tab, anchor, method) {
    box.replaceChildren();
    for (const note of notes || []) {
      if (note.tab !== tab || note.anchor !== anchor) continue;
      if (note.method && note.method !== method) continue;
      const details = make("details", "explainer");
      details.dataset.note = note.id;
      // Plain text only (textContent), so a note can never inject markup.
      details.appendChild(make("summary", "", note.title || DEFAULT_NOTE_TITLE));
      for (const paragraph of note.paragraphs) details.appendChild(make("p", "", paragraph));
      details.open = Boolean(explainerState.open[note.id]);
      details.addEventListener("toggle", () => {
        explainerState.open[note.id] = details.open;
      });
      box.appendChild(details);
    }
  }

  // ---- Expectation method: this season or historical (docs/PLAN.md M13) ----
  // Both methods are computed at export time. "This season" is the page's base; a season with
  // a baseline carries Historical as a layer (with its own injury-adjusted layer inside), and
  // the page texts likewise. A season without one has no layer and says why instead; the
  // remembered choice stays Historical, so the next season with a baseline shows it again.
  const methodState = { method: "rank" };

  function seasonFor(season, method, reading) {
    const adjusted = reading === "adjusted";
    if (method === "historical" && season.historical) {
      const hist = season.historical;
      return withLayer(season, adjusted && hist.adjusted ? hist.adjusted : hist);
    }
    return adjusted ? withReading(season) : season;
  }

  function textsFor(payload, method, reading) {
    const adjusted = reading === "adjusted" && Boolean(payload.adjusted);
    const base = adjusted ? Object.assign({}, payload, payload.adjusted) : payload;
    if (method !== "historical" || !payload.historical) return base;
    const hist = payload.historical;
    const layer = adjusted && hist.adjusted ? hist.adjusted : hist;
    const texts = Object.assign({}, base, layer);
    // The position breakdown (M5d) is the same for both methods, so Historical carries a
    // marker and takes "This season"'s grid for the same reading.
    if (layer.history && base.history) {
      const shared = {};
      for (const section of base.history.sections) shared[section.key] = section;
      texts.history = Object.assign({}, layer.history, {
        sections: layer.history.sections.map((section) => (section.shared ? shared[section.key] : section)).filter(Boolean),
      });
      // The same object for the same choice, so League history isn't redrawn needlessly.
      const key = reading + "|" + method;
      historyCache[key] = historyCache[key] && historyCache[key].from === layer.history
        ? historyCache[key] : { from: layer.history, value: texts.history };
      texts.history = historyCache[key].value;
    }
    return texts;
  }
  const historyCache = {};

  // A row of buttons that sets `state[key]`: used for the scale and the reading.
  function segControl(spec, state, key) {
    const field = make("div", "scale-field");
    field.appendChild(make("span", "scale-label", spec.label));
    const group = make("div", "seg-toggle");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", spec.label);
    for (const option of spec.options) {
      // With a short label (M13), the phone layout shows it instead of the long one.
      const button = make("button", "seg-option", option.short ? undefined : option.label);
      if (option.short) {
        for (const [className, text] of [["wide-only", option.label], ["phone-only", option.short]]) {
          const span = make("span", className, text);
          span.dataset.value = option.key;
          button.appendChild(span);
        }
        button.setAttribute("aria-label", option.label);
      }
      button.type = "button";
      button.setAttribute("role", "radio");
      button.dataset.value = option.key;
      group.appendChild(button);
    }
    field.appendChild(group);
    // `shown` is the option drawn as chosen when it differs from the remembered state (a
    // greyed-out Historical shows "This season"); `off` names the options greyed out.
    // `reasons` says why an option is greyed out (M13): its tooltip and its accessible name,
    // since the page has no note under the controls (M14).
    function sync(shown, off, reasons) {
      const chosen = shown === undefined ? state[key] : shown;
      for (const button of group.children) {
        const disabled = Boolean(off && off[button.dataset.value]);
        const reason = (disabled && reasons && reasons[button.dataset.value]) || "";
        const option = spec.options.find((o) => o.key === button.dataset.value);
        button.disabled = disabled;
        button.setAttribute("aria-disabled", String(disabled));
        button.setAttribute("aria-checked", String(button.dataset.value === chosen));
        button.title = reason;
        if (reason) button.setAttribute("aria-label", reason);
        else if (option.short) button.setAttribute("aria-label", option.label);
        else if (button.removeAttribute) button.removeAttribute("aria-label");
      }
    }
    function onChange(callback) {
      group.addEventListener("click", (event) => {
        const value = event.target.dataset && event.target.dataset.value;
        const button = Array.prototype.find.call(group.children, (b) => b.dataset.value === value);
        if (!value || value === state[key] || (button && button.disabled)) return;
        state[key] = value;
        callback();
      });
    }
    sync();
    return { field: field, sync: sync, onChange: onChange };
  }

  function withIndex(figure, index) {
    const data = figure.data.map((trace) => (trace.type === "bar" ? index.bar : trace));
    const layout = Object.assign({}, figure.layout, { yaxis2: index.yaxis2, shapes: index.shapes });
    return { data: data, layout: layout };
  }

  // ---- Best possible draft card (docs/PLAN.md M7b) ----
  // Everything is computed in Python at export time; this only displays it. A row is
  // [pick, actual name, actual position, actual value, best name, best position, note,
  //  best value, gain, short note], each value being [text, background, ink] or ["n/a"].
  // The manager is kept by name: the dropdown is in draft-slot order, which changes by season.
  const hindsightState = { manager: null, rule: null };

  function valueCell(tag, value, className) {
    const cell = make(tag, className, value[0]);
    if (value.length === 3) {
      cell.style.background = value[1];
      cell.style.color = value[2];
    }
    return cell;
  }

  function hindsightTable(rows) {
    const table = make("table", "hs-table");
    const head = make("tr");
    for (const [text, num] of [["Pick"], ["Actual"], ["Value", true], ["Best available"], ["Value", true], ["Gain", true]]) {
      head.appendChild(make("th", num ? "num" : "", text));
    }
    const thead = make("thead");
    thead.appendChild(head);
    table.appendChild(thead);
    const body = make("tbody");
    for (const row of rows) {
      const tr = make("tr");
      tr.appendChild(make("td", "", row[0]));
      tr.appendChild(make("td", "", row[1] + " (" + row[2] + ")"));
      tr.appendChild(valueCell("td", row[3], "num"));
      tr.appendChild(make("td", "", row[4] + " (" + row[5] + ")" + (row[6] ? " · " + row[6] : "")));
      tr.appendChild(valueCell("td", row[7], "num"));
      tr.appendChild(valueCell("td", row[8], "num"));
      body.appendChild(tr);
    }
    table.appendChild(body);
    const wrap = make("div", "table-wrap hs-wide");
    wrap.appendChild(table);
    return wrap;
  }

  // The phone layout: two lines per pick, names cut to fit, values kept whole.
  function hindsightList(rows) {
    const list = make("ol", "hs-list");
    for (const row of rows) {
      const item = make("li");
      item.title = row[1] + " → " + row[4] + (row[6] ? " (" + row[6] + ")" : "");
      const first = make("div", "hs-line");
      first.appendChild(make("span", "hs-pick", row[0]));
      first.appendChild(make("span", "hs-label", "Actual:"));
      first.appendChild(make("span", "hs-name", row[1]));
      first.appendChild(make("span", "hs-pos", row[2]));
      first.appendChild(valueCell("span", row[3], "hs-val"));
      const second = make("div", "hs-line");
      second.appendChild(make("span", "hs-label", "Best:"));
      second.appendChild(make("span", "hs-name", row[4]));
      second.appendChild(make("span", "hs-pos", row[5]));
      // The note is its own span so it is never cut: only the name gives way.
      if (row[9]) second.appendChild(make("span", "hs-note", row[9]));
      second.appendChild(valueCell("span", row[7], "hs-val"));
      second.appendChild(make("span", "hs-label", "gain"));
      second.appendChild(valueCell("span", row[8], "hs-val"));
      item.appendChild(first);
      item.appendChild(second);
      list.appendChild(item);
    }
    return list;
  }

  function renderHindsight(box, data) {
    box.replaceChildren();
    if (!data) return;
    box.appendChild(make("h2", "", "Best possible draft"));
    if (hindsightState.rule === null) hindsightState.rule = data.rules[0].key;
    let index = data.managers.findIndex((manager) => manager.name === hindsightState.manager);
    if (index < 0) index = 0;
    hindsightState.manager = data.managers[index].name;
    const controls = make("div", "hs-controls");
    const label = make("label", "hs-field", "Manager ");
    const select = make("select");
    select.id = "hs-manager";
    data.managers.forEach((manager, i) => {
      const option = make("option", manager.unowned ? "unowned" : "", manager.name + (manager.unowned ? " (unowned)" : ""));
      option.value = String(i);
      if (i === index) option.selected = true;
      select.appendChild(option);
    });
    label.appendChild(select);
    controls.appendChild(label);
    const toggle = make("div", "hs-toggle");
    toggle.setAttribute("role", "radiogroup");
    toggle.setAttribute("aria-label", "Positions");
    for (const rule of data.rules) {
      const button = make("button", "hs-rule", rule.label);
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(rule.key === hindsightState.rule));
      button.dataset.rule = rule.key;
      toggle.appendChild(button);
    }
    controls.appendChild(toggle);
    box.appendChild(controls);
    const body = make("div", "hs-body");
    box.appendChild(body);

    function draw() {
      // The bring-your-own-league page (M7c) works cards out on demand instead.
      const card = data.card ? data.card(hindsightState.rule, index) : data.cards[hindsightState.rule][index];
      for (const button of toggle.children) {
        button.setAttribute("aria-checked", String(button.dataset.rule === hindsightState.rule));
      }
      body.replaceChildren(
        make("p", "hs-title", card.title),
        make("p", "hs-summary", card.summary),
        hindsightTable(card.rows),
        hindsightList(card.rows),
        make("p", "data-line", data.rankingFor ? data.rankingFor(hindsightState.rule) : data.ranking[hindsightState.rule]),
      );
    }
    select.addEventListener("change", () => {
      index = Number(select.value);
      hindsightState.manager = data.managers[index].name;
      draw();
    });
    toggle.addEventListener("click", (event) => {
      const rule = event.target.dataset && event.target.dataset.rule;
      if (!rule) return;
      hindsightState.rule = rule;
      draw();
    });
    draw();
  }

  function teamCount(figure) {
    const heatmap = figure.data.find((trace) => trace.type === "heatmap");
    return heatmap && heatmap.x ? heatmap.x.length : 0;
  }

  function minChartWidth(figure) {
    return AXES_AND_COLORBAR_PX + MIN_COLUMN_PX * teamCount(figure);
  }

  function titleText(figure) {
    const title = figure.layout.title;
    const text = title && (typeof title === "string" ? title : title.text);
    // Plotly markup out, then the entities a league name is escaped with (M18) back to text.
    return text
      ? text
          .replace(/<[^>]*>/g, "")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&amp;/g, "&")
      : "";
  }

  // The phone layout: the title moves out of the chart into the page, where it can wrap,
  // and dragging is turned off so a swipe scrolls the page instead of zooming the chart.
  // Tapping a cell still shows its details.
  function compactFigure(figure) {
    const layout = JSON.parse(JSON.stringify(figure.layout));
    layout.title = { text: "" };
    layout.margin = Object.assign({}, layout.margin);
    layout.margin.t = Math.max(10, (layout.margin.t || 0) - TITLE_SPACE_PX);
    layout.height = (layout.height || 0) - TITLE_SPACE_PX;
    layout.dragmode = false;
    for (const key of Object.keys(layout)) {
      if (/^[xy]axis\d*$/.test(key)) layout[key] = Object.assign({}, layout[key], { fixedrange: true });
    }
    addNamesAboveColumns(layout);
    return { data: figure.data.map(narrowHover), layout: layout };
  }

  // The injury-adjusted hover's games line ("Played 6 of 13 games · 15.0 per game · +53.8
  // fill-in for 7 missed") is the widest line; on a phone each part gets its own line so the
  // hover box fits the screen (M11b).
  function narrowHover(trace) {
    if (trace.type !== "heatmap" || !trace.customdata) return trace;
    const split = (text) => (typeof text === "string" ? text.replace(/(Played [^<]*?) · /g, "$1<br>").replace(/(per game) · /g, "$1<br>") : text);
    const customdata = trace.customdata.map((row) => row.map((cell) => (Array.isArray(cell) ? cell.map(split) : cell)));
    return Object.assign({}, trace, { customdata: customdata });
  }

  function shortName(label) {
    const name = label.replace(/<[^>]*>/g, "");
    return name.length > NAME_MAX_CHARS ? name.slice(0, NAME_MAX_CHARS - 1) + "…" : name;
  }

  // The names come from the bar chart's x-axis tick labels (the bottom row of the figure).
  function columnNames(layout) {
    for (const key of Object.keys(layout)) {
      const axis = layout[key];
      if (/^xaxis\d*$/.test(key) && axis.ticktext && axis.tickvals) {
        const names = new Map();
        axis.tickvals.forEach((x, i) => names.set(x, axis.ticktext[i]));
        return names;
      }
    }
    return new Map();
  }

  function addNamesAboveColumns(layout) {
    const names = columnNames(layout);
    if (!names.size) return;
    const annotations = (layout.annotations || []).map((note) => Object.assign({}, note));
    const headers = new Map();
    for (const note of annotations) {
      if (note.xref === "x" && note.yref === "y domain") headers.set(note.x, note);
    }
    for (const [x, label] of names) {
      const name = "<b>" + escapeHtml(shortName(label)) + "</b>";
      const header = headers.get(x);
      if (header) {
        header.text = name + "<br>" + header.text;
      } else {
        annotations.push({
          x: x, y: 1, xref: "x", yref: "y domain", yanchor: "bottom", yshift: 4,
          showarrow: false, align: "center", text: name, font: { size: 11 },
        });
      }
    }
    layout.annotations = annotations;
    layout.margin.t += NAME_LINE_PX;
    layout.height += NAME_LINE_PX;
  }

  // ---- Value by position and round (docs/PLAN.md M8c) ----
  // Each (format, season) carries one figure from study_charts.py in the Mean POR view and,
  // per view, the layer that changes: coloured cells, colour scale, labels and title.
  // Trace 0 holds the colours, 2 the labels; 1 (grey cells) and 3 (hover) never change.
  const STUDY_COMPACT_PX = 600;

  // The injury-adjusted reading (M11c) swaps in its own layers, captions and hover.
  function studyReading(entry, reading) {
    return reading === "adjusted" && entry.adjusted ? entry.adjusted : entry;
  }

  function studyFigure(entry, viewKey, compact, reading) {
    const fig = JSON.parse(JSON.stringify(entry.figure));
    const chosen = studyReading(entry, reading);
    const layer = chosen.layers[viewKey];
    if (chosen.hover) fig.data[3].customdata = chosen.hover;
    const cells = fig.data[0];
    cells.z = layer.z;
    fig.data[1].z = layer.grey;
    cells.colorscale = layer.colorscale;
    cells.zmin = layer.zmin;
    cells.zmax = layer.zmax;
    if (layer.zmid === null) delete cells.zmid;
    else cells.zmid = layer.zmid;
    cells.colorbar = Object.assign({}, cells.colorbar, {
      title: Object.assign({}, (cells.colorbar || {}).title, { text: layer.colorbar_title }),
      tickformat: layer.tickformat,
    });
    const labels = fig.data[2];
    labels.x = layer.text_x;
    labels.y = layer.text_y;
    labels.text = layer.text;
    labels.textfont = Object.assign({}, labels.textfont, { color: layer.ink });
    fig.layout.title = Object.assign({}, fig.layout.title, { text: compact ? "" : layer.title });
    if (compact) {
      // A phone keeps every column on screen: no colour bar, narrow margins, smaller text.
      cells.showscale = false;
      labels.textfont.size = 11;
      fig.layout.margin = { l: 34, r: 4, t: 30, b: 10 };
      fig.layout.yaxis = Object.assign({}, fig.layout.yaxis, { title: { text: "" } });
    }
    return fig;
  }

  function renderStudy(payload, app, locked) {
    app.appendChild(header(payload, locked));
    const controls = make("div", "controls");
    function field(text, id, options) {
      const label = make("label", "season-field", text + " ");
      const select = make("select");
      select.id = id;
      label.appendChild(select);
      controls.appendChild(label);
      return select;
    }
    const formatSelect = field("Format", "study-format");
    const seasonSelect = field("Season", "study-season");
    const viewSelect = field("Show", "study-view");
    const readingToggle = payload.readings ? segControl(payload.readings, readingState, "reading") : null;
    payload.formats.forEach((format, i) => {
      const option = make("option", "", format.name);
      option.value = String(i);
      formatSelect.appendChild(option);
    });
    payload.views.forEach((view) => {
      const option = make("option", "", view.label);
      option.value = view.key;
      viewSelect.appendChild(option);
    });
    app.appendChild(controls);
    if (readingToggle) {
      const row = make("div", "controls");
      row.appendChild(readingToggle.field);
      app.appendChild(row);
    }
    app.appendChild(captions([payload.note]));
    // The plain-language question the chosen view answers, above the chart.
    const question = make("h2", "study-question");
    app.appendChild(question);
    const chartTitle = make("h2", "chart-title");
    app.appendChild(chartTitle);
    const chart = make("div", "chart");
    app.appendChild(chart);
    const notes = make("div");
    app.appendChild(notes);
    app.appendChild(footer(payload));

    function fillSeasons() {
      const format = payload.formats[Number(formatSelect.value)];
      seasonSelect.replaceChildren();
      format.seasons.forEach((season) => {
        const option = make("option", "", season.label);
        option.value = season.key;
        seasonSelect.appendChild(option);
      });
    }
    let compact = null;
    function show() {
      const format = payload.formats[Number(formatSelect.value)];
      const entry = payload.entries[format.name + "|" + seasonSelect.value];
      compact = chart.clientWidth < STUDY_COMPACT_PX;
      const reading = readingState.reading;
      const fig = studyFigure(entry, viewSelect.value, compact, reading);
      const view = payload.views.find((v) => v.key === viewSelect.value);
      question.textContent = view ? view.question : "";
      chartTitle.hidden = !compact;
      chartTitle.textContent = compact ? studyReading(entry, reading).layers[viewSelect.value].title : "";
      const config = compact ? Object.assign({}, PLOTLY_CONFIG, { displayModeBar: false }) : PLOTLY_CONFIG;
      root.Plotly.react(chart, fig.data, fig.layout, config);
      notes.replaceChildren(captions(studyReading(entry, reading).captions[viewSelect.value]));
      if (readingToggle) readingToggle.sync();
    }
    if (readingToggle) readingToggle.onChange(show);
    formatSelect.addEventListener("change", () => {
      fillSeasons();
      show();
    });
    seasonSelect.addEventListener("change", show);
    viewSelect.addEventListener("change", show);
    root.addEventListener("resize", () => {
      if (compact !== chart.clientWidth < STUDY_COMPACT_PX) show();
    });
    fillSeasons();
    show();
  }

  // ---- Historical draft-to-finish curves (docs/PLAN.md M12) ----
  // Each chart carries its figure in the points view and the rank view as a layer of changed
  // trace and layout keys (export.py's baseline_payload), so the dots' hover isn't sent twice.
  // The pickers' state lives in the fragment: #position=RB&axis=points&curve=position.
  const BASELINE_COMPACT_PX = 600;

  function baselineState(payload, hash) {
    const state = Object.assign({}, payload.defaults);
    const allowed = {
      position: payload.positions.map((p) => p.key),
      axis: payload.axes.map((a) => a.key),
      curve: payload.curves.map((c) => c.key),
    };
    for (const part of String(hash || "").replace(/^#/, "").split("&")) {
      const [name, value] = part.split("=");
      if (allowed[name] && allowed[name].includes(value)) state[name] = value;
    }
    return state;
  }

  function baselineFragment(state) {
    return "#position=" + state.position + "&axis=" + state.axis + "&curve=" + state.curve;
  }

  function baselineEntry(format, state) {
    return format.entries[state.curve === "slot" ? "slot" : "position|" + state.position];
  }

  function baselineFigure(entry, axis, compact) {
    const fig = JSON.parse(JSON.stringify(entry.figure));
    const layer = entry.layers[axis];
    if (layer) {
      layer.traces.forEach((changes, i) => Object.assign(fig.data[i], changes));
      Object.assign(fig.layout, layer.layout);
    }
    if (compact) {
      // A phone keeps the chart readable: narrow margins, at least 320 px tall, no mode bar.
      fig.layout.margin = { l: 44, r: 6, t: 10, b: 30 };
      fig.layout.height = 560;
      fig.layout.legend = Object.assign({}, fig.layout.legend, { y: -0.16 });
      fig.layout.font = Object.assign({}, fig.layout.font, { size: 11 });
    }
    return fig;
  }

  function attribution(payload) {
    const line = make("p", "caption");
    const link = make("a", "", payload.attribution.text);
    link.href = payload.attribution.href;
    line.appendChild(link);
    line.appendChild(doc.createTextNode("."));
    return line;
  }

  function renderBaseline(payload, app, locked) {
    app.appendChild(header(payload, locked));
    const controls = make("div", "controls");
    function field(text, id, options) {
      const label = make("label", "season-field", text + " ");
      const select = make("select");
      select.id = id;
      for (const option of options) {
        const node = make("option", "", option.label);
        node.value = option.key;
        select.appendChild(node);
      }
      label.appendChild(select);
      controls.appendChild(label);
      return { label: label, select: select };
    }
    const formats = payload.formats.map((f, i) => ({ key: String(i), label: f.name }));
    const formatField = field("Format", "baseline-format", formats);
    // style.display, not hidden: the phone CSS sets display on these labels.
    if (formats.length < 2) formatField.label.style.display = "none";
    const curveField = field("Curve", "baseline-curve", payload.curves);
    const positionField = field("Position", "baseline-position", payload.positions);
    const axisField = field("Show", "baseline-axis", payload.axes);
    app.appendChild(controls);
    const chart = make("div", "chart");
    app.appendChild(chart);
    const notes = make("div");
    app.appendChild(notes);
    app.appendChild(footer(payload));

    const state = baselineState(payload, root.location && root.location.hash);
    curveField.select.value = state.curve;
    positionField.select.value = state.position;
    axisField.select.value = state.axis;
    let compact = null;
    function show() {
      state.curve = curveField.select.value;
      state.position = positionField.select.value;
      state.axis = axisField.select.value;
      positionField.label.style.display = state.curve === "slot" ? "none" : "";
      const entry = baselineEntry(payload.formats[Number(formatField.select.value)], state);
      compact = chart.clientWidth < BASELINE_COMPACT_PX;
      const fig = baselineFigure(entry, state.axis, compact);
      const config = compact ? Object.assign({}, PLOTLY_CONFIG, { displayModeBar: false }) : PLOTLY_CONFIG;
      root.Plotly.react(chart, fig.data, fig.layout, config);
      const box = captions(entry.captions[state.axis]);
      box.appendChild(attribution(payload));
      notes.replaceChildren(box);
      if (root.history && root.history.replaceState) root.history.replaceState(null, "", baselineFragment(state));
    }
    for (const f of [formatField, curveField, positionField, axisField]) f.select.addEventListener("change", show);
    root.addEventListener("resize", () => {
      if (compact !== chart.clientWidth < BASELINE_COMPACT_PX) show();
    });
    show();
  }

  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function render(payload, app, locked) {
    app.replaceChildren();
    app.hidden = false;
    if (payload.kind === "index") renderIndex(payload, app, locked);
    else if (payload.kind === "study") renderStudy(payload, app, locked);
    else if (payload.kind === "baseline") renderBaseline(payload, app, locked);
    else renderLeague(payload, app, locked);
  }

  // The phone-layout helpers are exposed for tests (tests/test_export.py runs them in Node).
  // export.pack: the payload gzipped and base64'd; inflated here with the browser's own
  // DecompressionStream, so it works offline from file:// too, or, where a browser has none
  // (Safari before 16.4), with the vendored fflate embedded beside this script.
  async function unpack(data) {
    if (!data || typeof data.packed !== "string") return data;
    const binary = atob(data.packed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    let text;
    if (typeof root.DecompressionStream === "function") {
      const stream = new Blob([bytes]).stream().pipeThrough(new root.DecompressionStream("gzip"));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(root.fflate.gunzipSync(bytes));
    }
    return JSON.parse(text);
  }

  root.SiteRender = {
    render: render, unpack: unpack, minChartWidth: minChartWidth, compactFigure: compactFigure, renderHindsight: renderHindsight,
    initialSeasonIndex: initialSeasonIndex, leagueHref: leagueHref, header: header, tabState: tabState, tabsFor: tabsFor,
    porState: porState, porRows: porRows, oneDecimal: oneDecimal,
    withIndex: withIndex, scaleState: scaleState, withReading: withReading, readingState: readingState,
    methodState: methodState, explainerState: explainerState, seasonFor: seasonFor, textsFor: textsFor, parseFragment: parseFragment,
    studyFigure: studyFigure, gridFigure: gridFigure, titleText: titleText,
    baselineState: baselineState, baselineFigure: baselineFigure, renderBaseline: renderBaseline,
  };
})(self);
