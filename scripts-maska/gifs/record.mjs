/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Records the README scenes from the made-up page next to this file (demo.html) into PNG frames, in a headless
// browser: nothing shows on the screen and no real account, chat or person is involved.
// Not part of the build.
//   node scripts-maska/gifs/record.mjs [--out <folder>] [scene …]
// Scenes: hero, music, aura (frames 0001.png, 0002.png … at 25 per second in <folder>/<scene>) and settings
// (one picture, <folder>/settings.png). The default folder is dist/readme-gifs.
// The browser: CHROME_PATH, else Chrome or Edge in the usual places, else one puppeteer has downloaded.

import { existsSync, readdirSync } from "fs";
import { mkdir, rm } from "fs/promises";
import { homedir } from "os";
import { dirname, join, resolve } from "path";
import puppeteer from "puppeteer-core";
import { fileURLToPath, pathToFileURL } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const FPS = 25;

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const out = resolve(outIndex >= 0 ? args[outIndex + 1] : join(here, "../../dist/readme-gifs"));
const wanted = args.filter((_, i) => outIndex < 0 || (i !== outIndex && i !== outIndex + 1));

function findBrowser() {
    const local = process.env.LOCALAPPDATA ?? "";
    const programs = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean);
    const candidates = [
        process.env.CHROME_PATH,
        ...programs.map(p => join(p, "Google/Chrome/Application/chrome.exe")),
        join(local, "Google/Chrome/Application/chrome.exe"),
        ...programs.map(p => join(p, "Microsoft/Edge/Application/msedge.exe")),
        "/usr/bin/google-chrome",
        "/usr/bin/chromium"
    ];
    const cache = join(homedir(), ".cache/puppeteer");
    for (const [kind, exe] of [["chrome-headless-shell", "chrome-headless-shell-win64/chrome-headless-shell.exe"], ["chrome", "chrome-win64/chrome.exe"]]) {
        const dir = join(cache, kind);
        if (existsSync(dir)) candidates.push(...readdirSync(dir).sort().reverse().map(v => join(dir, v, exe)));
    }
    return candidates.find(p => p && existsSync(p));
}

const executablePath = findBrowser();
if (!executablePath) {
    console.error("No Chrome or Edge found. Set CHROME_PATH to one.");
    process.exit(1);
}

const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--hide-scrollbars", "--force-color-profile=srgb", "--allow-file-access-from-files", "--font-render-hinting=none"]
});

try {
    const page = await browser.newPage();
    await page.setViewport({ width: 880, height: 540, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(join(here, "demo.html")).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);

    const scenes = await page.evaluate(() => window.maskaDemo.scenes);
    const todo = wanted.length ? wanted : scenes;
    for (const scene of todo) {
        if (!scenes.includes(scene)) throw new Error(`Unknown scene ${scene}; there are ${scenes.join(", ")}`);
    }

    for (const scene of todo) {
        // the stage is sized first, then measured again: the cursor's way is worked out on the laid out page
        let info = await page.evaluate(s => window.maskaDemo.show(s), scene);
        await page.setViewport({ width: info.width, height: info.height, deviceScaleFactor: 2 });
        info = await page.evaluate(s => window.maskaDemo.show(s), scene);
        const clip = info.clip ?? { x: 0, y: 0, width: info.width, height: info.height };

        if (info.still) {
            await mkdir(out, { recursive: true });
            await page.evaluate(s => window.maskaDemo.frame(s, 0), scene);
            await page.screenshot({ path: join(out, `${scene}.png`), clip });
            console.log(`${scene}: ${join(out, `${scene}.png`)}`);
            continue;
        }

        const folder = join(out, scene);
        await rm(folder, { recursive: true, force: true });
        await mkdir(folder, { recursive: true });
        const count = Math.round(info.seconds * FPS);
        for (let i = 0; i < count; i++) {
            const cursor = await page.evaluate((s, t) => window.maskaDemo.frame(s, t), scene, i / FPS);
            // the real pointer goes where the drawn one is, so the page's own hover styles show
            if (cursor) await page.mouse.move(cursor.x, cursor.y);
            await page.screenshot({ path: join(folder, `${String(i + 1).padStart(4, "0")}.png`), clip });
        }
        console.log(`${scene}: ${count} frames in ${folder}`);
    }
} finally {
    await browser.close();
}
