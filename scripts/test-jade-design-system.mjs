import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const css = read("../src/app/globals.css");
const tailwind = read("../tailwind.config.ts");
const flutterTheme = read("../apps/mobile/lib/app/theme.dart");
const icon = read("../apps/mobile/assets/zevunio_app_icon.svg");
const webIcon = read("../src/app/icon.svg");
const certificatePdf = read("../src/features/ambassadors/server/certificate-pdf.ts");

const palette = {
  deep: "#05261F",
  forest: "#08453A",
  rich: "#0C6B5B",
  emerald: "#12987F",
  mint: "#3FC0A6",
  aqua: "#8CDCC9",
  pale: "#DDF4ED",
  background: "#F5FAF8",
};

function relativeLuminance(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function filesUnder(directory, extensions) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(file, extensions) : extensions.has(path.extname(file)) ? [file] : [];
  });
}

test("web tokens and Tailwind expose the approved jade palette", () => {
  for (const color of Object.values(palette)) {
    assert.ok(css.toLowerCase().includes(color.toLowerCase()), `CSS token missing ${color}`);
    assert.ok(tailwind.toLowerCase().includes(color.toLowerCase()), `Tailwind token missing ${color}`);
  }
  assert.match(css, /--brand-success:\s*#21b889/i, "semantic success color remains distinct from brand jade");
  assert.match(css, /--focus-ring:\s*var\(--brand-rich\)/i);
});

test("primary text and action pairs meet WCAG AA contrast targets", () => {
  assert.ok(contrastRatio(palette.rich, "#FFFFFF") >= 4.5, "Rich Jade on white must meet 4.5:1");
  assert.ok(contrastRatio("#FFFFFF", palette.rich) >= 4.5, "white on Rich Jade must meet 4.5:1");
  assert.ok(contrastRatio(palette.deep, palette.background) >= 4.5, "Deep Jade on the light canvas must meet 4.5:1");
  assert.ok(contrastRatio(palette.deep, palette.mint) >= 4.5, "Deep Jade on Fresh Mint must meet 4.5:1");
  assert.ok(contrastRatio(palette.forest, palette.pale) >= 4.5, "Forest Teal on Pale Mint must meet 4.5:1");
});

test("Flutter shares the jade palette and explicit light/dark primary contrast", () => {
  for (const [name, color] of Object.entries({
    deepJade: palette.deep,
    forestTeal: palette.forest,
    richJade: palette.rich,
    emeraldTeal: palette.emerald,
    freshMint: palette.mint,
    softAqua: palette.aqua,
    paleMint: palette.pale,
    background: palette.background,
  })) {
    assert.match(flutterTheme, new RegExp(`${name}\\s*=\\s*Color\\(0xFF${color.slice(1)}\\)`, "i"));
  }
  assert.match(flutterTheme, /dark\s*\?\s*ZevunioColors\.freshMint\s*:\s*ZevunioColors\.richJade/);
  assert.match(flutterTheme, /dark\s*\?\s*ZevunioColors\.deepJade\s*:\s*Colors\.white/);
});

test("retired violet colors are absent from active web and mobile brand source", () => {
  const activeFiles = [
    ...filesUnder(fileURLToPath(new URL("../src", import.meta.url)), new Set([".css", ".ts", ".tsx"])),
    ...filesUnder(fileURLToPath(new URL("../apps/mobile/lib", import.meta.url)), new Set([".dart"])),
    fileURLToPath(new URL("../apps/mobile/assets/zevunio_app_icon.svg", import.meta.url)),
    fileURLToPath(new URL("../src/app/icon.svg", import.meta.url)),
  ];
  const previousPalette = ["#7165" + "E8", "#6B5C" + "DB", "#1113" + "22", "#F7F8" + "FC"];
  for (const file of activeFiles) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /violet/i, `legacy brand name remains in ${file}`);
    for (const color of previousPalette) {
      assert.ok(!source.toLowerCase().includes(color.toLowerCase()), `retired brand color remains in ${file}`);
    }
  }
});

test("launcher source keeps its compass geometry with jade and midnight fills", () => {
  assert.match(icon, /<circle cx="512" cy="512" r="296"/);
  assert.match(icon, /fill="#0C6B5B"/);
  assert.match(icon, /fill="#05261F"/);
});


test("web icon uses the jade brand mark colors and scalable vector geometry", () => {
  assert.match(webIcon, /viewBox="0 0 512 512"/);
  assert.match(webIcon, /stop-color="#0C6B5B"/);
  assert.match(webIcon, /stop-color="#08453A"/);
  assert.match(webIcon, /fill="#FFFFFF"/);
  assert.match(webIcon, /<path d="M132 151h248/);
});


test("certificate PDF uses jade branding while retaining its warning disclaimer", () => {
  assert.match(certificatePdf, /0\.020 0\.149 0\.122 rg 0 0 595 842 re f Q/);
  assert.match(certificatePdf, /0\.047 0\.420 0\.357 rg 92 730 Td/);
  assert.match(certificatePdf, /0\.047 0\.420 0\.357 RG 1 w 92 320/);
  assert.doesNotMatch(certificatePdf, /0\.443 0\.396 0\.910|0\.067 0\.075 0\.133/);
  assert.match(certificatePdf, /not an academic/);
});
