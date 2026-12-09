/**
 * Theme factory regression.
 *
 * `70-styles.js` defines two density themes that must both produce the SAME set of style keys:
 * a component reads `S.xxx`, so a theme that omits a key (or adds one) would silently
 * drop or orphan a style. This loads the real fragment in a vm with a react stub and
 * asserts every theme yields the identical key set, non-empty objects, and a distinct
 * look (at least one key differs from `compact`).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = readFileSync(join(root, "src", "client", "70-styles.js"), "utf8");

const sandbox = {
  react: { useState: () => [null, () => {}], useEffect: () => {} },
  Set,
  Object,
  console
};
vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "70-styles.js" });

const cases = [];
function check(name, body) { cases.push([name, body]); }

const themes = Object.keys(sandbox.STYLE_THEMES);
check("定义了两套密度主题（卡片为默认）", () => {
  assert.deepEqual(themes.sort(), ["card", "compact"]);
});

check("已下线的网格 / 时间轴主题不再出现在代码或字典里", () => {
  // 0.5.0 removed the timeline preset but left its dictionary keys and null style slots behind;
  // 0.7.0 removed the grid preset. Both were audited: a residual id would still be selectable
  // through a stale localStorage preference, so the ids themselves must be gone, not just hidden.
  assert.equal(sandbox.STYLE_THEMES.grid, undefined, "grid 主题必须删除");
  assert.equal(sandbox.STYLE_THEMES.timeline, undefined, "timeline 主题必须删除");
  assert.equal(sandbox.THEME_ORDER.indexOf("grid"), -1, "主题下拉里不能再出现 grid");
  assert.equal(sandbox.THEME_ORDER.indexOf("timeline"), -1, "主题下拉里不能再出现 timeline");
  const locale = readFileSync(join(root, "src", "client", "10-locale.js"), "utf8");
  assert.equal(/theme\.grid|theme\.timeline/.test(locale), false, "字典里还留着已下线主题的 key");
  const widgets = readFileSync(join(root, "src", "client", "90-widgets.js"), "utf8");
  assert.equal(/rowSpine|rowDot/.test(widgets), false, "时间轴遗留的行装饰还在渲染");
});

const keysOf = (styles) => Object.keys(styles).sort();
check("所有主题的 key 集合一致", () => {
  const base = keysOf(sandbox.STYLE_THEMES.compact());
  for (const id of themes) {
    assert.deepEqual(keysOf(sandbox.STYLE_THEMES[id]()), base, id + " differs from compact");
  }
  assert.ok(base.length >= 55, "expected the full style key set, got " + base.length);
});

// A handful of keys are semantic color strings for imperative handlers (focus ring, hover
// wash, check mark) rather than style objects — the only two shapes the table holds.
const COLOR_KEYS = ["focusRing", "hoverWash", "ghostLabel", "menuHover", "checkMark"];

check("每个主题每个 key 都是非空对象或颜色字符串", () => {
  for (const id of themes) {
    const styles = sandbox.STYLE_THEMES[id]();
    for (const key of Object.keys(styles)) {
      const value = styles[key];
      if (COLOR_KEYS.includes(key)) {
        assert.equal(typeof value, "string", id + "." + key + " must be a color string");
        assert.ok(value.length > 0, id + "." + key + " must not be empty");
        continue;
      }
      // A key may be null when a theme deliberately draws nothing for it (cardRail).
      if (value === null) continue;
      assert.ok(typeof value === "object" && Object.keys(value).length > 0,
        id + "." + key + " must be a non-empty style object");
    }
  }
});

check("非 compact 主题至少有一处与 compact 不同", () => {
  const compact = sandbox.STYLE_THEMES.compact();
  for (const id of ["card"]) {
    const other = sandbox.STYLE_THEMES[id]();
    const diff = Object.keys(compact).filter((key) => JSON.stringify(compact[key]) !== JSON.stringify(other[key]));
    assert.ok(diff.length > 0, id + " must differ from compact");
  }
});

check("两套主题可区分（不允许只差一两个数值）", () => {
  // Two themes that differ only in a radius read as "the same look", which is exactly the
  // report that made this check exist: cycling four themes felt like two.
  const ids = ["compact", "card"];
  const built = Object.fromEntries(ids.map((id) => [id, sandbox.STYLE_THEMES[id]()]));
  const differingKeys = (a, b) =>
    Object.keys(built[a]).filter((key) => JSON.stringify(built[a][key]) !== JSON.stringify(built[b][key]));
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const diff = differingKeys(ids[i], ids[j]);
      assert.ok(diff.length >= 6,
        ids[i] + " vs " + ids[j] + " differ in only " + diff.length + " keys; each theme needs its own identity");
    }
  }
});

check("setStyleTheme 会切换并拒绝未知 id", () => {
  vm.runInContext('setStyleTheme("card")', sandbox);
  assert.equal(sandbox.styleTheme(), "card");
  vm.runInContext('setStyleTheme("not-a-theme")', sandbox);
  assert.equal(sandbox.styleTheme(), "card", "unknown id must fall back to the default (card)");
  // A user who had grid selected before the upgrade must land on a real theme, not an S of nulls.
  vm.runInContext('setStyleTheme("grid")', sandbox);
  assert.equal(sandbox.styleTheme(), "card", "已下线的 grid 偏好必须回落到 card");
});

check("配色跟随宿主 token，并为每个 token 备好回退字面量", () => {
  // The host is the source of truth: DSH defines its colours as custom properties on <body>,
  // including a user's own theme, so following them is what "follow the DSH appearance" means.
  // The literals only serve the harness and the static report, which have no host.
  const src = readFileSync(join(root, "src", "client", "70-styles.js"), "utf8");
  const host = src.slice(src.indexOf("var HOST = {"), src.indexOf("var prefersDark = readDarkScheme();"));
  const entries = [...host.matchAll(/^\s{6}(\w+):\s*"var\((--dsw-[a-z0-9-]+),\s*(#[0-9a-f]{3,8})\)"/gm)];
  assert.ok(entries.length >= 12, "expected every palette entry to be a var() with a fallback, got " + entries.length);
  // Both literal tables must cover exactly the same keys, or one scheme has a hole.
  const light = src.slice(src.indexOf("var LIGHT = {"), src.indexOf("var DARK = {"));
  const dark = src.slice(src.indexOf("var DARK = {"), src.indexOf("/** Theme tokens first"));
  const keysOf = (block) => [...block.matchAll(/(\w+):\s*"#/g)].map((m) => m[1]).sort();
  assert.deepEqual(keysOf(light), keysOf(dark), "the light and dark fallbacks must define the same keys");
});

check("样式表里没有写死的十六进制或 rgba 颜色", () => {
  // Every colour has to come from the palette so it can follow light/dark. The palette and the
  // two-scheme ACCENT constant are the only places allowed to hold a literal.
  const source = readFileSync(join(root, "src", "client", "70-styles.js"), "utf8");
  const body = source.slice(source.indexOf("function compactStyles"));
  const literals = [...body.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].map((m) => m[0]);
  assert.deepEqual(literals, [], "hardcoded colours outside the palette: " + literals.slice(0, 5).join(", "));
});

check("强调色与背景层次由自己派生，不依赖宿主的 ink/白", () => {
  // Pinned because "follow the host faithfully" produced a black rail on a white card: the
  // host's brand token is ink and its two surface levels are both #fff.
  const source = readFileSync(join(root, "src", "client", "70-styles.js"), "utf8");
  assert.ok(/function accentFor\(dark\)/.test(source), "the accent must come from its own two-scheme pair");
  assert.ok(/var ACCENT = accentFor\(prefersDark\)/.test(source), "ACCENT must be built from that pair");
  assert.ok(source.includes("var backdrop = dark"), "the backdrop must be derived from the surface");
});

check("N1 滚动条：两主题的滚动容器都有样式且颜色取自主题变量", () => {
  // A scrollbar is a ::-webkit-* pseudo-element; React inline styles cannot express it. The
  // plugin installs one static <style> whose rules read CSS custom properties set inline by
  // scrollbarStyle(c). Pin both halves: the shared CSS must use the custom properties, and every
  // scroll container in every theme must supply them from that theme's own palette.
  assert.equal(typeof sandbox.installScrollbarStyles, "function", "缺少幂等的滚动条样式注入函数");
  const css = sandbox.SCROLLBAR_CSS || "";
  for (const piece of ["::-webkit-scrollbar {", "::-webkit-scrollbar-track", "::-webkit-scrollbar-thumb", "scrollbar-color:", "scrollbar-width:"]) {
    assert.ok(css.includes(piece), "滚动条 CSS 规则缺少 " + piece);
  }
  assert.ok(css.includes("--dl-scroll-thumb") && css.includes("--dl-scroll-track") && css.includes("--dl-scroll-thumb-hover"),
    "滚动条颜色必须通过容器上的 CSS 变量传入，不能写死在静态规则里");
  assert.equal(/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(css), false, "滚动条 CSS 里不能出现写死的颜色");

  const containers = ["list", "pre", "dropdown", "usesList", "menu"];
  for (const id of themes) {
    const styles = sandbox.STYLE_THEMES[id]();
    const palette = sandbox.palette();
    for (const key of containers) {
      const style = styles[key];
      assert.ok(style && typeof style === "object", id + "." + key + " 必须是样式对象");
      assert.equal(style.scrollbarWidth, "thin", id + "." + key + " 缺少标准属性 scrollbar-width");
      assert.ok(typeof style.scrollbarColor === "string" && style.scrollbarColor.length > 0,
        id + "." + key + " 缺少标准属性 scrollbar-color");
      assert.equal(style["--dl-scroll-thumb"], palette.textDim, id + "." + key + " thumb 未取自主题 textDim");
      assert.equal(style["--dl-scroll-track"], palette.bgSoft, id + "." + key + " track 未取自主题 bgSoft");
      assert.equal(style["--dl-scroll-thumb-hover"], palette.text, id + "." + key + " hover 未取自主题 text");
    }
  }
});

check("N3 hover：两主题的 hover 变量存在、取自主题色且注入规则能盖过 inline 背景", () => {
  // Row / card head / chips carry inline backgrounds, so a plain :hover CSS rule would lose to
  // them. The injected rules therefore use !important and read custom properties set on the root.
  const css = sandbox.HOVER_CSS || "";
  for (const piece of [
    '[data-dl-hover-row]:hover', '[data-dl-hover-card]:hover',
    '[data-dl-hover-chip="off"]:hover', '[data-dl-hover-chip="on"]:hover'
  ]) {
    assert.ok(css.includes(piece), "hover CSS 缺少选择器 " + piece);
  }
  assert.ok(css.split("!important").length - 1 >= 4, "四条 hover 规则都必须用 !important 盖过 inline 背景");
  assert.ok(css.includes("--dl-hover-row") && css.includes("--dl-hover-card") && css.includes("--dl-hover-chip") && css.includes("--dl-hover-chip-on"),
    "hover 颜色必须通过 CSS 变量传入，不能写死在静态规则里");
  assert.equal(/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(css), false, "hover CSS 里不能出现写死的颜色");

  for (const id of themes) {
    const root = sandbox.STYLE_THEMES[id]().root;
    const p = sandbox.palette();
    assert.ok(root && typeof root === "object", id + ".root 必须是样式对象");
    assert.ok(String(root["--dl-hover-row"]).includes(p.textDim), id + " 行 hover 未取自主题 textDim");
    assert.ok(String(root["--dl-hover-card"]).includes(p.textDim), id + " 卡片 hover 未取自主题 textDim");
    assert.ok(String(root["--dl-hover-chip"]).includes(p.textDim), id + " 未选中 chip hover 未取自主题 textDim");
    assert.ok(String(root["--dl-hover-chip-on"]).includes(p.accent), id + " 选中 chip hover 未取自主题 accent");
    assert.equal(root["--dl-hover-chip-text"], p.text, id + " chip hover 文字色未取自主题 text");
  }
});

check("N4 抽屉拖拽手柄：两主题的 grip 样式存在、颜色取自主题且抽屉宽度由 ref 渲染", () => {
  const overlays = readFileSync(join(root, "src", "client", "115-overlays.js"), "utf8");
  // Width is applied imperatively for a smooth drag; React must render the same string from the
  // ref so a poll / theme re-render cannot fight it. Pin that coordination plus a11y + persistence.
  assert.ok(/widthRef\.current/.test(overlays) && /applyUsesWidth/.test(overlays),
    "抽屉宽度必须由 ref 驱动并经 applyUsesWidth 写入 DOM");
  assert.ok(/min\(" \+ widthRef\.current \+ "px, 100%\)/.test(overlays),
    "渲染的宽度字符串必须是 min(Npx, 100%)，与拖拽写入保持一致");
  assert.ok(/data-uses-resize/.test(overlays) && /role: "separator"/.test(overlays) && /aria-valuenow/.test(overlays),
    "手柄必须有 data-uses-resize、role=separator 与 aria-valuenow");
  assert.ok(/ArrowLeft/.test(overlays) && /ArrowRight/.test(overlays), "手柄必须支持左右方向键调宽");
  assert.ok(/savePref\(USES_WIDTH_PREF/.test(overlays) && /loadPref\(USES_WIDTH_PREF/.test(overlays),
    "宽度偏好必须读写 localStorage");

  for (const id of themes) {
    const styles = sandbox.STYLE_THEMES[id]();
    const grip = styles.usesResizeGrip;
    const bar = styles.usesResizeBar;
    assert.ok(grip && grip.cursor === "col-resize" && grip.position === "absolute",
      id + " 的拖拽手柄必须绝对定位且 col-resize");
    assert.ok(bar && typeof bar.background === "string" && bar.background.length > 0,
      id + " 的 grip 必须有着色条");
  }
});

check("样式对象不混用 font 简写与 fontWeight（React 会警告且切换主题时字重可能被复位）", () => {
  // QA (2026-12-04) saw six React dev warnings: "Updating fontWeight when a conflicting property
  // is set (font) can lead to styling bugs". `font: "inherit"` is a SHORTHAND that resets
  // font-weight/font-size/line-height, so declaring it beside `fontWeight` is a real conflict, not
  // a lint nit — the longhand wins or loses depending on which update React applies. The objects
  // wanted inheritance, which is `fontFamily: "inherit"` (+ the explicit fontSize they already set).
  const conflicts = [];
  for (const id of themes) {
    const styles = sandbox.STYLE_THEMES[id]();
    for (const key of Object.keys(styles)) {
      const value = styles[key];
      if (value === null || typeof value !== "object") continue;
      const hasShorthand = typeof value.font === "string";
      const longhands = ["fontWeight", "fontSize", "lineHeight", "fontFamily", "fontStyle"].filter((name) => value[name] !== undefined);
      if (hasShorthand && longhands.length > 0) conflicts.push(id + "." + key + " = font + " + longhands.join("/"));
    }
  }
  assert.deepEqual(conflicts, [], "样式对象混用 font 简写与长写：" + conflicts.join("; "));
  // And the source itself must not reintroduce the pairing on one line (the factory is a literal).
  const source = readFileSync(join(root, "src", "client", "70-styles.js"), "utf8");
  const bad = source.split(/\r?\n/).filter((line) => /font:\s*"inherit"/.test(line) && /fontWeight/.test(line));
  assert.deepEqual(bad, [], "源码里仍有同一行 font 简写 + fontWeight：" + bad.slice(0, 3).join(" | "));
});

check("color-mix 不受支持时焦点环降级为纯色（不能让整条 box-shadow 被丢弃）", () => {
  // CI (2026-12-09) failed every focus-ring contract on a Windows runner whose Edge predates
  // `color-mix()`: an unsupported colour function invalidates the WHOLE declaration, so
  // `box-shadow: 0 0 0 2px color-mix(...)` renders no ring — and the JS-side
  // `S.focusRing || fallback` in 90-widgets cannot help, because the string is non-empty.
  // The fix is a support probe; this pins it.
  assert.equal(typeof sandbox.supportsColorMix, "function", "必须存在 color-mix 支持性探测");
  // The vm sandbox has no `CSS`, i.e. exactly the unsupported case.
  assert.equal(sandbox.supportsColorMix(), false, "无 CSS.supports 的环境必须判定为不支持");
  for (const id of themes) {
    const ring = sandbox.STYLE_THEMES[id]().focusRing;
    assert.ok(typeof ring === "string" && ring.length > 0, id + ".focusRing 必须非空");
    assert.equal(/color-mix/.test(ring), false,
      id + ".focusRing 在无 color-mix 支持时不得输出 color-mix(...)，否则整条声明会被丢弃：" + ring);
    // It must still be a usable colour, not an empty/transparent placeholder.
    assert.equal(/^(#|rgb|hsl)/i.test(ring) || /^var\(/.test(ring), true,
      id + ".focusRing 降级后必须是可用颜色：" + ring);
  }
});

for (const [name, body] of cases) {
  body();
  console.log("  · " + name);
}
console.log("ok - " + cases.length + " theme checks");
