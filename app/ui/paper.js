/* Study Loop Kit — paper shell (contract §2, plan §4.3).
 *
 * SLK.paper.build(lesson, variants, opts) -> {lang, dir, digits, code, sheet: [html], adult: [html], total, problems}
 *   Pure strings (Node-testable). opts: {seed, code, g, assetUrl(path) -> url|null, recipe}. recipe "check" (the
 *   diagnostic test, Stage 9): a line under the title says what it is, no total "/ n" (it is not graded; the points
 *   next to each item stay for marking), and the parent's guide says there is no grade. The variants are any chosen
 *   subset (the app prints what SLK.scheduler.sheet picks); opts.code replaces the footer code "<lesson> · <seed>".
 * SLK.paper.points(variant) -> the item's points on the sheet (component paper.points, default 1)
 * SLK.paper.record(rows, variants, {recipe, lesson}) -> the sheet record for SLK.store.sheets.add (pure); an item
 *   keeps variant.response when the component set one (the marks then record it instead of the component's kind)
 *   sheet  = title block, then one block per item: number, points, the two tick boxes, the component's part.
 *   adult  = the short parent guide (Alone / With help) and the answer key (paper.key of each item).
 * SLK.paper.layout(el, built) -> Promise<pages>   DOM: lays the blocks into fixed A4 pages (210 x 297 mm), the
 *   sheet code and "page n / m" in every footer. A block that does not fit goes to a new page. A block taller than
 *   a whole page is split between its parts (sub-questions, rows, paragraphs), never inside a line; a list that
 *   goes on keeps its numbers. A part that still cannot fit is listed in built.problems ("too tall"), so nothing
 *   is cut silently. On screen the pages are scaled with a transform (SLK.paper.fit), which never changes line
 *   breaks, so the measured layout is the one shown and printed. Print with window.print().
 *   Pictures (item.media): opts.assetUrl(path) gives the address; without one, the picture's description (alt)
 *   is printed in a dashed frame instead, so the question still makes sense.
 * SLK.paper.css() -> the CSS of every bundled component (added to the page once by SLK.paper.injectCss).
 * SLK.paper.marks(host?) -> {foot} | null: the kit's brand mark on every A4 page (host = SLK.kit.brand(), the site
 *   of app/config.js; "" -> null, no mark): the host centred in the footer (.p-brand), like a footnote; nothing over
 *   the page's content (the owner's choice: no diagonal watermark). Pure strings.
 *
 * Every lesson text is escaped (SLK.kit.esc / show) before it is put in HTML; the blocks are then trusted HTML.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  function K() { return SLK.kit; }

  function ticks(ctx) {
    var k = K();
    return "<span class=\"tk\" aria-hidden=\"true\">" +
      "<span><i class=\"bx\"></i>" + k.esc(ctx.t("tick_read")) + "</span>" +
      "<span><i class=\"bx\"></i>" + k.esc(ctx.t("tick_oral")) + "</span></span>";
  }

  function bold(escaped) {
    return escaped.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  }

  function guide(ctx) {
    var k = K(), t1 = ctx.t("tick_read"), t2 = ctx.t("tick_oral");
    var lines = ctx.t("guide", { t1: t1, t2: t2 });
    if (!Array.isArray(lines)) lines = [String(lines)];
    return "<section class=\"p-guide\"><h2>" + k.esc(ctx.t("guide_title")) + "</h2><ol>" +
      lines.map(function (l) { return "<li>" + bold(k.esc(l)) + "</li>"; }).join("") + "</ol></section>";
  }

  function pointsOf(v) {
    var comp = SLK.components[v.type];
    var p = comp && comp.paper && typeof comp.paper.points === "function" ? comp.paper.points(v) : 1;
    return typeof p === "number" && isFinite(p) && p > 0 ? p : 1;
  }

  function media(v, ctx, opts) {
    if (!v.media || typeof v.media !== "object" || typeof v.media.image !== "string") return "";
    var k = K(), alt = typeof v.media.alt === "string" ? v.media.alt : "";
    var url = typeof opts.assetUrl === "function" ? opts.assetUrl(v.media.image) : null;
    // a crop box of the book's photo (contract §8.13) is drawn by SLK.kit.picture; else the whole picture as before
    if (url && Array.isArray(v.media.crop) && k.picture) return "<figure class=\"p-media p-media-crop\">" + k.picture(v.media, url, { maxH: "50mm" }) + "</figure>";
    if (url) return "<figure class=\"p-media\"><img src=\"" + k.esc(url) + "\" alt=\"" + k.show(alt, ctx) + "\"></figure>";
    if (!alt) return "";
    return "<figure class=\"p-media p-media-alt\"><figcaption>" + k.esc(ctx.t("picture")) + ": <span dir=\"auto\">" +
      k.show(alt, ctx) + "</span></figcaption></figure>";
  }

  // a reason the item cannot be printed with these pictures (component paper.missing), or null
  function unprintable(v, opts) {
    var comp = v && SLK.components[v.type];
    if (!comp || !comp.paper || typeof comp.paper.missing !== "function") return null;
    var k = K(), lesson = (opts && opts.lesson) || {};
    var ctx = k.ctx({ lang: lesson.lang, dir: lesson.dir, assetUrl: opts && opts.assetUrl });
    try { var m = comp.paper.missing(v, ctx); return typeof m === "string" && m ? m : null; } catch (e) { return null; }
  }

  function build(lesson, variants, opts) {
    opts = opts || {};
    var k = K();
    var base = k.ctx({ lang: lesson.lang, dir: lesson.dir, digits: lesson.digits, g: opts.g });
    var seed = opts.seed || "";
    var code = typeof opts.code === "string" && opts.code ? opts.code : (lesson.id || "lesson") + (seed ? " · " + seed : "");
    var out = { lang: base.lang, dir: base.dir, digits: base.digits, code: code, sheet: [], adult: [], total: 0, problems: [] };
    var keys = [], n = 0;

    variants.forEach(function (v) {
      // a display-only item (a callout, a diagram: read, never answered, contract §4) is never a question on a sheet
      if (k.display && k.display(v.type)) return;
      // an item its component cannot print here (a label picture missing on this device) is left out, points too
      var miss = unprintable(v, { assetUrl: opts.assetUrl, lesson: lesson });
      if (miss) { out.problems.push({ item: v.id, error: miss, missing: true }); return; }
      n++;
      var pts = pointsOf(v);
      var ctx = k.ctx({ lang: base.lang, dir: base.dir, digits: base.digits, g: opts.g, number: n, points: pts,
        assetUrl: opts.assetUrl });
      var comp = SLK.components[v.type], body, key;
      try {
        body = comp.paper.render(v, ctx);
        key = comp.paper.key(v, ctx);
      } catch (e) {
        out.problems.push({ item: v.id, error: String(e && e.message || e) });
        body = "<p class=\"p-fail\">" + k.esc(ctx.t("draw_fail")) + "</p>";
        key = "—";
      }
      out.total += pts;
      var num = k.digits(String(n), ctx);
      out.sheet.push("<section class=\"p-item\" data-item=\"" + k.esc(v.id) + "\">" +
        "<div class=\"p-ih\"><span class=\"p-num\">" + k.esc(num) + "</span>" +
        "<span class=\"p-pts\">(" + k.esc(k.digits(SLK.i18n.points(pts, base.lang), ctx)) + ")</span>" +
        ticks(ctx) + "</div>" + media(v, ctx, opts) + "<div class=\"p-body\">" + body + "</div></section>");
      keys.push("<div class=\"k-item\"><span class=\"p-num\">" + k.esc(num) + "</span><div class=\"k-body\">" + key + "</div></div>");
    });

    var diag = opts.recipe === "check";
    out.diag = diag;
    out.sheet.unshift("<header class=\"p-head\"><h1>" + k.show(lesson.title || "", base) + "</h1>" +
      (diag ? "<p class=\"p-diag\">" + k.esc(base.t("diag_sheet")) + "</p>" : "") +
      "<div class=\"p-line\"><span>" + k.esc(base.t("name_line")) + "</span>" +
      (diag ? "" : "<span class=\"p-total\">" + k.esc(k.digits(base.t("total", { n: out.total }), base)) + "</span>") + "</div></header>");
    out.adult.push(guide(base));
    if (diag) out.adult.push("<p class=\"p-diag-note\">" + k.esc(base.t("diag_note")) + "</p>");
    out.adult.push("<h2 class=\"k-title\">" + k.esc(base.t("key_title")) + "</h2>");
    out.adult = out.adult.concat(keys);
    return out;
  }

  // ------------------------------------------------------------------ DOM part

  function layout(el, built) {
    var doc = el.ownerDocument;
    el.textContent = "";
    el.className = "paper-pages";
    el.style.width = "";
    el.style.height = "";
    el.setAttribute("dir", built.dir);
    el.setAttribute("lang", built.lang);
    // the pages live in one sheet box; on screen it is scaled with a transform, which (unlike CSS zoom) never
    // changes line breaks, so what is measured here is what is shown and printed
    var sheet = doc.createElement("div");
    sheet.className = "paper-sheet";
    el.appendChild(sheet);
    var pages = [];
    var probStart = built.problems ? built.problems.length : 0;

    var tight = false;
    // the brand mark (SLK.paper.marks): the same footer on every page, outside the flow that is measured
    var mk = marks();
    function newPage(kind) {
      var page = doc.createElement("div");
      page.className = "page page-" + kind + (tight ? " p-tight" : "");
      var flow = doc.createElement("div");
      flow.className = "page-flow";
      var foot = doc.createElement("div");
      foot.className = "page-foot" + (mk ? " p-branded" : "");
      var code = doc.createElement("span");
      code.className = "p-code";
      code.appendChild(doc.createTextNode(SLK.i18n.t(built.lang, "sheet") + " "));
      var bdi = doc.createElement("bdi");
      bdi.setAttribute("dir", "ltr");
      bdi.textContent = built.code;
      code.appendChild(bdi);
      var num = doc.createElement("span");
      num.className = "p-pnum";
      num.setAttribute("dir", "ltr");
      foot.appendChild(code);
      if (mk) foot.insertAdjacentHTML("beforeend", mk.foot);
      foot.appendChild(num);
      page.appendChild(flow);
      page.appendChild(foot);
      sheet.appendChild(page);
      pages.push(num);
      return flow;
    }

    function over(flow) { return flow.scrollHeight > flow.clientHeight + 1; }

    function pour(blocks, kind) {
      var flow = newPage(kind);
      blocks.forEach(function (html) {
        var holder = doc.createElement("div");
        holder.className = "p-block";
        holder.innerHTML = html; // built from escaped text only (see build)
        flow.appendChild(holder);
        for (var guard = 0; guard < 200 && over(flow); guard++) {
          var alone = flow.children.length === 1;
          // a block that fits on an empty page moves there whole; only a taller one is split
          if (!alone && holder.offsetHeight <= flow.clientHeight) {
            flow.removeChild(holder);
            flow = newPage(kind);
            flow.appendChild(holder);
            continue;
          }
          var rest = split(holder, flow.getBoundingClientRect().bottom);
          if (rest) {
            flow = newPage(kind);
            flow.appendChild(rest);
            holder = rest;
          } else if (!alone) {
            flow.removeChild(holder);
            flow = newPage(kind);
            flow.appendChild(holder);
          } else {
            // a summary block names its skill (its head and first part share one block: the item is not the cause)
            var sk = holder.querySelector("[data-skill]"), item = sk ? null : holder.querySelector("[data-item]");
            if (built.problems) {
              built.problems.push(sk ? { item: null, skill: sk.getAttribute("data-skill"), error: "too tall for one page" }
                : { item: item ? item.getAttribute("data-item") : null, error: "too tall for one page" });
            }
            holder.classList.add("p-cut");
            break;
          }
        }
      });
    }

    // after pouring: a page whose content still runs past its foot (a part that could not move) is listed, so the
    // sheet never silently loses part of a question
    function audit() {
      Array.prototype.forEach.call(sheet.querySelectorAll(".page-flow"), function (flow) {
        if (!over(flow)) return;
        var last = flow.lastElementChild, it = last && last.querySelector("[data-item]");
        if (last && !last.classList.contains("p-cut")) {
          last.classList.add("p-cut");
          if (built.problems) built.problems.push({ item: it ? it.getAttribute("data-item") : null, error: "cut at the foot of a page" });
        }
      });
    }

    // the child's pages again with tighter spacing (.p-tight): kept only when that saves a page (a last page with one
    // question alone on it), so a sheet that already fits keeps its roomy look
    function retight(probStart) {
      var loose = pages.length;
      if (loose < 2) return;
      var oldPages = Array.prototype.slice.call(sheet.children), oldNums = pages.splice(0, pages.length);
      var oldProbs = built.problems ? built.problems.splice(probStart, built.problems.length) : [];
      oldPages.forEach(function (p) { sheet.removeChild(p); });
      tight = true;
      pour(built.sheet, "child");
      tight = false;
      if (pages.length < loose) return;
      Array.prototype.slice.call(sheet.children).forEach(function (p) { sheet.removeChild(p); });
      pages.splice(0, pages.length);
      oldNums.forEach(function (n) { pages.push(n); });
      oldPages.forEach(function (p) { sheet.appendChild(p); });
      if (built.problems) { built.problems.splice(probStart, built.problems.length); oldProbs.forEach(function (x) { built.problems.push(x); }); }
    }

    function run() {
      pour(built.sheet, "child");
      retight(probStart);
      pour(built.adult, "adult");
      audit();
      pages.forEach(function (num, i) {
        num.textContent = SLK.digits.show((i + 1) + " / " + pages.length, built.digits);
      });
      fit(el);
      return pages.length;
    }

    // the pictures are loaded before anything is measured: a picture that arrives after the pages are cut would push
    // the rest of its question past the page foot (a label picture, a media figure)
    var waits = [];
    var fonts = doc.fonts && doc.fonts.ready;
    if (fonts && typeof fonts.then === "function") waits.push(fonts);
    var Img = doc.defaultView && doc.defaultView.Image;
    if (Img) imagesOf(built.sheet.concat(built.adult)).forEach(function (src) {
      waits.push(new Promise(function (res) {
        var im = new Img();
        im.onload = im.onerror = function () { res(); };
        im.src = src;
        if (im.complete) res();
      }).then(function () { return null; }));
    });
    if (waits.length) {
      // never wait more than 2.5 s: the system fonts are a fine fallback, and a slow picture is checked by audit()
      var timeout = new Promise(function (res) { setTimeout(res, 2500); });
      return Promise.race([Promise.all(waits), timeout]).then(run, run);
    }
    return Promise.resolve(run());
  }

  // the addresses of the pictures in built HTML (attribute values are escaped by build: &amp; is the only entity)
  function imagesOf(blocks) {
    var out = [], re = /<img[^>]*\ssrc="([^"]+)"/g, m;
    blocks.forEach(function (html) {
      re.lastIndex = 0;
      while ((m = re.exec(String(html)))) {
        var u = m[1].replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
        if (out.indexOf(u) < 0) out.push(u);
      }
    });
    return out;
  }

  // ------------------------------------------------------------------ splitting a block that is taller than a page

  function kidsOf(node) {
    var out = [];
    for (var c = node.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) out.push(c);
    return out;
  }

  // Can the children of this node be cut between them? Only stacked block children: no running text, no row of
  // side-by-side boxes (flex row, grid), no inline children.
  function stacked(node, kids) {
    var win = node.ownerDocument.defaultView;
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && /\S/.test(c.nodeValue)) return false;
    }
    var cs = win.getComputedStyle(node);
    if (cs.display.indexOf("grid") >= 0) return false;
    if (cs.display.indexOf("flex") >= 0 && cs.flexDirection.indexOf("row") === 0) return false;
    for (var i = 0; i < kids.length; i++) {
      var d = win.getComputedStyle(kids[i]).display;
      if (d.indexOf("inline") === 0 || d === "contents" || d === "table-cell") return false;
    }
    return true;
  }

  function avoidBefore(n) {
    var cs = n.ownerDocument.defaultView.getComputedStyle(n);
    return cs.breakBefore === "avoid" || cs.breakBefore === "avoid-page" || cs.pageBreakBefore === "avoid";
  }

  function isHead(n) {
    return /^H[1-6]$/.test(n.tagName) || /(^|\s)(p-ih|p-media)(\s|$)/.test(n.className || "");
  }

  // space a node keeps below its last child (padding, border, margin), which a cut must leave room for
  function trail(n) {
    var cs = n.ownerDocument.defaultView.getComputedStyle(n);
    return (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.marginBottom) || 0);
  }

  // Where to cut `node` so that what stays ends above `limit`: a chain [{node, idx, cut}] from node down to the
  // level that is cut (cut: true, idx = first child that moves on), or null. It goes inside the child that
  // crosses the limit when part of that child fits, and never leaves only a heading (number, picture) behind.
  function findCut(node, limit, acc, depth) {
    if (depth > 16) return null;
    var kids = kidsOf(node);
    if (!kids.length || !stacked(node, kids)) return null;
    acc += trail(node);
    var lim = limit - acc, k = -1, i;
    for (i = 0; i < kids.length; i++) {
      var mb = parseFloat(node.ownerDocument.defaultView.getComputedStyle(kids[i]).marginBottom) || 0;
      if (kids[i].getBoundingClientRect().bottom + mb > lim + 0.5) { k = i; break; }
    }
    if (k < 0) return null;
    // a part marked "break-before: avoid" (a write-on line under its sentence) stays with the part before it
    while (k > 0 && avoidBefore(kids[k])) k--;
    var onlyHeads = true;
    for (i = 0; i < k; i++) if (!isHead(kids[i])) onlyHeads = false;
    var here = k > 0 && !onlyHeads;
    if (!here || kids[k].getBoundingClientRect().top < lim - 48) {
      var deeper = findCut(kids[k], limit, acc, depth + 1);
      if (deeper) return [{ node: node, idx: k, cut: false }].concat(deeper);
    }
    return here ? [{ node: node, idx: k, cut: true }] : null;
  }

  // Moves the parts of `holder` that end below `limit` (a page bottom, in px) into a copy of their parents and
  // returns that copy (the rest of the block), or null when no cut is possible above the limit.
  function split(holder, limit) {
    var chain = findCut(holder, limit, 0, 0);
    if (!chain) return null;
    var clones = chain.map(function (c) {
      var n = c.node, copy = n.cloneNode(false);
      copy.removeAttribute("id");
      if (n.tagName === "OL") {
        var before = 0, ks = kidsOf(n);
        for (var x = 0; x < c.idx; x++) if (ks[x].tagName === "LI") before++;
        copy.setAttribute("start", String((parseInt(n.getAttribute("start") || "1", 10) || 1) + before));
      }
      // the second half of a list entry cut in two does not repeat its number
      if (n.tagName === "LI") copy.style.listStyleType = "none";
      // a table goes on with the same column widths and its header row again
      if (n.tagName === "TABLE" && n.rows && n.rows.length) {
        var cg = n.ownerDocument.createElement("colgroup");
        Array.prototype.forEach.call(n.rows[0].cells, function (cell) {
          var col = n.ownerDocument.createElement("col");
          col.span = cell.colSpan || 1;
          col.style.width = (cell.getBoundingClientRect().width / (cell.colSpan || 1)) + "px";
          cg.appendChild(col);
        });
        copy.appendChild(cg);
        copy.style.tableLayout = "fixed";
        copy.style.width = n.getBoundingClientRect().width + "px";
        if (n.tHead && !(chain[1 + chain.indexOf(c)] && chain[1 + chain.indexOf(c)].node === n.tHead)) {
          copy.appendChild(n.tHead.cloneNode(true));
        }
      }
      return copy;
    });
    chain.forEach(function (c, d) {
      var ks = kidsOf(c.node);
      if (d < chain.length - 1) clones[d].appendChild(clones[d + 1]);
      for (var x = c.cut ? c.idx : c.idx + 1; x < ks.length; x++) clones[d].appendChild(ks[x]);
    });
    clones[0].classList.add("p-cont");
    return clones[0];
  }

  // On screen, scale the A4 pages to the window width with a transform (printing ignores it: see app.css). The
  // outer box takes the scaled size, so the page scrolls normally and nothing sticks out sideways.
  function fit(el) {
    var win = el.ownerDocument.defaultView, sheet = el.querySelector(".paper-sheet");
    if (!win || !sheet) return;
    var avail = Math.max(200, (win.innerWidth || 800) - 16);
    var pageW = 210 * 96 / 25.4;
    var pz = Math.min(1, avail / pageW);
    sheet.style.transform = pz < 1 ? "scale(" + pz + ")" : "";
    el.style.width = Math.ceil(pageW * pz) + "px";
    el.style.height = Math.ceil(sheet.offsetHeight * pz) + "px";
    el.setAttribute("data-scale", pz.toFixed(3));
  }

  // the kit's brand mark on paper: the host (escaped; SLK.kit.brand only gives letters, digits, dots and hyphens)
  function marks(host) {
    if (host === undefined) host = SLK.kit && SLK.kit.brand ? SLK.kit.brand() : "";
    if (typeof host !== "string" || !host) return null;
    var h = K().esc(host);
    return { foot: "<span class=\"p-brand\" dir=\"ltr\">" + h + "</span>" };
  }

  function css() {
    var out = [];
    Object.keys(SLK.components || {}).sort().forEach(function (name) {
      var c = SLK.components[name];
      if (c && typeof c.css === "string" && c.css) out.push("/* " + name + " */\n" + c.css);
    });
    return out.join("\n");
  }

  function injectCss(doc) {
    if (doc.getElementById("slk-component-css")) return;
    var st = doc.createElement("style");
    st.id = "slk-component-css";
    st.textContent = css();
    doc.head.appendChild(st);
  }

  // The record of a printed sheet, for SLK.store.sheets.add (the marking card reads it back, C1–C3). Pure.
  //   rows     the scheduler's sheet items ({lesson, item, seed, skill, type}), same order as variants
  //   variants the variants printed; max = the item's points on the sheet, so marks and the paper agree
  //   o        {recipe, lesson}
  function record(rows, variants, o) {
    o = o || {};
    return {
      recipe: o.recipe === "check" ? "check" : "review",
      lesson: o.lesson || null,
      // a display-only variant (a callout, a diagram) is never on a sheet (build skips it): nothing to record
      items: variants.map(function (v, k) { return { v: v, row: (rows && rows[k]) || {} }; }).filter(function (x) {
        return !(x.v && SLK.kit && SLK.kit.display && SLK.kit.display(x.v.type));
      }).map(function (x) {
        var v = x.v, row = x.row;
        var r = { lesson: row.lesson || o.lesson || null, item: v.id, skill: v.skill, type: v.type, max: pointsOf(v) };
        // a variant that knows its own answer kind (a cloze printed with its word box: "selected") keeps it on paper
        if (v.response === "selected" || v.response === "produced" || v.response === "action") r.response = v.response;
        // a variant that prints its own help (copy_text: the text to trace or copy) is not an alone answer on paper
        if (v.helped === true) r.support = "unknown";
        return r;
      })
    };
  }

  SLK.paper = { build: build, layout: layout, fit: fit, css: css, injectCss: injectCss, ticks: ticks, guide: guide,
    points: pointsOf, record: record, unprintable: unprintable, marks: marks };
})(typeof globalThis !== "undefined" ? globalThis : this);
