/* Staywise User Manual: sub-tabs, search, equations and section links. */
(function () {
  "use strict";

  var tabs = Array.prototype.slice.call(document.querySelectorAll(".um-tab"));
  var panels = Array.prototype.slice.call(document.querySelectorAll(".um-panel"));
  var input = document.getElementById("um-search-input");
  var clearBtn = document.getElementById("um-search-clear");
  var status = document.getElementById("um-search-status");
  var results = document.getElementById("um-results");
  var tabsBar = document.querySelector(".um-tabs");
  if (!tabs.length) return;

  /* ---------- Equations ---------- */
  function renderMath() {
    if (!window.katex) return; // the plain TeX stays visible as a fallback
    document.querySelectorAll(".um-math[data-tex]").forEach(function (el) {
      try {
        window.katex.render(el.getAttribute("data-tex"), el, { displayMode: true, throwOnError: true });
      } catch (e) {
        el.classList.add("um-math-error");
        if (window.console) console.warn("Equation could not be rendered:", e.message);
      }
    });
  }

  /* ---------- Sub-tabs ---------- */
  function panelFor(num) {
    return document.getElementById("um-s" + num);
  }

  function show(num, opts) {
    opts = opts || {};
    var panel = panelFor(num) ? num : tabs[0].getAttribute("data-section");
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-section") === String(panel);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      if (on && opts.focusTab) t.focus();
      if (on && t.scrollIntoView && tabsBar.scrollWidth > tabsBar.clientWidth) {
        t.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    panels.forEach(function (p) {
      p.hidden = p.getAttribute("data-section") !== String(panel);
    });
    if (!opts.keepHash) setHash("um-s" + panel);
    if (!opts.noScroll) tabsBar.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function setHash(id) {
    if (history.replaceState) history.replaceState(null, "", "#" + id);
  }

  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () {
      exitSearch();
      show(t.getAttribute("data-section"), { noScroll: true });
    });
    t.addEventListener("keydown", function (e) {
      var j = null;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      if (j !== null) {
        e.preventDefault();
        show(tabs[j].getAttribute("data-section"), { focusTab: true, noScroll: true });
      }
    });
  });

  /* Previous / next buttons at the bottom of each section */
  panels.forEach(function (p, i) {
    var pager = p.querySelector(".um-pager");
    if (!pager) return;
    function btn(target, cls, text) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = text;
      b.addEventListener("click", function () { show(target.getAttribute("data-section")); });
      pager.appendChild(b);
    }
    if (i > 0) btn(panels[i - 1], "um-prev", "← " + panels[i - 1].getAttribute("data-title"));
    if (i < panels.length - 1) btn(panels[i + 1], "um-next", panels[i + 1].getAttribute("data-title") + " →");
  });

  /* Jump to an element anywhere in the manual (opens its section first) */
  function jumpTo(el) {
    var panel = el.closest(".um-panel");
    if (!panel) return;
    show(panel.getAttribute("data-section"), { keepHash: true, noScroll: true });
    if (el.id) setHash(el.id); else setHash(panel.id);
    requestAnimationFrame(function () {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.remove("um-flash");
      void el.offsetWidth;
      el.classList.add("um-flash");
    });
  }

  /* ---------- Links to "Section 2.3" etc. inside the text ---------- */
  function linkSectionRefs() {
    var re = /\bSection (\d)(?:\.(\d))?\b/g;
    panels.forEach(function (panel) {
      var walker = document.createTreeWalker(panel.querySelector(".um-body"), NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        if (node.parentNode.closest("a, .um-math, h3")) return;
        var text = node.nodeValue;
        if (!re.test(text)) return;
        re.lastIndex = 0;
        var frag = document.createDocumentFragment();
        var last = 0, m;
        while ((m = re.exec(text))) {
          var target = m[2] ? "um-" + m[1] + "-" + m[2] : "um-s" + m[1];
          if (!document.getElementById(target)) continue;
          frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          var a = document.createElement("a");
          a.href = "#" + target;
          a.setAttribute("data-um-jump", target);
          a.textContent = m[0];
          frag.appendChild(a);
          last = m.index + m[0].length;
        }
        if (last === 0) return;
        frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-um-jump]");
    if (!a) return;
    var el = document.getElementById(a.getAttribute("data-um-jump"));
    if (!el) return;
    e.preventDefault();
    exitSearch();
    if (el.classList.contains("um-panel")) show(el.getAttribute("data-section"));
    else jumpTo(el);
  });

  /* ---------- Search ---------- */
  var index = [];
  function buildIndex() {
    panels.forEach(function (panel) {
      var title = panel.getAttribute("data-title");
      var sub = title;
      panel.querySelectorAll(".um-body h3, .um-body p, .um-body li, .um-body tr, .um-math").forEach(function (el) {
        if (el.tagName === "H3") { sub = el.textContent.trim(); }
        if (el.tagName === "P" && el.closest("li, td, th")) return; // indexed via its parent
        if (el.tagName === "LI" && el.querySelector("li")) return;  // nested lists: index the inner items
        var text = el.classList.contains("um-math")
          ? (el.getAttribute("data-tex") || "")
          : el.textContent.replace(/\s+/g, " ").trim();
        if (!text) return;
        index.push({ el: el, text: text, lower: text.toLowerCase(), where: title === sub ? title : title + " › " + sub });
      });
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function snippet(text, words) {
    var lower = text.toLowerCase();
    var first = lower.indexOf(words[0]);
    var start = Math.max(0, first - 70);
    var end = Math.min(text.length, start + 240);
    var s = (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
    var out = escapeHtml(s);
    words.forEach(function (w) {
      out = out.replace(new RegExp("(" + escapeRe(escapeHtml(w)) + ")", "gi"), "<mark>$1</mark>");
    });
    return out;
  }

  function search(q) {
    var words = q.toLowerCase().split(/\s+/).filter(function (w) { return w.length > 0; });
    if (!words.length || q.trim().length < 2) { exitSearch(true); return; }
    var hits = index.filter(function (it) {
      return words.every(function (w) { return it.lower.indexOf(w) !== -1; });
    });
    clearBtn.hidden = false;
    results.innerHTML = "";
    if (!hits.length) {
      results.hidden = true;
      status.textContent = 'No results for "' + q.trim() + '". Try fewer or different words.';
      return;
    }
    status.textContent = hits.length + (hits.length === 1 ? " result" : " results") + ' for "' + q.trim() + '"';
    hits.slice(0, 60).forEach(function (it) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "um-result";
      b.innerHTML = '<span class="um-result-where">' + escapeHtml(it.where) + '</span>' +
        '<span class="um-result-text">' + snippet(it.text, words) + "</span>";
      b.addEventListener("click", function () { results.hidden = true; jumpTo(it.el); });
      results.appendChild(b);
    });
    if (hits.length > 60) {
      var more = document.createElement("p");
      more.className = "um-search-status";
      more.textContent = "Showing the first 60. Add another word to narrow the search.";
      results.appendChild(more);
    }
    results.hidden = false;
  }

  function exitSearch(keepText) {
    if (!keepText) input.value = "";
    results.hidden = true;
    results.innerHTML = "";
    status.textContent = "";
    clearBtn.hidden = !input.value;
  }

  var timer;
  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { search(input.value); }, 150);
  });
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") exitSearch();
    if (e.key === "Enter") {
      var first = results.querySelector(".um-result");
      if (first) first.click();
    }
  });
  clearBtn.addEventListener("click", function () { exitSearch(); input.focus(); });

  /* ---------- Mobile menu ---------- */
  var menuBtn = document.querySelector(".um-menu-btn");
  var mainNav = document.getElementById("um-mainnav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", function () {
      var open = mainNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* ---------- Start ---------- */
  renderMath();
  linkSectionRefs();
  buildIndex();

  function openFromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    var el = id && document.getElementById(id);
    if (el && el.classList.contains("um-panel")) show(el.getAttribute("data-section"), { noScroll: true });
    else if (el && el.closest(".um-panel")) jumpTo(el);
    else show(tabs[0].getAttribute("data-section"), { keepHash: true, noScroll: true });
  }
  openFromHash();
  window.addEventListener("hashchange", openFromHash);
})();
