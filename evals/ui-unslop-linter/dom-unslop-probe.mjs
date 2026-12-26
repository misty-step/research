/**
 * dom-unslop-probe.mjs — Zero-dependency deterministic live-DOM, SVG, Surface & UX-Writing linter.
 *
 * Implements 18 deterministic checks distilled from Phaedrus's Dec 23-25 design captures:
 *  - @jaimintf (X:2136486360114659450): sidebar alignment, chart curve clamping, concentric radii,
 *    card baseline alignment, round-linecap arc gap compensation, QR 4-module quiet zone
 *  - @JTBeers / @gkurttech (X:2136110923098083595): zero layout shift (CLS + unreserved media +
 *    hover/active weight/padding jitter), no colored left borders, never nest modals, badges for
 *    exceptions only, full-row clickable, plain copy / no fluff
 *  - Pablo / Serval (Readwise 01majhdg94k2fd4gsfj7a3x8gd): double-edge border+shadow, surface/text
 *    & dark-mode border contrast collapse
 *  - @batukrskl (/ux-writing, X:2134670869678948489): vague buttons/links, generic/blaming errors,
 *    unnamed confirmations, dead empty states, terminology drift, Title Case drift, "please", "(s)"
 *  - Phaedrus standing rulings: zero newspaper broadsheet default, zero static icons inside particles
 */

export const RULE_META = Object.freeze({
  'layout/sidebar-column-alignment': { family: 'Geometry & Layout Shift', severity: 'warn', source: '@jaimintf #1' },
  'layout/card-row-baseline-drift': { family: 'Geometry & Layout Shift', severity: 'warn', source: '@jaimintf #5' },
  'layout/cls-layout-shift': { family: 'Geometry & Layout Shift', severity: 'error', source: '@JTBeers / @gkurttech #7' },
  'layout/nested-modal': { family: 'Geometry & Layout Shift', severity: 'error', source: '@gkurttech #3' },
  'layout/horizontal-overflow': { family: 'Geometry & Layout Shift', severity: 'error', source: 'Manaburn 390px/1440px parity' },
  'interaction/tiny-row-action-only': { family: 'Geometry & Layout Shift', severity: 'warn', source: '@gkurttech #8' },
  'surface/nested-radius-concentric': { family: 'Surface Engine & Anti-Slop', severity: 'warn', source: '@jaimintf #3' },
  'surface/double-edge-border-plus-shadow': { family: 'Surface Engine & Anti-Slop', severity: 'warn', source: 'Pablo / Serval' },
  'surface/contrast-and-edge-collapse': { family: 'Surface Engine & Anti-Slop', severity: 'error', source: 'Pablo / Serval' },
  'slop/colored-left-border': { family: 'Surface Engine & Anti-Slop', severity: 'error', source: '@gkurttech #1 & ruling' },
  'slop/badge-wall-non-exception': { family: 'Surface Engine & Anti-Slop', severity: 'warn', source: '@gkurttech #6' },
  'slop/newspaper-broadsheet': { family: 'Surface Engine & Anti-Slop', severity: 'error', source: 'Phaedrus ruling' },
  'slop/particle-static-icon': { family: 'Surface Engine & Anti-Slop', severity: 'error', source: 'Phaedrus ruling' },
  'viz/chart-curve-overshoot': { family: 'Data-Viz & SVG Math', severity: 'error', source: '@jaimintf #2' },
  'viz/round-linecap-gap-collapse': { family: 'Data-Viz & SVG Math', severity: 'error', source: '@jaimintf #7' },
  'viz/qr-quiet-zone': { family: 'Data-Viz & SVG Math', severity: 'error', source: '@jaimintf #9' },
  'ux/vague-or-fluff-copy': { family: 'Live UX-Writing Copy', severity: 'warn', source: '@batukrskl & @gkurttech #2/#4' },
  'ux/terminology-and-casing-drift': { family: 'Live UX-Writing Copy', severity: 'warn', source: '@batukrskl /ux-writing' },
});

/**
 * Self-contained browser evaluation script (serialized into Chrome Runtime.evaluate).
 * Returns { metrics, findings, summary }.
 */
export function buildBrowserAuditExpression() {
  function runDomUnslopAudit() {
    const findings = [];
    const seenKeys = new Set();

    function add(rule, severity, message, extra = {}) {
      const key = `${rule}|${extra.selector || ''}|${message.slice(0, 80)}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      findings.push({ rule, severity, message, ...extra });
    }

    function sel(el) {
      if (!el || el.nodeType !== 1) return 'document';
      const tag = el.tagName.toLowerCase();
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).filter((c) => c.length < 32).slice(0, 2).join('.')
        : '';
      return tag + id + cls;
    }

    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    }

    // --- Color parsing & WCAG contrast helpers ---
    function parseRgba(str) {
      if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
      const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)/i);
      if (!m) return null;
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a };
    }

    function blendOver(fg, bg) {
      const a = fg.a;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    }

    function relLum(c) {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    }

    function contrastRatio(c1, c2) {
      const l1 = relLum(c1), l2 = relLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function rgbToHsl(c) {
      const r = c.r / 255, g = c.g / 255, b = c.b / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const l = (max + min) / 2;
      if (max === min) return { h: 0, s: 0, l };
      const d = max - min;
      const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      let h = 0;
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
      return { h, s, l };
    }

    function resolveBg(el) {
      const chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseRgba(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0) {
          chain.push(c);
          if (c.a >= 0.995) break;
        }
        cur = cur.parentElement;
      }
      // Fallback canvas if chain didn't reach opaque
      const rootDark = matchMedia('(prefers-color-scheme: dark)').matches;
      let acc = rootDark ? { r: 14, g: 17, b: 21, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
      for (let i = chain.length - 1; i >= 0; i--) {
        acc = blendOver(chain[i], acc);
      }
      return acc;
    }

    function cluster1D(vals, tol = 2.5) {
      const sorted = [...vals].sort((a, b) => a - b);
      const clusters = [];
      for (const v of sorted) {
        const last = clusters[clusters.length - 1];
        if (!last || Math.abs(v - last.mean) > tol) {
          clusters.push({ mean: v, vals: [v] });
        } else {
          last.vals.push(v);
          last.mean = last.vals.reduce((a, b) => a + b, 0) / last.vals.length;
        }
      }
      return clusters;
    }

    // -------------------------------------------------------------------------
    // 1. layout/horizontal-overflow
    // -------------------------------------------------------------------------
    const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
    if (overflowPx > 1) {
      add('layout/horizontal-overflow', 'error',
        `Page overflows viewport horizontally by ${overflowPx}px (scrollWidth=${document.documentElement.scrollWidth}, innerWidth=${window.innerWidth}).`,
        { selector: 'html', overflowPx });
    }

    // -------------------------------------------------------------------------
    // 2. layout/cls-layout-shift (CLS + unreserved media + hover/active jitter)
    // -------------------------------------------------------------------------
    const clsData = window.__unslopCLS || { total: 0, entries: [] };
    if (clsData.total > 0.01) {
      add('layout/cls-layout-shift', clsData.total > 0.05 ? 'error' : 'warn',
        `Measured Cumulative Layout Shift (CLS) = ${clsData.total.toFixed(4)} across ${clsData.entries.length} shift(s).`,
        { selector: clsData.entries[0]?.sources?.[0] || 'document', cls: Number(clsData.total.toFixed(4)), entries: clsData.entries.slice(0, 4) });
    }
    const unreservedMedia = [];
    for (const img of document.querySelectorAll('img, video')) {
      if (!isVisible(img)) continue;
      const r = img.getBoundingClientRect();
      if (r.width < 48 || r.height < 48) continue;
      const hasAttr = img.hasAttribute('width') && img.hasAttribute('height');
      const cs = getComputedStyle(img);
      const hasAspect = cs.aspectRatio && cs.aspectRatio !== 'auto';
      // Check if parent constrains height via aspect-ratio or explicit non-auto box
      const parentCs = img.parentElement ? getComputedStyle(img.parentElement) : null;
      const parentAspect = parentCs && parentCs.aspectRatio && parentCs.aspectRatio !== 'auto';
      const isSvgData = (img.getAttribute('src') || '').startsWith('data:image/svg');
      if (!hasAttr && !hasAspect && !parentAspect && !isSvgData) {
        unreservedMedia.push(sel(img));
      }
    }
    if (unreservedMedia.length > 0) {
      add('layout/cls-layout-shift', 'warn',
        `${unreservedMedia.length} visible media element(s) lack width/height attributes or CSS aspect-ratio (layout-shift risk): ${unreservedMedia.slice(0, 3).join(', ')}.`,
        { selector: unreservedMedia[0], count: unreservedMedia.length });
    }
    // Check stylesheets for :hover/:active/.active mutating font-weight / border-width / padding
    const jitterSelectors = [];
    const STATE_RE = /(?::hover|:active|\.active\b|\.is-active\b|\[aria-selected\s*=\s*["']?true["']?\]|\[aria-current)/i;
    function scanCssRules(ruleList) {
      for (const r of ruleList || []) {
        if (r.cssRules) scanCssRules(r.cssRules);
        if (!r.selectorText || !r.style) continue;
        if (!STATE_RE.test(r.selectorText)) continue;
        const fw = r.style.getPropertyValue('font-weight');
        const bw = r.style.getPropertyValue('border-width') || r.style.getPropertyValue('border-left-width');
        if (fw && fw !== 'inherit' && !/tabular/i.test(fw)) {
          jitterSelectors.push(`${r.selectorText.trim().slice(0, 60)} { font-weight: ${fw} }`);
        } else if (bw && /\d/.test(bw) && parseFloat(bw) >= 2 && !/none/i.test(bw)) {
          jitterSelectors.push(`${r.selectorText.trim().slice(0, 60)} { border-width: ${bw} }`);
        }
      }
    }
    for (const sheet of document.styleSheets) {
      try { scanCssRules(sheet.cssRules); } catch {}
    }
    if (jitterSelectors.length > 0) {
      add('layout/cls-layout-shift', 'error',
        `Interactive state mutates font-weight/border-width causing horizontal jitter: ${jitterSelectors.slice(0, 2).join('; ')}.`,
        { selector: jitterSelectors[0], count: jitterSelectors.length });
    }

    // -------------------------------------------------------------------------
    // 3. layout/sidebar-column-alignment (@jaimintf #1)
    // -------------------------------------------------------------------------
    for (const nav of document.querySelectorAll('aside, [role="navigation"], .sidebar, nav')) {
      if (!isVisible(nav)) continue;
      const nr = nav.getBoundingClientRect();
      // Only vertical sidebars/nav panels (height >= 160, width <= 420)
      if (nr.height < 160 || nr.width > 420 || nr.width < 120) continue;
      const rows = [...nav.querySelectorAll('a, button, li, [role="treeitem"], .nav-item, .sidebar-item, .nav-group-title, h2, h3, h4')]
        .filter((el) => {
          if (!isVisible(el)) return false;
          // Avoid double-counting li when it wraps an a/button
          if (el.tagName === 'LI' && el.querySelector(':scope > a, :scope > button')) return false;
          const r = el.getBoundingClientRect();
          return r.height >= 16 && r.height <= 64 && r.width >= 40;
        });
      if (rows.length < 4) continue;
      const xPositions = [];
      const iconLefts = [];
      const labelLefts = [];
      for (const row of rows) {
        const icon = row.querySelector('svg, img, .icon, [data-icon]');
        if (icon && isVisible(icon)) {
          const ir = icon.getBoundingClientRect();
          iconLefts.push(ir.left - nr.left);
          xPositions.push(ir.left - nr.left);
        }
        // Find first non-empty text node bounding rect
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        let tn;
        while ((tn = walker.nextNode())) {
          if (!tn.textContent.trim()) continue;
          if (tn.parentElement?.closest('.count, .badge, [data-count]')) continue;
          const range = document.createRange();
          range.selectNodeContents(tn);
          const tr = range.getBoundingClientRect();
          if (tr.width > 2 && tr.height > 2) {
            labelLefts.push(tr.left - nr.left);
            xPositions.push(tr.left - nr.left);
            break;
          }
        }
      }
      const xClusters = cluster1D(xPositions, 2.5);
      const iconClusters = cluster1D(iconLefts, 2.5);
      const labelClusters = cluster1D(labelLefts, 2.5);
      if (xClusters.length > 3 || iconClusters.length > 1 || labelClusters.length > 2) {
        add('layout/sidebar-column-alignment', 'warn',
          `Sidebar uses ${xClusters.length} vertical alignment lines (icons: ${iconClusters.length} cols, labels: ${labelClusters.length} cols) instead of <= 3 clean columns.`,
          {
            selector: sel(nav),
            totalColumns: xClusters.length,
            iconColumns: iconClusters.map((c) => Math.round(c.mean)),
            labelColumns: labelClusters.map((c) => Math.round(c.mean)),
          });
      }
    }

    // -------------------------------------------------------------------------
    // 4. layout/card-row-baseline-drift (@jaimintf #5)
    // -------------------------------------------------------------------------
    const checkedGrids = new Set();
    for (const container of document.querySelectorAll('section, main, div, ul')) {
      if (!isVisible(container) || checkedGrids.has(container)) continue;
      const cs = getComputedStyle(container);
      if (!/grid|flex/.test(cs.display)) continue;
      const kids = [...container.children].filter((k) => {
        if (!isVisible(k)) return false;
        const r = k.getBoundingClientRect();
        return r.width >= 140 && r.height >= 100;
      });
      if (kids.length < 2) continue;
      checkedGrids.add(container);
      // Group children into horizontal visual rows by top coordinate (±6px)
      const visualRows = [];
      for (const k of kids) {
        const top = k.getBoundingClientRect().top;
        const row = visualRows.find((vr) => Math.abs(vr.top - top) <= 6);
        if (row) row.cards.push(k);
        else visualRows.push({ top, cards: [k] });
      }
      for (const vr of visualRows) {
        if (vr.cards.length < 2) continue;
        // Require homogeneous sibling cards (same tag, similar width) so sidebar+main layouts aren't misread as card rows
        const tags = new Set(vr.cards.map((c) => c.tagName));
        const widths = vr.cards.map((c) => c.getBoundingClientRect().width);
        if (tags.size > 1 || Math.max(...widths) / Math.min(...widths) > 1.35) continue;
        // Check alignment of trailing CTA buttons or price/metric elements across sibling cards
        for (const slot of [
          { name: 'price/metric', q: '[data-price], .price, .card-price, .card-metric' },
          { name: 'primary CTA', q: 'button, a.btn, a.cta, [role="button"]' },
        ]) {
          const tops = [];
          for (const card of vr.cards) {
            const matches = [...card.querySelectorAll(slot.q)].filter(isVisible);
            if (matches.length === 0) continue;
            const target = slot.name === 'primary CTA' ? matches[matches.length - 1] : matches[0];
            tops.push(target.getBoundingClientRect().top);
          }
          if (tops.length >= 2) {
            const spread = Math.max(...tops) - Math.min(...tops);
            if (spread > 5) {
              add('layout/card-row-baseline-drift', 'warn',
                `Horizontal row of ${vr.cards.length} cards has ${Math.round(spread)}px vertical baseline drift on ${slot.name} (reserve consistent title/body height).`,
                { selector: sel(container), slot: slot.name, spreadPx: Math.round(spread) });
              break;
            }
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 5. layout/nested-modal (@gkurttech #3)
    // -------------------------------------------------------------------------
    const openModals = [...document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]')]
      .filter((el) => isVisible(el));
    if (openModals.length > 1) {
      add('layout/nested-modal', 'error',
        `${openModals.length} simultaneous open modal dialogs detected (never nest modals).`,
        { selector: sel(openModals[1]), count: openModals.length });
    }
    for (const m of openModals) {
      if (m.querySelector('dialog[open], [role="dialog"], [aria-modal="true"], [data-opens-modal]')) {
        add('layout/nested-modal', 'error',
          `Modal ${sel(m)} contains a nested dialog or secondary modal launcher.`,
          { selector: sel(m) });
      }
    }

    // -------------------------------------------------------------------------
    // 6. interaction/tiny-row-action-only (@gkurttech #8)
    // -------------------------------------------------------------------------
    const rowGroups = [
      ...[...document.querySelectorAll('tbody')].map((tb) => ({ parent: tb, rows: [...tb.querySelectorAll(':scope > tr')] })),
      ...[...document.querySelectorAll('ul, ol, .list, [role="list"], .rows')].map((l) => ({ parent: l, rows: [...l.children] })),
    ];
    for (const grp of rowGroups) {
      if (!isVisible(grp.parent)) continue;
      const visRows = grp.rows.filter((r) => isVisible(r) && r.getBoundingClientRect().width >= 280 && r.getBoundingClientRect().height <= 96);
      if (visRows.length < 3) continue;
      let tinyOnlyCount = 0;
      let sampleAction = '';
      for (const row of visRows) {
        const cs = getComputedStyle(row);
        const rowClickable = cs.cursor === 'pointer' || row.hasAttribute('onclick') || row.getAttribute('role') === 'button' || row.tagName === 'A' || !!row.querySelector(':scope > a');
        if (rowClickable) continue;
        const actions = [...row.querySelectorAll('a, button')].filter(isVisible);
        if (actions.length === 1) {
          const ar = actions[0].getBoundingClientRect();
          const rr = row.getBoundingClientRect();
          const txt = actions[0].innerText.trim();
          if (ar.width <= 88 && ar.width < rr.width * 0.25 && /^(view|open|details|edit|inspect|more|see|go|→|›)$/i.test(txt)) {
            tinyOnlyCount++;
            sampleAction = txt;
          }
        }
      }
      if (tinyOnlyCount >= Math.ceil(visRows.length * 0.6)) {
        add('interaction/tiny-row-action-only', 'warn',
          `${tinyOnlyCount}/${visRows.length} rows are non-clickable and hide navigation behind a tiny "${sampleAction}" action link; make the full row clickable.`,
          { selector: sel(grp.parent), affectedRows: tinyOnlyCount, totalRows: visRows.length });
      }
    }

    // -------------------------------------------------------------------------
    // 7. surface/nested-radius-concentric (@jaimintf #3)
    // -------------------------------------------------------------------------
    for (const el of document.querySelectorAll('div, section, article, aside, figure, li, a')) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      const rOuter = parseFloat(cs.borderTopLeftRadius) || 0;
      if (rOuter < 8 || rOuter > 64) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 60) continue;
      // Check direct visible child with its own rounded box
      for (const child of el.children) {
        if (!isVisible(child)) continue;
        const ccs = getComputedStyle(child);
        const rInner = parseFloat(ccs.borderTopLeftRadius) || 0;
        if (rInner < 4 || rInner > 64) continue;
        const cr = child.getBoundingClientRect();
        if (cr.width < 60 || cr.height < 40) continue;
        const insetLeft = cr.left - rect.left;
        const insetTop = cr.top - rect.top;
        const inset = Math.min(insetLeft, insetTop);
        if (inset >= 4 && inset <= 36 && Math.abs(insetLeft - insetTop) <= 6) {
          const expectedMax = Math.max(2, rOuter - inset);
          if (rInner > expectedMax + 3) {
            add('surface/nested-radius-concentric', 'warn',
              `Non-concentric nested radius: outer ${Math.round(rOuter)}px with ${Math.round(inset)}px inset expects inner <= ${Math.round(expectedMax)}px, found ${Math.round(rInner)}px.`,
              { selector: sel(child), rOuter: Math.round(rOuter), inset: Math.round(inset), rInner: Math.round(rInner), expected: Math.round(expectedMax) });
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 8. surface/double-edge-border-plus-shadow (Pablo / Serval)
    // -------------------------------------------------------------------------
    for (const el of document.querySelectorAll('article, section, div, aside, dialog, li, a')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 48) continue;
      const cs = getComputedStyle(el);
      const bw = parseFloat(cs.borderTopWidth) || 0;
      const bc = parseRgba(cs.borderTopColor);
      const hasVisibleBorder = bw >= 1 && bc && bc.a >= 0.14;
      const bs = cs.boxShadow;
      if (!hasVisibleBorder || !bs || bs === 'none') continue;
      // Parse outer non-inset shadow layers; ignore pure 0 0 0 1px hairline ring shadows
      const layers = bs.split(/,(?![^(]*\))/).map((s) => s.trim());
      let hasDropShadow = false;
      for (const layer of layers) {
        if (/^inset\b/i.test(layer)) continue;
        const nums = layer.replace(/rgba?\([^)]*\)/g, '').match(/-?[\d.]+px/g);
        if (!nums || nums.length < 3) continue;
        const ox = Math.abs(parseFloat(nums[0]));
        const oy = Math.abs(parseFloat(nums[1]));
        const blur = parseFloat(nums[2]);
        if (blur >= 6 || oy >= 2 || ox >= 2) {
          hasDropShadow = true;
          break;
        }
      }
      if (hasDropShadow) {
        add('surface/double-edge-border-plus-shadow', 'warn',
          `Surface ${sel(el)} combines a ${bw}px border with a drop shadow, drawing the edge twice (choose either flat border or elevation shadow).`,
          { selector: sel(el), borderWidth: bw, boxShadow: bs.slice(0, 90) });
      }
    }

    // -------------------------------------------------------------------------
    // 9. surface/contrast-and-edge-collapse (Pablo / Serval)
    // -------------------------------------------------------------------------
    let contrastViolations = 0;
    const textEls = [...document.querySelectorAll('h1, h2, h3, h4, p, a, button, label, li, td, th, span, small')];
    for (const el of textEls) {
      if (contrastViolations >= 12) break;
      if (!isVisible(el)) continue;
      // Only check elements with direct non-whitespace text nodes
      let directText = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) directText += n.textContent;
      }
      directText = directText.trim();
      if (directText.length < 2) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) < 0.85) continue;
      const fg = parseRgba(cs.color);
      if (!fg) continue;
      const bg = resolveBg(el);
      const effFg = fg.a < 0.995 ? blendOver(fg, bg) : fg;
      const ratio = contrastRatio(effFg, bg);
      const fontSize = parseFloat(cs.fontSize) || 16;
      const fontWeight = parseInt(cs.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLarge ? 3.0 : 4.5;
      if (ratio < minRatio - 0.05) {
        contrastViolations++;
        add('surface/contrast-and-edge-collapse', 'error',
          `Text "${directText.slice(0, 32)}" contrast is ${ratio.toFixed(2)}:1 (needs >= ${minRatio}:1 for ${Math.round(fontSize)}px text).`,
          { selector: sel(el), ratio: Number(ratio.toFixed(2)), required: minRatio, text: directText.slice(0, 40) });
      }
    }
    // Check invisible dark/tinted borders on bordered cards/inputs
    let vanishedBorders = 0;
    for (const el of document.querySelectorAll('article, section, div, input, select, textarea, button, table')) {
      if (vanishedBorders >= 5) break;
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 80 || r.height < 28) continue;
      const cs = getComputedStyle(el);
      const bw = parseFloat(cs.borderTopWidth) || 0;
      if (bw < 1 || cs.borderTopStyle === 'none') continue;
      const bc = parseRgba(cs.borderTopColor);
      if (!bc || bc.a === 0) continue;
      const parentBg = el.parentElement ? resolveBg(el.parentElement) : resolveBg(document.body);
      const effBorder = bc.a < 0.995 ? blendOver(bc, parentBg) : bc;
      const borderContrast = contrastRatio(effBorder, parentBg);
      if (borderContrast < 1.08) {
        vanishedBorders++;
        add('surface/contrast-and-edge-collapse', 'warn',
          `Border on ${sel(el)} collapses into its backdrop (${borderContrast.toFixed(2)}:1 contrast; increase border OKLCH lightness step).`,
          { selector: sel(el), borderContrast: Number(borderContrast.toFixed(2)) });
      }
    }

    // -------------------------------------------------------------------------
    // 10. slop/colored-left-border (@gkurttech #1 & Phaedrus ruling)
    // -------------------------------------------------------------------------
    for (const el of document.querySelectorAll('article, section, div, li, aside, blockquote, tr, a')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 100 || r.height < 28) continue;
      const cs = getComputedStyle(el);
      const blw = parseFloat(cs.borderLeftWidth) || 0;
      const btw = parseFloat(cs.borderTopWidth) || 0;
      const brw = parseFloat(cs.borderRightWidth) || 0;
      const bbw = parseFloat(cs.borderBottomWidth) || 0;
      if (blw >= 2.5 && btw <= 1.5 && brw <= 1.5 && bbw <= 1.5 && cs.borderLeftStyle !== 'none') {
        const bc = parseRgba(cs.borderLeftColor);
        if (bc && bc.a >= 0.25) {
          add('slop/colored-left-border', 'error',
            `Thick ${blw}px left-border accent stripe detected on ${sel(el)} (AI-slop tell; remove left stripe).`,
            { selector: sel(el), borderLeftWidth: blw, borderLeftColor: cs.borderLeftColor });
        }
      }
      // Also detect ::before left accent bars
      const before = getComputedStyle(el, '::before');
      if (before && before.content && before.content !== 'none') {
        const bw = parseFloat(before.width) || 0;
        const bh = parseFloat(before.height) || 0;
        const bg = parseRgba(before.backgroundColor);
        if (before.position === 'absolute' && bw >= 2.5 && bw <= 8 && bh >= r.height * 0.7 && bg && bg.a >= 0.4) {
          const left = parseFloat(before.left);
          if (!Number.isNaN(left) && left <= 2) {
            add('slop/colored-left-border', 'error',
              `Pseudo-element ::before left accent bar (${bw}px wide) detected on ${sel(el)}.`,
              { selector: sel(el), width: bw, color: before.backgroundColor });
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 11. slop/badge-wall-non-exception (@gkurttech #6)
    // -------------------------------------------------------------------------
    const ROUTINE_BADGE_RE = /^(ok|active|on time|delivered|healthy|pass|passed|up|normal|complete|completed|ready|synced|enabled|supported|live|verified|open|default|adopt|stable|good|yes)$/i;
    for (const grp of rowGroups) {
      if (!isVisible(grp.parent)) continue;
      const visRows = grp.rows.filter((r) => isVisible(r) && r.getBoundingClientRect().height <= 120);
      if (visRows.length < 4) continue;
      let badgedRows = 0;
      let routineBadges = 0;
      let totalBadges = 0;
      for (const row of visRows) {
        const pills = [...row.querySelectorAll('span, small, em, .badge, .pill, .chip, .tag, [data-badge]')].filter((p) => {
          if (!isVisible(p)) return false;
          const pr = p.getBoundingClientRect();
          if (pr.width < 18 || pr.width > 160 || pr.height > 34) return false;
          const pcs = getComputedStyle(p);
          const bg = parseRgba(pcs.backgroundColor);
          const rad = parseFloat(pcs.borderTopLeftRadius) || 0;
          const bw = parseFloat(pcs.borderTopWidth) || 0;
          const txt = p.innerText.trim();
          return txt.length >= 2 && txt.length <= 24 && (rad >= 4 || bw >= 1) && ((bg && bg.a >= 0.08) || bw >= 1);
        });
        if (pills.length > 0) {
          badgedRows++;
          for (const p of pills) {
            totalBadges++;
            if (ROUTINE_BADGE_RE.test(p.innerText.trim())) routineBadges++;
          }
        }
      }
      if (badgedRows / visRows.length >= 0.75 && totalBadges >= 4 && routineBadges / totalBadges >= 0.6) {
        add('slop/badge-wall-non-exception', 'warn',
          `${badgedRows}/${visRows.length} rows wear badges (${routineBadges}/${totalBadges} are routine/positive states); reserve badges for exceptions.`,
          { selector: sel(grp.parent), badgedRows, totalRows: visRows.length, routineBadges });
      }
    }

    // -------------------------------------------------------------------------
    // 12. slop/newspaper-broadsheet (Phaedrus ruling & job-06hb0e2pcounlbne)
    // -------------------------------------------------------------------------
    const bodyBg = resolveBg(document.body || document.documentElement);
    const bgHsl = rgbToHsl(bodyBg);
    const isWarmCream = bgHsl.l >= 0.84 && bgHsl.l <= 0.97 && bgHsl.h >= 24 && bgHsl.h <= 58 && bgHsl.s >= 0.14;
    const h1 = document.querySelector('h1');
    const h1Cs = h1 ? getComputedStyle(h1) : null;
    const h1Font = h1Cs ? h1Cs.fontFamily : '';
    const primaryH1Font = h1Font.split(',')[0].trim(); const isSerifH1 = /(?:\bserif\b|georgia|times|garamond|playfair|merriweather|baskerville|caslon|instrument\s+serif|newsreader|lora|eb\s+garamond)/i.test(primaryH1Font) && !/sans-serif/i.test(primaryH1Font);
    let hasHeavyMastheadRule = false;
    for (const el of document.querySelectorAll('header, .masthead, h1, article')) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.borderBottomWidth) >= 2 || parseFloat(cs.borderTopWidth) >= 2 || parseInt(cs.columnCount, 10) >= 2) {
        hasHeavyMastheadRule = true;
        break;
      }
    }
    const headerText = (document.querySelector('header, .masthead, h1')?.innerText || '') + ' ' + (document.body?.innerText || '').slice(0, 600);
    const hasBroadsheetChrome = /\b(?:Vol\.?\s*\d+|Issue\s*#?\d+|Edition\s*\d+|No\.?\s*\d{2,}|The\s+Daily\s+|Chronicle|Gazette|Dispatch\s+No)\b/i.test(headerText);
    const broadsheetScore = (isWarmCream ? 30 : 0) + (isSerifH1 ? 35 : 0) + (hasHeavyMastheadRule ? 20 : 0) + (hasBroadsheetChrome ? 15 : 0);
    if (broadsheetScore >= 40) {
      add('slop/newspaper-broadsheet', 'error',
        `Newspaper broadsheet aesthetic score = ${broadsheetScore}/100 (warmCream=${isWarmCream}, serifH1=${isSerifH1} [${h1Font.split(',')[0].trim()}], heavyRule=${hasHeavyMastheadRule}, chrome=${hasBroadsheetChrome}).`,
        { selector: h1 ? sel(h1) : 'body', broadsheetScore, isWarmCream, isSerifH1, h1Font: h1Font.slice(0, 60) });
    }

    // -------------------------------------------------------------------------
    // 13. slop/particle-static-icon (Phaedrus ruling-06hb0e5agjv83059)
    // -------------------------------------------------------------------------
    for (const canvas of document.querySelectorAll('canvas')) {
      if (!isVisible(canvas)) continue;
      const cr = canvas.getBoundingClientRect();
      if (cr.width < 20 || cr.height < 20) continue;
      const parent = canvas.parentElement;
      if (!parent) continue;
      const overlaidIcons = [...parent.querySelectorAll('svg, i, .icon, [data-particle-icon]')].filter((ic) => {
        if (!isVisible(ic)) return false;
        const ir = ic.getBoundingClientRect();
        const cx = ir.left + ir.width / 2, cy = ir.top + ir.height / 2;
        return cx >= cr.left && cx <= cr.right && cy >= cr.top && cy <= cr.bottom && ir.width <= cr.width * 0.9;
      });
      if (overlaidIcons.length > 0) {
        add('slop/particle-static-icon', 'error',
          `Static icon (${sel(overlaidIcons[0])}) overlaid inside particle canvas (${sel(canvas)}); express state via particle color, shape, and motion.`,
          { selector: sel(overlaidIcons[0]), canvas: sel(canvas) });
      }
    }

    // -------------------------------------------------------------------------
    // 14. viz/chart-curve-overshoot (@jaimintf #2 — analytical Bezier clamping)
    // -------------------------------------------------------------------------
    function parsePathCubicSegments(d) {
      const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
      const segments = [];
      let i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0, prevC2x = 0, prevC2y = 0, prevCmd = '';
      const num = () => parseFloat(tokens[i++]);
      while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
        if (cmd === 'M' || cmd === 'm') {
          const nx = num(), ny = num();
          cx = cmd === 'm' ? cx + nx : nx;
          cy = cmd === 'm' ? cy + ny : ny;
          sx = cx; sy = cy;
          cmd = cmd === 'm' ? 'l' : 'L';
          prevCmd = 'M';
        } else if (cmd === 'L' || cmd === 'l') {
          const nx = num(), ny = num();
          cx = cmd === 'l' ? cx + nx : nx;
          cy = cmd === 'l' ? cy + ny : ny;
          prevCmd = 'L';
        } else if (cmd === 'H' || cmd === 'h') {
          const nx = num();
          cx = cmd === 'h' ? cx + nx : nx;
          prevCmd = 'H';
        } else if (cmd === 'V' || cmd === 'v') {
          const ny = num();
          cy = cmd === 'v' ? cy + ny : ny;
          prevCmd = 'V';
        } else if (cmd === 'C' || cmd === 'c') {
          const rel = cmd === 'c';
          const x1 = (rel ? cx : 0) + num(), y1 = (rel ? cy : 0) + num();
          const x2 = (rel ? cx : 0) + num(), y2 = (rel ? cy : 0) + num();
          const x = (rel ? cx : 0) + num(), y = (rel ? cy : 0) + num();
          segments.push({ x0: cx, y0: cy, x1, y1, x2, y2, x3: x, y3: y });
          prevC2x = x2; prevC2y = y2;
          cx = x; cy = y;
          prevCmd = 'C';
        } else if (cmd === 'S' || cmd === 's') {
          const rel = cmd === 's';
          const x1 = (prevCmd === 'C' || prevCmd === 'S') ? 2 * cx - prevC2x : cx;
          const y1 = (prevCmd === 'C' || prevCmd === 'S') ? 2 * cy - prevC2y : cy;
          const x2 = (rel ? cx : 0) + num(), y2 = (rel ? cy : 0) + num();
          const x = (rel ? cx : 0) + num(), y = (rel ? cy : 0) + num();
          segments.push({ x0: cx, y0: cy, x1, y1, x2, y2, x3: x, y3: y });
          prevC2x = x2; prevC2y = y2;
          cx = x; cy = y;
          prevCmd = 'S';
        } else if (cmd === 'Q' || cmd === 'q') {
          const rel = cmd === 'q';
          const qx = (rel ? cx : 0) + num(), qy = (rel ? cy : 0) + num();
          const x = (rel ? cx : 0) + num(), y = (rel ? cy : 0) + num();
          // Degree-elevate quadratic to cubic
          segments.push({
            x0: cx, y0: cy,
            x1: cx + (2 / 3) * (qx - cx), y1: cy + (2 / 3) * (qy - cy),
            x2: x + (2 / 3) * (qx - x), y2: y + (2 / 3) * (qy - y),
            x3: x, y3: y,
          });
          cx = x; cy = y;
          prevCmd = 'Q';
        } else if (cmd === 'Z' || cmd === 'z') {
          cx = sx; cy = sy;
          prevCmd = 'Z';
        } else {
          // Skip arc or unknown params safely
          if (cmd === 'A' || cmd === 'a') { i += 5; const nx = num(), ny = num(); cx = cmd === 'a' ? cx + nx : nx; cy = cmd === 'a' ? cy + ny : ny; }
          else break;
        }
      }
      return segments;
    }

    for (const svg of document.querySelectorAll('svg')) {
      if (!isVisible(svg)) continue;
      const sr = svg.getBoundingClientRect();
      if (sr.width < 120 || sr.height < 60) continue; // skip small UI icons
      for (const path of svg.querySelectorAll('path')) {
        const d = path.getAttribute('d') || '';
        if (!/[CcSsQq]/.test(d)) continue;
        // Skip closed shapes/icons (only open chart curves, or explicit data-chart-line)
        const isClosed = /[Zz]\s*$/.test(d.trim());
        const isLineChart = !isClosed || path.hasAttribute('data-chart-curve');
        if (!isLineChart) continue;
        const segs = parsePathCubicSegments(d);
        if (segs.length < 2) continue;
        // Check if x progresses monotonically (a data chart curve, not an illustration!)
        const monoX = segs.every((s) => s.x3 >= s.x0 - 0.5);
        if (!monoX) continue;
        let maxOvershoot = 0;
        let badSegIdx = -1;
        for (let k = 0; k < segs.length; k++) {
          const s = segs[k];
          const yMin = Math.min(s.y0, s.y3);
          const yMax = Math.max(s.y0, s.y3);
          for (let step = 1; step < 20; step++) {
            const t = step / 20;
            const mt = 1 - t;
            const y = mt * mt * mt * s.y0 + 3 * mt * mt * t * s.y1 + 3 * mt * t * t * s.y2 + t * t * t * s.y3;
            const over = Math.max(yMin - y, y - yMax, 0);
            if (over > maxOvershoot) {
              maxOvershoot = over;
              badSegIdx = k;
            }
          }
        }
        if (maxOvershoot > 1.5) {
          add('viz/chart-curve-overshoot', 'error',
            `SVG chart curve ${sel(path)} overshoots measured endpoints by ${maxOvershoot.toFixed(1)}px on segment ${badSegIdx} (creates false peak; use Fritsch-Carlson monotone interpolation).`,
            { selector: sel(path), overshootPx: Number(maxOvershoot.toFixed(2)), segmentIndex: badSegIdx });
        }
      }
    }

    // -------------------------------------------------------------------------
    // 15. viz/round-linecap-gap-collapse (@jaimintf #7)
    // -------------------------------------------------------------------------
    for (const el of document.querySelectorAll('svg circle, svg path, svg line, svg rect')) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.strokeLinecap !== 'round') continue;
      const sw = parseFloat(cs.strokeWidth) || parseFloat(el.getAttribute('stroke-width')) || 0;
      if (sw < 3) continue;
      const dash = (el.getAttribute('stroke-dasharray') || cs.strokeDasharray || '').trim();
      if (!dash || dash === 'none') continue;
      const parts = dash.split(/[\s,]+/).map(parseFloat).filter((n) => !Number.isNaN(n));
      if (parts.length < 2) continue;
      for (let i = 1; i < parts.length; i += 2) {
        const gap = parts[i];
        if (gap > 0 && gap <= sw + 0.5) {
          add('viz/round-linecap-gap-collapse', 'error',
            `Round-linecap arc ${sel(el)} has dash gap ${gap}px <= stroke-width ${sw}px; round caps extend ${sw / 2}px each side and seal the gap shut.`,
            { selector: sel(el), gap, strokeWidth: sw });
          break;
        }
      }
    }

    // -------------------------------------------------------------------------
    // 16. viz/qr-quiet-zone (@jaimintf #9)
    // -------------------------------------------------------------------------
    for (const el of document.querySelectorAll('[data-qr], .qr, .qr-code, svg[aria-label*="qr" i], img[alt*="qr" i]')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 48 || r.height < 48) continue;
      if (el.tagName.toLowerCase() === 'svg') {
        const vb = (el.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(parseFloat);
        const rects = [...el.querySelectorAll('rect')].filter((rc) => {
          const fill = (rc.getAttribute('fill') || getComputedStyle(rc).fill || '').toLowerCase();
          return !/white|#fff|255,\s*255,\s*255|none|transparent/i.test(fill);
        });
        if (vb.length === 4 && rects.length >= 10) {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          const widths = [];
          for (const rc of rects) {
            const x = parseFloat(rc.getAttribute('x')) || 0;
            const y = parseFloat(rc.getAttribute('y')) || 0;
            const w = parseFloat(rc.getAttribute('width')) || 0;
            const h = parseFloat(rc.getAttribute('height')) || 0;
            if (w > 0 && w < vb[2] * 0.25) widths.push(w);
            if (w < vb[2] * 0.8) {
              minX = Math.min(minX, x); minY = Math.min(minY, y);
              maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h);
            }
          }
          const mod = widths.length ? Math.min(...widths) : vb[2] / 25;
          const qz = Math.min(minX - vb[0], minY - vb[1], (vb[0] + vb[2]) - maxX, (vb[1] + vb[3]) - maxY);
          const modules = qz / mod;
          if (modules < 3.5) {
            add('viz/qr-quiet-zone', 'error',
              `QR code ${sel(el)} has only ${modules.toFixed(1)} modules of quiet zone (ISO 18004 requires >= 4 blank modules on every edge).`,
              { selector: sel(el), quietZoneModules: Number(modules.toFixed(2)), requiredModules: 4 });
          }
        }
      } else {
        const cs = getComputedStyle(el);
        const minPad = Math.min(parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingRight) || 0, parseFloat(cs.paddingBottom) || 0, parseFloat(cs.paddingLeft) || 0);
        if (minPad < r.width * 0.11) {
          add('viz/qr-quiet-zone', 'error',
            `QR container ${sel(el)} padding (${Math.round(minPad)}px) is below 4-module quiet zone (~${Math.round(r.width * 0.12)}px).`,
            { selector: sel(el), paddingPx: Math.round(minPad) });
        }
      }
    }

    // -------------------------------------------------------------------------
    // 17. ux/vague-or-fluff-copy (@batukrskl + @gkurttech #2/#4)
    // -------------------------------------------------------------------------
    const VAGUE_CTRL = new Map([
      ['submit', 'Use verb + object (e.g., "Send request")'],
      ['ok', 'Name the confirmed action (e.g., "Confirm changes")'],
      ['okay', 'Name the confirmed action'],
      ['yes', 'Repeat the action verb instead of bare "Yes"'],
      ['click here', 'Name the destination instead of "Click here"'],
      ['tap here', 'Name the destination instead of "Tap here"'],
      ['learn more', 'Name what the reader will read (e.g., "Read pricing guide")'],
      ['read more', 'Name the article/destination instead of "Read more"'],
      ['view', 'Name the item being opened (or make full row clickable)'],
      ['more', 'Name what "More" opens or shows'],
      ['see more', 'Name what expands or opens instead of "See more"'],
      ['see details', 'Name the item or make the full card/row clickable instead of repeating "See details"'],
      ['view details', 'Name the item or make the full card/row clickable instead of repeating "View details"'],
      ['continue', 'Name the next step (e.g., "Continue to billing")'],
      ['proceed', 'Name what happens next'],
    ]);
    const FLUFF_RE = /\b(?:let['’]s go!|room to breathe|goodbye,\s*clutter|finally free|supercharge your|effortlessly|seamlessly|unlock your|ready to dive in|you['’]re all set!|sleep well tonight|better together, not apart)\b/i;
    const GENERIC_ERR_RE = /\b(?:something went wrong|an (?:unexpected )?error occurred|unexpected error|unknown error|operation failed|error\s+[45]\d{2}\s*:\s*[a-z0-9_.-]+|^invalid input\.?$)\b/i;
    const UNNAMED_CONFIRM_RE = /\b(?:are you sure\s*\?|are you sure you want to (?:continue|proceed|do this|delete(?: this| it)?|remove(?: this| it)?)\s*\??|confirm delete\??|delete this\??)\s*$/i;
    const DEAD_EMPTY_RE = /^(?:no data|nothing here|no results|no items|empty|nothing to show|no records found)\.?$/i;

    for (const el of document.querySelectorAll('button, a, summary, [role="button"], input[type="submit"], input[type="button"]')) {
      if (!isVisible(el)) continue;
      const txt = (el.tagName === 'INPUT' ? el.value : el.innerText || '').trim().replace(/\s+/g, ' ');
      if (!txt) continue;
      const lower = txt.replace(/[\s\u2190-\u21ff\u2039\u203a\u00bb\u25be\u25b8]+$/g, '').trim().toLowerCase();
      if (VAGUE_CTRL.has(lower)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Vague control label "${txt}" on ${sel(el)} — ${VAGUE_CTRL.get(lower)}.`,
          { selector: sel(el), subrule: 'vague-control', text: txt });
      }
      if (/^please\b/i.test(txt)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Unnecessary "please" in control "${txt}" on ${sel(el)}.`,
          { selector: sel(el), subrule: 'please-in-control', text: txt });
      }
      if (FLUFF_RE.test(txt)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Cutesy AI-slop copy "${txt}" on ${sel(el)}; write plain functional copy.`,
          { selector: sel(el), subrule: 'cutesy-fluff', text: txt });
      }
    }
    for (const inp of document.querySelectorAll('input[placeholder], textarea[placeholder]')) {
      if (!isVisible(inp)) continue;
      const ph = (inp.getAttribute('placeholder') || '').trim();
      if (/^(?:please\s+)?(?:enter your|type here|input your|enter a valid)\b/i.test(ph)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Placeholder "${ph}" gives instructions instead of an example (e.g. "mira@acme.com").`,
          { selector: sel(inp), subrule: 'placeholder-instruction', text: ph });
      }
    }
    for (const el of document.querySelectorAll('h1, h2, h3, h4, p, [role="alert"], .error, .empty, .toast, label, small, dialog')) {
      if (!isVisible(el) || el.closest('[data-lint-output]')) continue;
      let txt = '';
      for (const n of el.childNodes) if (n.nodeType === 3) txt += n.textContent;
      txt = txt.trim().replace(/\s+/g, ' ');
      if (!txt || txt.length > 260) continue;
      if (UNNAMED_CONFIRM_RE.test(txt)) {
        add('ux/vague-or-fluff-copy', 'error',
          `Unnamed confirmation "${txt}" — name the exact action and target (e.g., 'Delete "Q4 roadmap"?').`,
          { selector: sel(el), subrule: 'unnamed-confirm', text: txt });
      } else if (GENERIC_ERR_RE.test(txt)) {
        add('ux/vague-or-fluff-copy', 'error',
          `Generic or raw error copy "${txt}" — state what happened plainly and how to fix it.`,
          { selector: sel(el), subrule: 'generic-error', text: txt });
      } else if (DEAD_EMPTY_RE.test(txt)) {
        const box = el.closest('section, div, main, article');
        const hasAction = box ? [...box.querySelectorAll('button, a')].some(isVisible) : false;
        if (!hasAction) {
          add('ux/vague-or-fluff-copy', 'warn',
            `Dead empty state "${txt}" without a next-step CTA.`,
            { selector: sel(el), subrule: 'dead-empty-state', text: txt });
        }
      } else if (FLUFF_RE.test(txt)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Cutesy AI-slop copy "${txt.slice(0, 80)}" — use plain, specific words.`,
          { selector: sel(el), subrule: 'cutesy-fluff', text: txt.slice(0, 80) });
      }
      if (/\b[a-z]{3,}\(s\)\b/i.test(txt)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Awkward "(s)" plural in "${txt.slice(0, 80)}" — use proper singular/plural wording.`,
          { selector: sel(el), subrule: 'awkward-plural', text: txt.slice(0, 80) });
      }
      if (/^clicking this button will\b/i.test(txt)) {
        add('ux/vague-or-fluff-copy', 'warn',
          `Redundant button explainer "${txt.slice(0, 80)}" — let the button label speak.`,
          { selector: sel(el), subrule: 'redundant-explainer', text: txt.slice(0, 80) });
      }
    }

    // -------------------------------------------------------------------------
    // 18. ux/terminology-and-casing-drift (@batukrskl)
    // -------------------------------------------------------------------------
    const visibleUiTexts = [...document.querySelectorAll('a, button, label, h1, h2, h3, nav, [role="tab"], [role="menuitem"]')]
      .filter(isVisible)
      .map((el) => (el.innerText || '').trim().replace(/\s+/g, ' '))
      .filter((t) => t.length >= 2 && t.length <= 60);
    const joinedUi = visibleUiTexts.join(' | ');
    const TERM_GROUPS = [
      { concept: 'authentication', variants: [/\bsign in\b/i, /\blog ?in\b/i] },
      { concept: 'sign-out', variants: [/\bsign out\b/i, /\blog ?out\b/i] },
      { concept: 'email', variants: [/\bemail\b/i, /\be-mail\b/i] },
      { concept: 'settings', variants: [/\bsettings\b/i, /\bpreferences\b/i] },
    ];
    for (const grp of TERM_GROUPS) {
      const hits = grp.variants.map((re) => joinedUi.match(re)?.[0]).filter(Boolean);
      if (hits.length >= 2) {
        add('ux/terminology-and-casing-drift', 'warn',
          `Terminology drift for ${grp.concept}: page mixes "${hits[0]}" and "${hits[1]}" (pick one term everywhere).`,
          { selector: 'body', subrule: 'terminology-drift', variants: hits });
      }
    }
    // Mixed Title Case vs Sentence case across visible buttons/tabs (2-5 words, skipping proper nouns)
    const MINOR = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'by', 'with', 'from', 'as', 'per', 'vs']);
    const COMMON_LOWER = new Set(['all', 'new', 'add', 'save', 'delete', 'remove', 'create', 'edit', 'open', 'close', 'export', 'import', 'settings', 'changes', 'project', 'projects', 'filters', 'filter', 'search', 'account', 'profile', 'billing', 'team', 'members', 'files', 'items', 'orders', 'reports', 'overview', 'history', 'details', 'guide', 'docs', 'more', 'copy', 'reset', 'clear', 'apply', 'run', 'check', 'start', 'stop', 'now', 'only', 'models', 'tools', 'experiments', 'skills', 'resources', 'families']);
    const titleCaseCtrls = [];
    const sentenceCaseCtrls = [];
    for (const el of document.querySelectorAll('button, [role="tab"], nav a')) {
      if (!isVisible(el)) continue;
      if (el.classList.contains('brand') || el.closest('.brand') || el.hasAttribute('data-copy-id') || el.hasAttribute('data-copy') || el.querySelector('code, kbd')) continue;
      const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
      const words = txt.split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z'-]*$/.test(w));
      if (words.length < 2 || words.length > 5) continue;
      const rest = words.slice(1).filter((w) => !MINOR.has(w.toLowerCase()));
      if (rest.length === 0) continue;
      const allCapRest = rest.every((w) => /^[A-Z][a-z]/.test(w));
      const allLowRest = rest.every((w) => /^[a-z]/.test(w));
      const hasCommonCap = rest.some((w) => /^[A-Z][a-z]/.test(w) && COMMON_LOWER.has(w.toLowerCase()));
      if (allCapRest && hasCommonCap) titleCaseCtrls.push(txt);
      else if (allLowRest && /^[A-Z]/.test(words[0])) sentenceCaseCtrls.push(txt);
    }
    if (titleCaseCtrls.length >= 2 && sentenceCaseCtrls.length >= 1) {
      add('ux/terminology-and-casing-drift', 'warn',
        `Mixed Title Case (${titleCaseCtrls.slice(0, 3).map((s) => `"${s}"`).join(', ')}) and Sentence case (${sentenceCaseCtrls.slice(0, 2).map((s) => `"${s}"`).join(', ')}) across controls.`,
        { selector: 'body', subrule: 'mixed-casing', titleCase: titleCaseCtrls.slice(0, 5), sentenceCase: sentenceCaseCtrls.slice(0, 5) });
    }

    const byRule = {};
    for (const f of findings) byRule[f.rule] = (byRule[f.rule] || 0) + 1;

    return {
      metrics: {
        url: location.href,
        title: document.title,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        colorScheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
        overflowPx,
        cls: Number((clsData.total || 0).toFixed(4)),
        broadsheetScore,
        errors: findings.filter((f) => f.severity === 'error').length,
        warnings: findings.filter((f) => f.severity === 'warn').length,
        totalFindings: findings.length,
        uniqueRulesTriggered: Object.keys(byRule).length,
      },
      byRule,
      findings,
    };
  }
  return `(${runDomUnslopAudit.toString()})()`;
}

export async function auditUrlWithCdp(browser, url, { width = 1440, height = 900, colorScheme = 'light', waitMs = 900, screenshotPath = null, fullPage = false } = {}) {
  const page = await browser.newPage({ width, height, colorScheme });
  try {
    await page.goto(url, { waitMs });
    const report = await page.evaluate(buildBrowserAuditExpression());
    if (screenshotPath) {
      await page.screenshot(screenshotPath, { fullPage });
    }
    report.runtime = {
      consoleErrors: page.consoleErrors,
      pageErrors: page.pageErrors,
      failedRequests: page.failedRequests.slice(0, 10),
    };
    return report;
  } finally {
    await page.close();
  }
}
