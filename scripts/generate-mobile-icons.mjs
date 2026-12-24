import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import sharp from "sharp";

const root = process.cwd();
const sourcePath = resolve(root, "apps/mobile/assets/zevunio_app_icon.svg");
const source = readFileSync(sourcePath);

async function writeIcon(path, width, height = width, contain = false) {
  mkdirSync(dirname(path), { recursive: true });
  let pipeline = sharp(source);
  if (contain) {
    pipeline = pipeline.resize(width, height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
  } else {
    pipeline = pipeline.resize(width, height, { fit: "fill" });
  }
  await pipeline.png().toFile(path);
}

for (const [density, pixels] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await writeIcon(resolve(root, `apps/mobile/android/app/src/main/res/mipmap-${density}/ic_launcher.png`), pixels);
}

const appIconDirectory = resolve(root, "apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset");
const appIconContents = JSON.parse(readFileSync(resolve(appIconDirectory, "Contents.json"), "utf8"));
for (const image of appIconContents.images) {
  const [pointsWidth, pointsHeight] = image.size.split("x").map(Number);
  const scale = Number.parseInt(image.scale, 10);
  await writeIcon(resolve(appIconDirectory, image.filename), Math.round(pointsWidth * scale), Math.round(pointsHeight * scale));
}

const launchDirectory = resolve(root, "apps/mobile/ios/Runner/Assets.xcassets/LaunchImage.imageset");
for (const [name, scale] of [["LaunchImage.png", 1], ["LaunchImage@2x.png", 2], ["LaunchImage@3x.png", 3]]) {
  await writeIcon(resolve(launchDirectory, name), 168 * scale, 185 * scale, true);
}

process.stdout.write("Generated Zevunio Android and iOS launcher and launch-screen icons.\n");
