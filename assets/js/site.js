/* ==========================================================================
   LAB WEBSITE — BEHAVIOUR
   Reads the content files in /data (people, publications, news, photos,
   settings), draws the lists, and runs the mobile menu, the photo viewer and
   the scroll animations.

   The content files are edited on the admin page (/admin/). You normally do
   not need to edit this file.
   ========================================================================== */
(function () {
  "use strict";

  /* Address of the site's top folder, worked out from this script's own
     address, so the site works at a domain root and inside a subfolder
     (e.g. https://name.github.io/repository/). */
  var BASE = (function () {
    var src = (document.currentScript && document.currentScript.src) || "";
    var cut = src.lastIndexOf("/assets/js/");
    return cut >= 0 ? src.slice(0, cut + 1) : "";
  })();

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- helpers ---------------------------------------------------- */
  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  /* Escapes text but keeps a few harmless inline tags (<i>, <sub>, <sup> ...). */
  function rich(v) { return esc(v).replace(/&lt;(\/?)(i|em|b|strong|sub|sup)&gt;/g, "<$1$2>"); }
  function href(v) { v = String(v == null ? "" : v).trim(); return /^javascript:/i.test(v) ? "" : v; }
  function list(v) { return Array.isArray(v) ? v.filter(function (x) { return x != null && x !== ""; }) : []; }

  /* Turns an image path from a content file into a full address. The admin
     page stores paths such as "/assets/img/people/name.webp". */
  function asset(path) {
    path = String(path == null ? "" : path).trim();
    if (!path || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path)) return path;
    return BASE + path.replace(/^\/+/, "");
  }

  var cache = {};
  function load(name) {
    if (!cache[name]) {
      cache[name] = fetch(BASE + "data/" + name + ".json", { cache: "no-cache" }).then(function (res) {
        if (!res.ok) throw new Error("data/" + name + ".json could not be loaded (" + res.status + ")");
        return res.json();
      });
    }
    return cache[name];
  }
  /* Shows a short message in place of a list that failed to load. */
  function failed(boxes) {
    return function (err) {
      if (window.console) console.error("[lab site]", err);
      var text = location.protocol === "file:"
        ? "This list appears when the site is opened through a web address (the preview or the published site), not as a file from the computer."
        : "This list could not be loaded. Please try again in a moment.";
      [].concat(boxes).forEach(function (box) { if (box) box.innerHTML = '<p class="notice">' + text + "</p>"; });
    };
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parseDate(v) {
    var m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(String(v == null ? "" : v).trim());
    return m ? { y: +m[1], m: +(m[2] || 0), d: +(m[3] || 0) } : null;
  }
  function dateKey(v) { var d = parseDate(v); return d ? d.y * 10000 + d.m * 100 + d.d : 0; }
  function yearOf(v) { var d = parseDate(v); return d ? d.y : ""; }
  function monthName(d) { return MONTHS[d.m - 1] || ""; }
  function shortDate(v) {            /* "May 8" */
    var d = parseDate(v); if (!d) return String(v || "");
    return d.m ? monthName(d) + (d.d ? " " + d.d : "") : String(d.y);
  }
  function longDate(v) {             /* "May 08 · 2026" */
    var d = parseDate(v); if (!d) return String(v || "");
    return d.m ? monthName(d) + (d.d ? " " + pad(d.d) : "") + " · " + d.y : String(d.y);
  }
  function isoDate(v) {
    var d = parseDate(v); if (!d) return "";
    return d.y + (d.m ? "-" + pad(d.m) + (d.d ? "-" + pad(d.d) : "") : "");
  }
  function newestFirst(a, b) { return dateKey(b.date) - dateKey(a.date); }
  function byYear(a, b) { return (+b.year || 0) - (+a.year || 0); }
  function groupByYear(items, getYear) {
    var map = {}, years = [];
    items.forEach(function (it) {
      var y = getYear(it) || "Undated";
      if (!map[y]) { map[y] = []; years.push(y); }
      map[y].push(it);
    });
    years.sort(function (a, b) { return (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0); });
    return years.map(function (y) { return { year: y, items: map[y] }; });
  }
  function extLink(url, inner, cls) {
    return '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + esc(url) + '" target="_blank" rel="noopener">' + inner + "</a>";
  }

  /* ---------- navigation ------------------------------------------------- */
  function initNav() {
    var toggle = $(".nav-toggle"), nav = $("#site-nav");
    if (!toggle || !nav) return;
    function set(open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    toggle.addEventListener("click", function () { set(!nav.classList.contains("is-open")); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); }
    });
    window.addEventListener("resize", function () { if (window.innerWidth > 860) set(false); });
  }

  /* ---------- home page -------------------------------------------------- */
  function renderHome() {
    var pubBox = $("[data-home-publications]");
    if (pubBox) {
      load("publications").then(function (data) {
        var limit = +pubBox.getAttribute("data-limit") || 3;
        var picks = list(data).filter(function (p) { return p.selected; }).sort(byYear).slice(0, limit);
        pubBox.innerHTML = picks.map(function (p) {
          var url = href(p.url);
          var inner = "<h3>" + rich(p.title) + '</h3><span class="meta">' + esc(p.journal) + " · " + esc(p.year) + "</span>" +
            '<span class="arrow" aria-hidden="true">' + (url ? "↗" : "") + "</span>";
          return url ? extLink(url, inner, "pub-row") : '<div class="pub-row">' + inner + "</div>";
        }).join("") || '<p class="empty">Publications will be listed here.</p>';
      }).catch(failed(pubBox));
    }

    var newsBox = $("[data-home-news]");
    if (newsBox) {
      load("news").then(function (data) {
        var latest = list(data).slice().sort(newestFirst).slice(0, 3);
        newsBox.innerHTML = latest.map(function (n) {
          return '<article class="news-item"><time datetime="' + esc(isoDate(n.date)) + '">' + esc(longDate(n.date)) + "</time>" +
            (n.title ? "<h3>" + esc(n.title) + "</h3>" : "") + "<p>" + rich(n.text) + "</p></article>";
        }).join("") || '<p class="empty">News will be posted here.</p>';
      }).catch(failed(newsBox));
    }
  }

  /* ---------- people ----------------------------------------------------- */
  function initials(name) {
    var parts = String(name || "").split(",")[0].trim().split(/\s+/);
    return ((parts[0] || "").charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
  }
  function avatar(person) {
    var plain = String(person.name || "").split(",")[0];
    return person.photo
      ? '<div class="avatar"><img src="' + esc(asset(person.photo)) + '" alt="Portrait of ' + esc(plain) + '" loading="lazy"></div>'
      : '<div class="avatar avatar--empty" aria-hidden="true"><span class="initials">' + esc(initials(person.name)) + '</span><span class="avatar-note">Photo</span></div>';
  }
  function hideGroup(el) { var g = el.closest("[data-group]"); if (g) g.hidden = true; }

  function renderPeople() {
    var piBox = $("[data-pi]"), grid = $("[data-members]"), alumniBox = $("[data-alumni]");

    if (piBox) {
      load("pi").then(function (pi) {
        if (!pi || !pi.name) { hideGroup(piBox); return; }
        var links = list(pi.links).filter(function (l) { return l && href(l.url); })
          .map(function (l) { return extLink(href(l.url), esc(l.label || l.url), "link-arrow link-ext"); }).join("");
        piBox.innerHTML = avatar(pi) +
          '<div class="pi-body"><span class="eyebrow">' + esc(pi.role || "Principal Investigator") + "</span>" +
          "<h3>" + esc(pi.name) + "</h3>" +
          (pi.nameLocal ? '<p class="pi-local" lang="ko">' + esc(pi.nameLocal) + "</p>" : "") +
          (pi.title ? '<p class="pi-title">' + esc(pi.title) + "</p>" : "") +
          (pi.interests ? '<p class="pi-interests">' + esc(pi.interests) + "</p>" : "") +
          (pi.bio ? '<p class="pi-bio">' + rich(pi.bio) + "</p>" : "") +
          (links || pi.email ? '<div class="pi-links">' + links +
            (pi.email ? '<a class="pi-email" href="mailto:' + esc(pi.email) + '">' + esc(pi.email) + "</a>" : "") + "</div>" : "") +
          "</div>";
      }).catch(failed(piBox));
    }

    if (grid) {
      load("members").then(function (data) {
        var members = list(data);
        if (!members.length) { hideGroup(grid); return; }
        grid.innerHTML = members.map(function (m) {
          var extra = (m.link && href(m.link) ? extLink(href(m.link), "Profile ↗") : "") +
            (m.email ? '<a href="mailto:' + esc(m.email) + '">Email</a>' : "");
          return '<article class="member">' + avatar(m) +
            '<p class="role">' + esc(m.role) + "</p><h3>" + esc(m.name) + "</h3>" +
            (m.nameLocal ? '<p class="member-local" lang="ko">' + esc(m.nameLocal) + "</p>" : "") +
            (extra ? '<p class="member-links">' + extra + "</p>" : "") + "</article>";
        }).join("");
      }).catch(failed(grid));
    }

    if (alumniBox) {
      load("alumni").then(function (data) {
        var alumni = list(data);
        if (!alumni.length) { hideGroup(alumniBox); return; }
        alumniBox.innerHTML = alumni.map(function (a) {
          return "<li><span>" + esc(a.name) + "</span>" + (a.note ? '<span class="alumni-note">' + esc(a.note) + "</span>" : "") + "</li>";
        }).join("");
      }).catch(failed(alumniBox));
    }
  }

  /* ---------- publications ----------------------------------------------- */
  function journalHtml(p) {
    return '<span class="journal">' + esc(p.journal) + (p.note ? '<i class="pub-note">' + esc(p.note) + "</i>" : "") + "</span>";
  }

  function renderPublications() {
    var selBox = $("[data-pub-selected]"), allBox = $("[data-pub-all]");
    if (!selBox && !allBox) return;

    /* the names to show in bold come from the site settings; the list still works without them */
    var settings = load("settings").catch(function () { return {}; });

    Promise.all([load("publications"), settings]).then(function (res) {
      var pubs = list(res[0]).slice().sort(byYear);
      var bold = list(res[1] && res[1].highlightAuthors);

      function authorsHtml(text) {
        var html = esc(text);
        bold.forEach(function (name) { html = html.split(esc(name)).join("<strong>" + esc(name) + "</strong>"); });
        return html;
      }
      function pubItem(p) {
        var url = href(p.url);
        return '<li class="pub">' + journalHtml(p) +
          "<h4>" + (url ? extLink(url, rich(p.title)) : rich(p.title)) + "</h4>" +
          (p.authors ? '<p class="authors">' + authorsHtml(p.authors) + "</p>" : "") + "</li>";
      }

      if (selBox) {
        var picks = pubs.filter(function (p) { return p.selected; });
        if (!picks.length) hideGroup(selBox);
        selBox.innerHTML = picks.map(function (p) {
          var url = href(p.url);
          var inner = journalHtml(p) + "<h3>" + rich(p.title) + '</h3><span class="meta">' + esc(p.year) + (url ? " · Read the paper ↗" : "") + "</span>";
          return url ? extLink(url, inner, "pub-card") : '<div class="pub-card">' + inner + "</div>";
        }).join("");
      }

      if (allBox) {
        var input = $("[data-pub-search]"), count = $("[data-pub-count]");
        var draw = function (query) {
          var q = String(query || "").trim().toLowerCase();
          var found = !q ? pubs : pubs.filter(function (p) {
            return [p.title, p.authors, p.journal, p.year, p.note].join(" ").toLowerCase().indexOf(q) !== -1;
          });
          allBox.innerHTML = found.length
            ? groupByYear(found, function (p) { return p.year; }).map(function (g) {
                return '<section class="year-block"><h3 class="year">' + esc(g.year) + '</h3><ul class="pub-items">' + g.items.map(pubItem).join("") + "</ul></section>";
              }).join("")
            : '<p class="empty">No publications match “' + esc(query) + "”.</p>";
          if (count) count.textContent = found.length + (found.length === 1 ? " publication" : " publications");
        };
        draw(input ? input.value : "");
        if (input) input.addEventListener("input", function () { draw(input.value); });
      }
    }).catch(failed([selBox, allBox]));
  }

  /* ---------- news ------------------------------------------------------- */
  function renderNews() {
    var box = $("[data-news]");
    if (!box) return;
    load("news").then(function (data) {
      var news = list(data).slice().sort(newestFirst);
      box.innerHTML = groupByYear(news, function (n) { return yearOf(n.date); }).map(function (g) {
        return '<section class="year-block"><h2 class="year">' + esc(g.year) + '</h2><ul class="news-rows">' +
          g.items.map(function (n) {
            return '<li class="news-row"><time datetime="' + esc(isoDate(n.date)) + '">' + esc(shortDate(n.date)) + "</time><p>" + rich(n.text || n.title) + "</p></li>";
          }).join("") + "</ul></section>";
      }).join("") || '<p class="empty">News will be posted here.</p>';
    }).catch(failed(box));
  }

  /* ---------- photos ----------------------------------------------------- */
  var CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.4"/></svg>';

  function albumCard(a) {
    var images = list(a.images).map(asset);
    var frame = images.length
      ? '<button class="photo-frame" type="button" data-zoom aria-label="Open photo: ' + esc(a.title) + '"><img src="' + esc(images[0]) + '" alt="' + esc(a.title) + '" loading="lazy"></button>'
      : '<div class="photo-frame photo-frame--empty" aria-hidden="true">' + CAMERA + "<span>Photo coming soon</span></div>";
    var nav = images.length > 1
      ? '<div class="photo-nav"><button type="button" data-step="-1" aria-label="Previous photo">←</button><span data-count>1 / ' + images.length +
        '</span><button type="button" data-step="1" aria-label="Next photo">→</button></div>'
      : "";
    return '<article class="photo-card" data-index="0" data-images="' + esc(JSON.stringify(images)) + '">' + frame + nav +
      '<div class="photo-body"><time datetime="' + esc(isoDate(a.date)) + '">' + esc(a.dateLabel || longDate(a.date)) + "</time><h3>" + esc(a.title) + "</h3></div></article>";
  }

  function renderPhotos() {
    var box = $("[data-photos]");
    if (!box) return;

    load("photos").then(function (data) {
      var albums = list(data).slice().sort(newestFirst);
      box.innerHTML = groupByYear(albums, function (a) { return yearOf(a.date); }).map(function (g) {
        return '<section class="year-block year-block--stack"><h2 class="year">' + esc(g.year) + '</h2><div class="photo-grid">' + g.items.map(albumCard).join("") + "</div></section>";
      }).join("") || '<p class="empty">Photos will be posted here.</p>';
    }).catch(failed(box));

    box.addEventListener("click", function (e) {
      var card = e.target.closest(".photo-card");
      if (!card) return;
      var images = JSON.parse(card.getAttribute("data-images") || "[]");
      var index = +card.getAttribute("data-index") || 0;
      var step = e.target.closest("[data-step]");
      if (step && images.length) {
        index = (index + (+step.getAttribute("data-step")) + images.length) % images.length;
        card.setAttribute("data-index", index);
        $("img", card).src = images[index];
        var counter = $("[data-count]", card);
        if (counter) counter.textContent = (index + 1) + " / " + images.length;
      } else if (e.target.closest("[data-zoom]") && images.length) {
        openViewer(images, index, $("h3", card).textContent);
      }
    });
  }

  /* ---------- photo viewer (lightbox) ------------------------------------ */
  var viewer = null, view = { images: [], index: 0, title: "" };

  function paintViewer(i) {
    var n = view.images.length;
    if (!n) return;
    view.index = (i + n) % n;
    var img = $("img", viewer);
    img.src = view.images[view.index];
    img.alt = view.title;
    $("figcaption", viewer).textContent = view.title + (n > 1 ? "  ·  " + (view.index + 1) + " / " + n : "");
    viewer.classList.toggle("is-single", n < 2);
  }
  function closeViewer() { if (typeof viewer.close === "function") viewer.close(); else viewer.removeAttribute("open"); }
  function openViewer(images, i, title) {
    if (!viewer) {
      viewer = document.createElement("dialog");
      viewer.className = "viewer";
      viewer.setAttribute("aria-label", "Photo viewer");
      viewer.innerHTML =
        '<button class="viewer-arrow" type="button" data-move="-1" aria-label="Previous photo">←</button>' +
        '<figure><img alt=""><figcaption></figcaption></figure>' +
        '<button class="viewer-arrow" type="button" data-move="1" aria-label="Next photo">→</button>' +
        '<button class="viewer-close" type="button" aria-label="Close">×</button>';
      document.body.appendChild(viewer);
      viewer.addEventListener("click", function (e) {
        var move = e.target.closest("[data-move]");
        if (move) paintViewer(view.index + (+move.getAttribute("data-move")));
        else if (e.target === viewer || e.target.closest(".viewer-close")) closeViewer();
      });
      viewer.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") paintViewer(view.index - 1);
        if (e.key === "ArrowRight") paintViewer(view.index + 1);
      });
    }
    view.images = images; view.title = title || "";
    paintViewer(i || 0);
    if (typeof viewer.showModal === "function") viewer.showModal(); else viewer.setAttribute("open", "");
  }

  /* ---------- contact e-mail (Join us page) ------------------------------ */
  function renderContact() {
    var links = $$("[data-contact-email]");
    if (!links.length) return;
    load("settings").then(function (settings) {
      var email = String((settings && settings.contactEmail) || "").trim();
      if (!email) return;
      links.forEach(function (a) { a.href = "mailto:" + email; a.textContent = email; });
    }).catch(function (err) { if (window.console) console.error("[lab site]", err); });
  }

  /* ---------- scroll reveal ---------------------------------------------- */
  function initReveal() {
    var items = $$(".reveal");
    if (!items.length || !("IntersectionObserver" in window)) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.remove("reveal-pending"); io.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 });
    var fold = window.innerHeight * 0.94;
    items.forEach(function (el) {
      /* only hide what is still below the fold, so nothing visible ever flickers */
      if (el.getBoundingClientRect().top > fold) { el.classList.add("reveal-pending"); io.observe(el); }
    });
  }

  /* ---------- start ------------------------------------------------------ */
  function safely(fn) { try { fn(); } catch (err) { if (window.console) console.error("[lab site]", err); } }

  function start() {
    safely(initNav);
    $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
    [renderHome, renderPeople, renderPublications, renderNews, renderPhotos, renderContact, initReveal].forEach(safely);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
