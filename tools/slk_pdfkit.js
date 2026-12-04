/* Study Loop Kit — the macOS helper of `slk.py digest` and `make --pages` (tools/slk_pdf.py jxa()).
 * JavaScript for Automation, built into macOS: `osascript -l JavaScript slk_pdfkit.js <jobs.json>`.
 * Nothing to install; no window opens (offscreen bitmaps only). Prints one JSON array: one result per job.
 *
 * jobs.json = {"jobs": [job…]}, each job one of
 *   {"op": "info",   "pdf"}                                    -> {"ok", "pages"}
 *   {"op": "render", "pdf", "page" (from 0), "out", "long"}   -> {"ok", "w", "h"}   a page as a JPEG, long side px
 *   {"op": "scale",  "image", "out", "long"}                  -> {"ok", "w", "h"}   a picture made smaller (JPEG)
 *   {"op": "hash",   "image"}                                 -> {"ok", "hash", "w", "h"}  a 16 x 16 difference hash
 *   {"op": "sheet",  "out", "title", "cols", "cell_w", "cell_h",
 *    "cells": [{"label", "pdf", "page"} | {"label", "image"}]} -> {"ok", "w", "h"}   a contact sheet (JPEG): each
 *       picture fitted in its cell with a big page-number badge, the title on top
 */
ObjC.import("Foundation");
ObjC.import("AppKit");
ObjC.import("Quartz");

var DOCS = {}, OPEN = 0;

function end() {
  if (OPEN > 0) { $.NSGraphicsContext.restoreGraphicsState; OPEN--; }
}

function doc(path) {
  if (!DOCS[path]) {
    var d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path));
    if (!d || d.isNil()) throw new Error("PDFKit cannot open " + path);
    DOCS[path] = d;
  }
  return DOCS[path];
}

function canvas(w, h) {
  var rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  var ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  $.NSGraphicsContext.saveGraphicsState;
  OPEN++;
  $.NSGraphicsContext.setCurrentContext(ctx);
  ctx.imageInterpolation = $.NSImageInterpolationHigh;
  $.NSColor.whiteColor.setFill;
  $.NSBezierPath.bezierPathWithRect($.NSMakeRect(0, 0, w, h)).fill;
  return rep;
}

function save(rep, out, q) {
  end();
  var props = $.NSDictionary.dictionaryWithObjectForKey($.NSNumber.numberWithDouble(q || 0.82), $.NSImageCompressionFactor);
  var data = rep.representationUsingTypeProperties($.NSBitmapImageFileTypeJPEG, props);
  // NOT writeToFile:atomically:YES — that writes a temporary file in a system folder first, which an assistant's
  // sandbox (writes allowed in one folder only) refuses. A ".part" file next to the picture, then a rename in the
  // same folder: allowed wherever the picture itself is, and a half-written picture never has the final name.
  var part = out + ".part", fm = $.NSFileManager.defaultManager;
  if (!data.writeToFileAtomically(part, false)) throw new Error("cannot write " + out);
  if (fm.fileExistsAtPath(out)) fm.removeItemAtPathError(out, null);
  if (!fm.moveItemAtPathToPathError(part, out, null)) {
    fm.removeItemAtPathError(part, null);
    throw new Error("cannot write " + out);
  }
}

// a PDF page as an NSImage of about (w, h) points, its rotation applied
function pageImage(path, n, w, h) {
  var d = doc(path);
  if (n < 0 || n >= d.pageCount) throw new Error("no page " + (n + 1));
  return d.pageAtIndex(n).thumbnailOfSizeForBox($.NSMakeSize(w, h), $.kPDFDisplayBoxCropBox);
}

function pageAspect(path, n) {
  var pg = doc(path).pageAtIndex(n);
  var b = pg.boundsForBox($.kPDFDisplayBoxCropBox);
  var w = b.size.width, h = b.size.height;
  return (pg.rotation % 180) ? h / w : w / h;
}

function fileImage(path) {
  var img = $.NSImage.alloc.initWithContentsOfFile(path);
  if (!img || img.isNil()) throw new Error("cannot read " + path);
  return img;
}

function pixels(img) {
  var reps = img.representations;
  if (reps.count > 0) {
    var r = reps.objectAtIndex(0);
    if (r.pixelsWide > 0 && r.pixelsHigh > 0) return [r.pixelsWide, r.pixelsHigh];
  }
  return [img.size.width, img.size.height];
}

function drawFit(img, x, y, w, h, iw, ih) {
  var s = Math.min(w / iw, h / ih), dw = iw * s, dh = ih * s;
  img.drawInRectFromRectOperationFraction($.NSMakeRect(x + (w - dw) / 2, y + (h - dh) / 2, dw, dh), $.NSZeroRect,
    $.NSCompositingOperationSourceOver, 1.0);
}

function text(s, x, y, size, color, bold) {
  var font = bold ? $.NSFont.boldSystemFontOfSize(size) : $.NSFont.systemFontOfSize(size);
  var attrs = $.NSDictionary.dictionaryWithObjectsForKeys($([font, color]), $([$.NSFontAttributeName, $.NSForegroundColorAttributeName]));
  var ns = $.NSString.alloc.initWithUTF8String(String(s));
  var sz = ns.sizeWithAttributes(attrs);
  return { draw: function (px, py) { ns.drawAtPointWithAttributes($.NSMakePoint(px, py), attrs); }, w: sz.width, h: sz.height };
}

function rgb(r, g, b) { return $.NSColor.colorWithSRGBRedGreenBlueAlpha(r / 255, g / 255, b / 255, 1); }

function render(j) {
  var a = pageAspect(j.pdf, j.page), L = j.long || 1600;
  var w = Math.round(a >= 1 ? L : L * a), h = Math.round(a >= 1 ? L / a : L);
  var img = pageImage(j.pdf, j.page, w, h);
  var rep = canvas(w, h);
  drawFit(img, 0, 0, w, h, img.size.width, img.size.height);
  save(rep, j.out, 0.85);
  return { ok: true, w: w, h: h };
}

function scale(j) {
  var img = fileImage(j.image), px = pixels(img), L = j.long || 1600;
  var s = Math.min(1, L / Math.max(px[0], px[1]));
  var w = Math.max(1, Math.round(px[0] * s)), h = Math.max(1, Math.round(px[1] * s));
  var rep = canvas(w, h);
  img.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, w, h), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1.0);
  save(rep, j.out, 0.85);
  return { ok: true, w: w, h: h };
}

function hash(j) {
  var img = fileImage(j.image), px = pixels(img), W = 17, H = 16;
  var rep = canvas(W, H);
  img.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, W, H), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1.0);
  end();
  var lum = [];
  for (var y = 0; y < H; y++) {
    for (var x = 0; x < W; x++) {
      var c = rep.colorAtXY(x, y);
      lum.push(0.299 * c.redComponent + 0.587 * c.greenComponent + 0.114 * c.blueComponent);
    }
  }
  var bits = "", hex = "";
  for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W - 1; xx++) bits += lum[yy * W + xx] > lum[yy * W + xx + 1] ? "1" : "0";
  for (var k = 0; k < bits.length; k += 4) hex += parseInt(bits.substr(k, 4), 2).toString(16);
  return { ok: true, hash: hex, w: px[0], h: px[1] };
}

function sheet(j) {
  var cols = j.cols || 5, cw = j.cell_w || 300, ch = j.cell_h || 400, n = j.cells.length;
  var rows = Math.max(1, Math.ceil(n / cols)), top = 56, pad = 8;
  var W = cols * cw, H = top + rows * ch;
  var rep = canvas(W, H);
  var t = text(j.title || "", 0, 0, 26, rgb(30, 30, 30), true);
  t.draw(16, H - top + (top - t.h) / 2);
  var notes = [];
  for (var i = 0; i < n; i++) {
    var c = j.cells[i], col = i % cols, row = Math.floor(i / cols);
    var x = col * cw, y = H - top - (row + 1) * ch;
    $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.85, 0.85, 0.85, 1).setStroke;
    $.NSBezierPath.strokeRect($.NSMakeRect(x + 0.5, y + 0.5, cw - 1, ch - 1));
    try {
      if (c.pdf !== undefined && c.pdf !== null) {
        var a = pageAspect(c.pdf, c.page), bw = cw - 2 * pad, bh = ch - 2 * pad;
        var tw = a >= bw / bh ? bw : bh * a, th = a >= bw / bh ? bw / a : bh;
        var img = pageImage(c.pdf, c.page, tw * 2, th * 2);
        drawFit(img, x + pad, y + pad, bw, bh, img.size.width, img.size.height);
      } else {
        var im = fileImage(c.image);
        drawFit(im, x + pad, y + pad, cw - 2 * pad, ch - 2 * pad, im.size.width, im.size.height);
      }
    } catch (e) {
      notes.push(String(c.label) + ": " + String(e.message || e));
      var m = text("?", 0, 0, 60, rgb(160, 160, 160), true);
      m.draw(x + (cw - m.w) / 2, y + (ch - m.h) / 2);
    }
    // the page number: white on a dark badge, top-left, big enough to read on a small sheet
    var lab = text(String(c.label), 0, 0, 34, $.NSColor.whiteColor, true);
    var bwid = Math.max(54, lab.w + 22), bht = lab.h + 8;
    rgb(20, 20, 20).setFill;
    $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(x + 6, y + ch - bht - 6, bwid, bht), 9, 9).fill;
    lab.draw(x + 6 + (bwid - lab.w) / 2, y + ch - bht - 6 + 4);
  }
  save(rep, j.out, 0.8);
  return { ok: true, w: W, h: H, notes: notes };
}

var OPS = {
  info: function (j) { return { ok: true, pages: doc(j.pdf).pageCount }; },
  render: render, scale: scale, hash: hash, sheet: sheet
};

function run(argv) {
  var raw = $.NSString.stringWithContentsOfFileEncodingError(argv[0], $.NSUTF8StringEncoding, null).js;
  var jobs = JSON.parse(raw).jobs || [];
  var out = [];
  for (var i = 0; i < jobs.length; i++) {
    var j = jobs[i];
    try {
      var f = OPS[j.op];
      out.push(f ? f(j) : { ok: false, note: "unknown op " + j.op });
    } catch (e) {
      end();
      out.push({ ok: false, note: String(e.message || e) });
    }
  }
  return JSON.stringify(out);
}
