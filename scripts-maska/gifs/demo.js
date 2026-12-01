/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// The made-up page for the README gifs. record.mjs calls maskaDemo.show(scene) once and then
// maskaDemo.frame(scene, seconds) for every frame: everything that moves is worked out from that time alone,
// so a recording is the same every time and does not depend on how fast the computer is.

(() => {
    const $ = sel => document.querySelector(sel);
    const $$ = sel => [...document.querySelectorAll(sel)];

    // The pixel icons of the dev.txt apps (a copy of sprites.tsx: "#" the body, "E" an eye)
    const SPRITES = {
        maska: ["#..........#", "##........##", "############", "###E####E###", "###E####E###", "############", ".####..####.", "..##....##.."],
        aura: ["....##......", "...####....#", "..######..##", ".###########", "##E########.", "##E########.", ".###########", "..######..##", "...####....#", "....##......"],
        kapsula: [".#.......#.", ".##.....##.", ".#########.", "###########", "##E#####E##", "##E#####E##", "###########", ".#########.", ".#.#...#.#."],
        arkada: [".####..####.", "############", "##E######E##", "#EEE####E#E#", "##E######E##", "############", "####....####", ".##......##."],
        core: [".....#....", "....##....", ".########.", "##########", ".########.", "..######..", "...##E#...", "...##E#...", "..######..", ".########.", "##########", ".########."]
    };

    // Closed eyes as sprites.tsx draws them: a line one pixel wider on each side, on the lower row
    function closedEyes(rows) {
        const grid = rows.map(r => r.split(""));
        const eyes = [];
        grid.forEach((row, y) => row.forEach((c, x) => c === "E" && eyes.push([x, y])));
        for (const [x, y] of eyes) grid[y][x] = "#";
        for (const [x, y] of eyes) {
            if (eyes.some(([a, b]) => a === x && b === y + 1)) continue;
            for (const dx of [-1, 0, 1]) if (grid[y][x + dx] === "#") grid[y][x + dx] = "E";
        }
        return grid.map(r => r.join(""));
    }

    function sprite(app, size, closed) {
        const rows = closed ? closedEyes(SPRITES[app]) : SPRITES[app];
        const width = Math.max(...rows.map(r => r.length));
        let rects = "";
        rows.forEach((row, y) => [...row].forEach((c, x) => {
            if (c !== ".") rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c === "E" ? "#1A1A1E" : "#F08A4B"}"/>`;
        }));
        return `<svg width="${size}" height="${size}" viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges">${rects}</svg>`;
    }

    // The icons: the music ones are links.tsx's own, the rest drawn here
    const ICONS16 = {
        prev: "M3.5 3h1.6v10H3.5V3Zm9 .4v9.2a.6.6 0 0 1-.92.5L5.6 8.5a.6.6 0 0 1 0-1l5.98-4.6a.6.6 0 0 1 .92.5Z",
        next: "M10.9 3h1.6v10h-1.6V3Zm-7.4.4v9.2a.6.6 0 0 0 .92.5L10.4 8.5a.6.6 0 0 0 0-1L4.42 2.9a.6.6 0 0 0-.92.5Z",
        play: "M5 2.9v10.2a.7.7 0 0 0 1.06.6l8.1-5.1a.7.7 0 0 0 0-1.2l-8.1-5.1A.7.7 0 0 0 5 2.9Z",
        pause: "M4 2.8h2.6v10.4H4V2.8Zm5.4 0H12v10.4H9.4V2.8Z",
        paste: "M6 1.5h4a1 1 0 0 1 1 1V3h1.5A1.5 1.5 0 0 1 14 4.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-9A1.5 1.5 0 0 1 3.5 3H5v-.5a1 1 0 0 1 1-1Zm0 1.5v1h4V3H6ZM3.5 4.5v9h9v-9H11v1H5v-1H3.5Z",
        note: "M13 1.5v8.75a2.25 2.25 0 1 1-1.4-2.08V5.1L6.4 6.2v5.55a2.25 2.25 0 1 1-1.4-2.08V3.6L13 1.5Z",
        download: "M7.25 1.5h1.5v7.19l2.47-2.47 1.06 1.06L8 11.56 3.72 7.28l1.06-1.06 2.47 2.47V1.5ZM2.5 13h11v1.5h-11V13Z",
        open: "M9 2h5v5h-1.5V4.56L7.53 9.53 6.47 8.47l4.97-4.97H9V2ZM3.5 4H7v1.5H3.5v7h7V9H12v3.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 2 12.5v-7A1.5 1.5 0 0 1 3.5 4Z"
    };
    const ICONS24 = {
        camera: "M3 6.5A1.5 1.5 0 0 1 4.5 5h9A1.5 1.5 0 0 1 15 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 17.5v-11Zm13.5 3.2 4.1-2.6a.6.6 0 0 1 .9.5v8.8a.6.6 0 0 1-.9.5l-4.1-2.6V9.7Z",
        screen: "M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-10ZM8 19h8v1.5H8V19Zm4-12-3.5 3.5h2.3V14h2.4v-3.5h2.3L12 7Z",
        rocket: "M14.5 3c3.2 0 5.5.3 6.5.5.2 1 .5 3.3.5 6.5-3 3.8-6.2 6.2-8.7 7.6L9.4 14.2C10.8 11.7 12.4 6.3 14.5 3ZM16 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8 12.6l3.4 3.4-3 1.5L6.5 15.6 8 12.6ZM5.3 17.2l1.5 1.5L3 21l2.3-3.8Z",
        sound: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 4v8h2V8H8Zm3.5-1v10h2V7h-2ZM15 9v6h2V9h-2Z",
        mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 8h1.5a4.5 4.5 0 0 0 9 0H18a6 6 0 0 1-5.25 5.95V20h-1.5v-3.05A6 6 0 0 1 6 11Z",
        headset: "M12 3a9 9 0 0 1 9 9v5.5a2.5 2.5 0 0 1-2.5 2.5H17v-7h2.5v-1a7.5 7.5 0 0 0-15 0v1H7v7H5.5A2.5 2.5 0 0 1 3 17.5V12a9 9 0 0 1 9-9Z",
        gear: "M10.6 2h2.8l.5 2.6 1.6.9 2.5-.9 1.4 2.4-2 1.7v1.9l2 1.7-1.4 2.4-2.5-.9-1.6.9-.5 2.6h-2.8l-.5-2.6-1.6-.9-2.5.9L4.6 14l2-1.7v-1.9L4.6 8.7 6 6.3l2.5.9 1.6-.9.5-2.6Zm1.4 6.5a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z",
        smile: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm-3 6.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm6 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM7.6 14a4.8 4.8 0 0 0 8.8 0H7.6Z"
    };

    function icon(key, size) {
        if (ICONS16[key]) return `<svg width="${size}" height="${size}" viewBox="0 0 16 16"><path fill="currentColor" d="${ICONS16[key]}"/></svg>`;
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path fill="currentColor" d="${ICONS24[key]}"/></svg>`;
    }

    // A made-up cover: a night window with a warm light on the sill. Its colour is the track's colour below
    const TRACK_COLOR = "#4bb3a8";
    const COVER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a8d88"/>
        <stop offset="1" stop-color="#123c45"/></linearGradient></defs><rect width="48" height="48" fill="url(#sky)"/>
        <circle cx="35" cy="12" r="5" fill="#f4f1d0"/><rect x="9" y="14" width="22" height="24" rx="2" fill="#0d2a31"/>
        <rect x="11" y="16" width="8.5" height="9.5" fill="#1d5560"/><rect x="20.5" y="16" width="8.5" height="9.5" fill="#1d5560"/>
        <rect x="11" y="26.5" width="8.5" height="9.5" fill="#f6c76b"/><rect x="20.5" y="26.5" width="8.5" height="9.5" fill="#1d5560"/>
        <rect x="6" y="38" width="28" height="3" rx="1" fill="#0a2026"/><circle cx="15" cy="34" r="1.6" fill="#fff3c4"/></svg>`;

    // Made-up words of a made-up song, with the second they are sung at
    const LYRICS = [
        [36.0, "Город гасит окна по одному"],
        [37.6, "Я считаю их, как будто пою"],
        [39.2, "Чайник на плите опять шумит"],
        [40.8, "Тёплый вечер никуда не спешит"],
        [42.4, "Мы оставим свет на подоконнике"],
        [44.0, "Пусть найдёт дорогу кто-нибудь"],
        [45.6, "Ночь листает улицы, как книгу"],
        [47.2, "Тише, тише, только не спугнуть"],
        [49.0, "♪"],
        [60.0, "Утро постучится в стёкла рано"],
        [61.6, "Солнце сядет на краешек стола"],
        [63.2, "Мы проснёмся, будто бы и не было"],
        [64.8, "Этой ночи, что так долго шла"],
        [66.4, "Свет на подоконнике — для нас"],
        [68.0, "Свет на подоконнике — сейчас"]
    ];
    const SONG_LENGTH = 124;

    // aura.txt: made-up pads, and voice effects by the names aura.txt gives them
    const PADS = ["Аплодисменты", "Барабанная дробь", "Смех зала", "Гонг", "Тада!", "Сверчки", "Ветер", "Колокольчик"];
    const EFFECTS = ["Робот", "Бурундук", "Великан", "Пещера", "Рация", "Под водой", "Призрак", "Мегафон"];
    const PAD_COLORS = ["#F08A4B", "#0A84FF", "#6CCB5F", "#FF9F0A", "#8A5CF6", "#FF375F", "#FCE100"];

    // aura.tsx's padColor: a pad keeps its colour, picked by its id
    function padColor(id) {
        let hash = 0;
        for (const c of String(id)) hash = (hash * 31 + c.charCodeAt(0)) | 0;
        return PAD_COLORS[Math.abs(hash) % PAD_COLORS.length];
    }

    // The dev.txt page with Maska's switches and their Russian labels (settingGroups in index.tsx), all on
    const SETTINGS = [
        ["Вид Discord", [
            ["Тема", "Классическая — вид dev.txt; Острова — парящие стеклянные панели и движение", "choice"],
            ["Оформление dev.txt", "Тёмное прозрачное окно, шрифт Segoe UI Variable и общий цвет, если он выбран в core.txt"],
            ["Прозрачное окно", "Материал Windows 11 под окном Discord; после включения нужен перезапуск"],
            ["Скруглённые углы", "Работает вместе с оформлением dev.txt"],
            ["Скрыть рекламу Nitro и заданий", "Магазин, подарки, задания и предложения Nitro"],
            ["Список серверов выезжает при наведении", "Пока мышь не у левого края, список свёрнут в узкую полоску"],
            ["Знаки dev.txt", "Значок окна, кнопка семейства, кнопка „Домой“ и экран загрузки"],
            ["Фирменный цвет в метках", "Оранжевые метки непрочитанного и выбранного сервера"],
            ["aura.txt в панели звонка", "Звуки, эффекты и пати в панели голосовой связи"]
        ]],
        ["Семейство", [
            ["Уведомления Discord на острове", "Личные сообщения и упоминания — карточкой на острове kapsula.txt вместо уведомлений Windows"],
            ["„Не беспокоить“ из core.txt", "Discord ставит статус „Не беспокоить“ вместе с семейством и возвращает прежний"],
            ["Музыка из kapsula.txt", "Что играет — над панелью профиля, с кнопками"],
            ["Музыка в статусе Discord", "„Слушает“ с треком, обложкой и полосой хода — видно друзьям. Для Spotify и Cider статус ставят они сами"],
            ["Steam из arkada.txt", "Загрузка игры из Steam — над панелью профиля"]
        ]],
        ["Звонки", [
            ["Показывать звонки другим приложениям dev.txt", "Кто в звонке и кто говорит; кнопки микрофона, звука и ответа на звонок"]
        ]]
    ];

    const brand = app => `<span class="dt-brand">${app}<i>.txt</i><sup>™</sup></span>`;

    function settingsPage() {
        const row = ([label, hint, type]) => `<div class="dt-row"><div class="vc-maska-row-text"><div>${label}</div><div class="vc-maska-hint">${hint}</div></div>${type === "choice"
            ? '<div class="dt-seg" role="radiogroup"><button role="radio" aria-checked="false">Классическая</button><button role="radio" aria-checked="true">Острова</button></div>'
            : '<label class="dt-switch"><input type="checkbox" checked><i></i></label>'}</div>`;
        const app = a => `<div class="dt-row">${sprite(a, 20)}<div class="vc-maska-row-text">${brand(a)}</div><button class="dt-btn">Открыть</button></div>`;
        return `<div class="vc-maska-head"><span class="dt-tile">${sprite("maska", 36)}</span>${brand("maska")}</div>`
            + SETTINGS.map(([title, items]) => `<div class="dt-block"><h3>${title}</h3><div class="vc-maska-list">${items.map(row).join("")}</div></div>`).join("")
            + `<div class="dt-block"><h3>Запущено сейчас</h3><div class="vc-maska-list">${["kapsula", "aura", "arkada"].map(app).join("")}
                <div class="dt-row">${sprite("core", 20)}<div class="vc-maska-row-text">Открыть core.txt</div><button class="dt-btn">Открыть</button></div></div></div>`;
    }

    // Motion: kit.txt's curves, worked out by hand since CSS transitions are off
    function bezier(x1, y1, x2, y2) {
        const at = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
        return x => {
            if (x <= 0) return 0;
            if (x >= 1) return 1;
            let lo = 0, hi = 1;
            for (let i = 0; i < 30; i++) {
                const mid = (lo + hi) / 2;
                if (at(x1, x2, mid) < x) lo = mid;
                else hi = mid;
            }
            return at(y1, y2, (lo + hi) / 2);
        };
    }

    const EASE_OUT = bezier(0, 0, 0, 1);
    const EASE = bezier(0.25, 0.1, 0.25, 1);
    const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1);
    const SERVERS = bezier(0.22, 0.8, 0.3, 1);
    const LYRIC_MOVE = bezier(0.23, 1, 0.32, 1);
    const LYRIC_FADE = bezier(0.33, 1, 0.68, 1);
    // kit.txt motion.spring.shape, sampled as in islands.css
    const SPRING_POINTS = [0, 0.073, 0.23, 0.412, 0.587, 0.734, 0.849, 0.93, 0.984, 1.015, 1.031, 1.035, 1.033, 1.028, 1.021, 1.015, 1.01, 1.006, 1.003, 1.001, 1, 0.999, 0.999, 0.999, 1];
    function SPRING(x) {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        const p = x * (SPRING_POINTS.length - 1), i = Math.floor(p);
        return SPRING_POINTS[i] + (SPRING_POINTS[i + 1] - SPRING_POINTS[i]) * (p - i);
    }

    const DUR = 0.167;
    const clamp01 = u => Math.min(1, Math.max(0, u));
    const smooth = u => (u = clamp01(u), u * u * (3 - 2 * u));

    // A value with CSS transitions: it starts at `from` and every change animates from wherever it was then
    function animated(t, from, changes) {
        const valueAt = (c, u) => c.start + (c.to - c.start) * c.ease(clamp01((u - c.at - (c.delay ?? 0)) / c.dur));
        let current = null;
        for (const c of changes) {
            if (c.at > t) break;
            current = { ...c, start: current ? valueAt(current, c.at) : from };
        }
        return current ? valueAt(current, t) : from;
    }

    // The cursor's way through key points [t, x, y, …], easing in and out between them
    function track(t, keys) {
        if (t <= keys[0][0]) return keys[0].slice(1);
        for (let i = 0; i + 1 < keys.length; i++) {
            const [t0, x0, y0] = keys[i], [t1, x1, y1] = keys[i + 1];
            if (t > t1) continue;
            const u = smooth((t - t0) / Math.max(0.001, t1 - t0));
            return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u];
        }
        return keys[keys.length - 1].slice(1);
    }

    // The middle of an element in the stage, moved by dx, dy
    function at(sel, dx = 0, dy = 0) {
        const el = typeof sel === "string" ? $(sel) : sel;
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2 + dx, r.top + r.height / 2 + dy];
    }

    // The bars over a playing cover (links.css, maska-links-eq): 0.3 to 1 and back, each at its own pace
    function eq(bars, t, cycles, delays, low, dur) {
        bars.forEach((bar, i) => {
            const period = dur * cycles[i];
            const phase = (((t - dur * delays[i]) % period) + period) % period / period;
            const u = EASE_IN_OUT(phase < 0.5 ? phase * 2 : 2 - phase * 2);
            bar.style.transform = `scaleY(${low + (1 - low) * u})`;
        });
    }

    const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

    function pop(el, t, opened, origin) {
        const p = SPRING((t - opened) / DUR);
        el.style.opacity = String(Math.min(1, p));
        el.style.transform = `translateY(${6 * (1 - p)}px) scale(${0.96 + 0.04 * p})`;
        if (origin) el.style.transformOrigin = origin;
    }

    // What every scene shares: the music line, the Steam line, the maska at the edge
    function common(t, { songAt, peekOut = [], blinkAt = [] }) {
        eq($$("#media-eq i"), t, [4.6, 6.2, 5.1, 5.8], [-1.2, -3.1, -0.4, -2.3], 0.3, DUR);
        $("#media-progress").style.setProperty("--value", String(songAt / SONG_LENGTH));
        const steam = 0.64 + t * 0.004;
        $("#steam-progress").style.setProperty("--value", String(steam));
        $("#steam-sub").textContent = `Steam · ${Math.round(steam * 100)}% · ${(12.4 + Math.sin(t * 2) * 0.6).toFixed(1).replace(".", ",")} МБ/с`;

        // peek.css: 24 of its 56 px show; while the server list is out it goes behind the edge
        const changes = peekOut.map(([when, out]) => ({ at: when, to: out ? 1 : 0, dur: 0.25, ease: EASE_OUT }));
        const fades = peekOut.map(([when, out]) => ({ at: when, to: out ? 0 : 1, dur: DUR, ease: EASE_OUT }));
        const out = animated(t, 0, changes);
        const peek = $("#peek");
        peek.style.transform = `translateX(${-32 - 24 * out}px)`;
        peek.style.opacity = String(animated(t, 1, fades));
        const closed = blinkAt.some(b => t >= b && t < b + 0.14);
        if (peek.dataset.closed !== String(closed)) {
            peek.dataset.closed = String(closed);
            $("#peek-sprite").innerHTML = sprite("maska", 56, closed);
        }
    }

    function guilds(t, openAt, closeAt) {
        // servers.css: opens in 0.2 s, closes 0.3 s after the pointer leaves; the icons fade in after 0.06 s
        const open = animated(t, 0, [
            { at: openAt, to: 1, dur: 0.2, ease: SERVERS },
            { at: closeAt, to: 0, dur: 0.2, ease: SERVERS, delay: 0.3 }
        ]);
        const shown = animated(t, 0, [
            { at: openAt, to: 1, dur: 0.2, ease: EASE, delay: 0.06 },
            { at: closeAt, to: 0, dur: 0.18, ease: EASE, delay: 0.3 }
        ]);
        $("#guilds").style.width = `${16 + 56 * open}px`;
        $$("#guild-list > *").forEach(el => { el.style.opacity = String(shown); });
    }

    // Every scene: its size, its length, state(t) that sets the page for a moment and prepare() that works out
    // where the cursor goes, measured on the page itself
    const SCENES = {
        hero: {
            width: 880, height: 540, seconds: 5.2,
            prepare() {
                const icon = at("#guild-hover .guild-icon", 4, 6);
                this.keys = [[0, 600, 330], [0.3, 600, 330], [1.0, 27, 300], [1.3, 27, 300], [1.85, ...icon], [2.95, ...icon], [3.8, 600, 330]];
            },
            state(t) {
                guilds(t, 1.0, 3.0);
                common(t, { songAt: 40 + t, peekOut: [[1.0, true], [3.0, false]], blinkAt: [4.4] });

                const hover = t >= 1.85 && t < 2.95;
                $("#guild-hover").classList.toggle("hover", hover);
                const tip = $("#tooltip");
                if (t >= 1.95 && t < 2.95) {
                    const [x, y] = at("#guild-hover .guild-icon");
                    const win = $("#win").getBoundingClientRect();
                    tip.style.left = `${x - win.left + 32}px`;
                    tip.style.top = `${y - win.top - 16}px`;
                    tip.style.transformOrigin = "left center";
                    pop(tip, t, 1.95);
                } else tip.style.opacity = "0";
            }
        },

        music: {
            width: 880, height: 540, seconds: 6, clip: { x: 0, y: 0, width: 620, height: 540 },
            clicks: [1.0, 4.0, 5.45],
            prepare() {
                this.state(2);
                const bar = $("#seek").getBoundingClientRect();
                const xAt = p => bar.left + bar.width * p;
                const y = bar.top + bar.height / 2 + 4;
                const [lx, ly] = at("#media-line .vc-maska-links-title", 0, 2);
                const from = xAt(41 / SONG_LENGTH), to = xAt(62 / SONG_LENGTH);
                this.keys = [[0, 520, 330], [0.25, 520, 330], [0.95, lx, ly], [3.3, lx, ly], [3.85, from, y], [4.0, from, y],
                    [4.45, to, y], [4.75, to, y], [5.4, 480, 210], [6, 480, 210]];
            },
            state(t) {
                const opened = 1.0, closed = 5.5, press = 4.0, release = 4.55, to = 62;
                const songAt = t < release ? 37 + t : to + (t - release);
                guilds(t, 99, 99);
                common(t, { songAt, blinkAt: [0.6] });

                const shown = t >= opened && t < closed;
                document.body.classList.toggle("card", shown);
                $("#media-line").setAttribute("aria-expanded", String(shown));
                const card = $("#card");
                card.style.setProperty("--maska-track", TRACK_COLOR);
                $("#media-line").style.setProperty("--maska-track", TRACK_COLOR);

                // The card sits over the line, as wide as the panel, 8 px above it
                const line = $("#media-line").getBoundingClientRect();
                const panel = $("#panels").getBoundingClientRect();
                card.style.width = `${panel.width}px`;
                card.style.left = `${panel.left}px`;
                card.style.top = `${line.top - 8 - card.offsetHeight}px`;
                if (shown) pop(card, t, opened, "bottom center");

                // The bar: dragged from where it is to a later place, then the player goes on from there
                const startPart = (37 + press) / SONG_LENGTH, endPart = to / SONG_LENGTH;
                const dragging = t >= press && t < release;
                const part = dragging ? startPart + (endPart - startPart) * smooth((t - press) / 0.45) : songAt / SONG_LENGTH;
                $("#card-progress").style.setProperty("--value", String(part));
                $("#card-progress").style.height = `${3 + 2 * animated(t, 0, [{ at: 3.75, to: 1, dur: 0.15, ease: EASE }, { at: 4.9, to: 0, dur: 0.15, ease: EASE }])}px`;
                $("#card-time").textContent = `${clock(part * SONG_LENGTH)} / ${clock(SONG_LENGTH)}`;

                lyrics(t, opened, songAt);
            }
        },

        aura: {
            width: 880, height: 540, seconds: 6.2, body: "call",
            clicks: [0.9, 2.0, 3.0, 3.8, 4.6, 5.9],
            prepare() {
                this.state(2.5);
                const btn = at("#aura-btn", 2, 4);
                const pad = at($$("#aura-body .vc-maska-aura-pad")[1], -30, 4);
                const effects = at("#deck [data-tab=effects]", 0, 4), party = at("#deck [data-tab=party]", 0, 4);
                this.state(3.5);
                const chip = at($$("#aura-body .vc-maska-aura-chip")[1], 0, 4);
                this.keys = [[0, 520, 300], [0.2, 520, 300], [0.85, ...btn], [1.4, ...btn], [1.95, ...pad], [2.4, ...pad], [2.95, ...effects],
                    [3.3, ...effects], [3.75, ...chip], [4.15, ...chip], [4.55, ...party], [5.2, ...party], [5.85, ...btn], [6.2, ...btn]];
            },
            state(t) {
                const opened = 0.9, closed = 5.9, padAt = 2.0, effectsTab = 3.0, effectAt = 3.8, partyTab = 4.6;
                guilds(t, 99, 99);
                common(t, { songAt: 40 + t, blinkAt: [3.3] });

                const shown = t >= opened && t < closed;
                document.body.classList.toggle("deck", shown);
                const tab = t < effectsTab ? "sounds" : t < partyTab ? "effects" : "party";
                const playing = t >= padAt, effect = t >= effectAt;
                $("#aura-dot").style.display = playing || effect ? "" : "none";
                $("#aura-btn").classList.toggle("pressed", shown);

                const deck = $("#deck");
                deck.style.height = `${Math.min(430, $("#win").offsetHeight * 0.7)}px`;
                $("#aura-status").textContent = [effect && "Эффект: Робот", playing && "Играет: Барабанная дробь"].filter(Boolean).join(" · ") || "Готова";
                $$("#deck [role=tab]").forEach(b => {
                    b.setAttribute("aria-selected", String(b.dataset.tab === tab));
                    const busy = b.dataset.tab === "sounds" ? playing : b.dataset.tab === "effects" && effect;
                    b.querySelector("i").style.display = busy ? "" : "none";
                });
                const body = $("#aura-body");
                if (body.dataset.tab !== tab + playing + effect) {
                    body.dataset.tab = tab + playing + effect;
                    body.innerHTML = auraBody(tab, playing, effect);
                }
                const switched = tab === "effects" ? effectsTab : tab === "party" ? partyTab : opened;
                body.style.opacity = String(EASE_OUT(clamp01((t - switched) / (DUR * 0.7))));
                $$("#aura-body .vc-maska-aura-eq i").forEach((bar, i) => {
                    eq([bar], t, [5], [[0, -1.5, -3][i]], 0.35, DUR);
                });

                // aura.tsx: over the button, its right edge on the panel's right edge, never past the window
                const button = $("#aura-btn").getBoundingClientRect();
                const panel = $("#panels").getBoundingClientRect();
                const win = $("#win").getBoundingClientRect();
                const left = Math.max(win.left + 8, panel.right - deck.offsetWidth);
                const top = Math.max(win.top + 8, button.top - 8 - deck.offsetHeight);
                deck.style.left = `${left}px`;
                deck.style.top = `${top}px`;
                if (shown) pop(deck, t, opened, `${button.left + button.width / 2 - left}px bottom`);
            }
        },

        settings: {
            width: 880, height: 960, still: true, body: "settings",
            state() { }
        }
    };

    function auraBody(tab, playing, effect) {
        if (tab === "sounds") {
            return `<div class="vc-maska-aura-pads">${PADS.map((p, i) => {
                const on = playing && i === 1;
                return `<button class="vc-maska-aura-pad" aria-pressed="${on}">${on
                    ? '<span class="vc-maska-aura-eq"><i></i><i></i><i></i></span>'
                    : `<span class="vc-maska-aura-swatch" style="background:${padColor(p)}"></span>`}<span class="vc-maska-aura-pad-name">${p}</span></button>`;
            }).join("")}</div>${playing ? '<button class="dt-btn vc-maska-aura-wide">Остановить всё</button>' : ""}`;
        }
        if (tab === "effects") {
            return `<div class="vc-maska-aura-chips"><button class="vc-maska-aura-chip" aria-pressed="${!effect}">Без эффекта</button>${EFFECTS.map((e, i) =>
                `<button class="vc-maska-aura-chip" aria-pressed="${effect && i === 0}">${e}</button>`).join("")}</div>`;
        }
        return `<div class="vc-maska-aura-card vc-maska-aura-card--main vc-maska-aura-call-card"><h4>Через звонок</h4>
            <div class="vc-maska-hint">Друзья в звонке слышат сайт через демонстрацию, сайт слышит звонок. IP никому не видны</div>
            <div class="dt-seg vc-maska-aura-tabs" role="radiogroup"><button role="radio" aria-checked="false">В браузере</button><button role="radio" aria-checked="true">В окне aura.txt</button></div>
            <button class="dt-btn dt-btn--primary vc-maska-aura-wide">Включить</button></div>
            <div class="vc-maska-aura-card"><button class="vc-maska-aura-fold" aria-expanded="false"><h4>По коду</h4><span class="vc-maska-aura-unsafe">небезопасно</span><span class="vc-maska-aura-chevron"></span></button></div>`;
    }

    // links.tsx LyricsView: a line counts 0.3 s early; the strip slides so the current line is in the middle
    // (620 ms), the old line fades to 0.3 in 520 ms and the new one up in 380 ms. Placed at once when the card opens
    function lyrics(t, opened, songAt) {
        const list = $("#lyrics");
        if (!list.children.length) list.innerHTML = LYRICS.map(([, text]) => `<div class="vc-maska-links-lyric">${text}</div>`).join("");
        const rows = [...list.children];
        const half = list.parentElement.clientHeight / 2;
        const target = i => (i < 0 ? half : half - (rows[i].offsetTop + rows[i].offsetHeight / 2));
        const current = s => {
            let c = -1;
            LYRICS.forEach(([when], i) => { if (when <= s + 0.3) c = i; });
            return c;
        };
        // the song's second at a time of the scene, the same way the scene works it out
        const song = u => (u < 4.55 ? 37 + u : 62 + (u - 4.55));

        const changes = [];
        let last = current(song(opened));
        for (let u = opened; u <= t + 1e-9; u += 0.01) {
            const c = current(song(u));
            if (c !== last) changes.push({ at: u, from: last, to: c });
            last = c;
        }
        const first = current(song(opened));
        list.style.transform = `translateY(${animated(t, target(first), changes.map(c => ({ at: c.at, to: target(c.to), dur: DUR * 3.71, ease: LYRIC_MOVE })))}px)`;
        const now = changes.length ? changes[changes.length - 1].to : first;
        rows.forEach((row, i) => {
            const fades = changes.filter(c => c.from === i || c.to === i).map(c => ({
                at: c.at, to: c.to === i ? 1 : 0.3, dur: DUR * (c.to === i ? 2.28 : 3.11), ease: LYRIC_FADE
            }));
            row.style.opacity = String(animated(t, i === first ? 1 : 0.3, fades));
            if (i === now) row.dataset.current = "";
            else delete row.dataset.current;
        });
    }

    function show(sceneName) {
        const scene = SCENES[sceneName];
        const stage = $("#stage");
        stage.style.width = `${scene.width}px`;
        stage.style.height = `${scene.height}px`;
        const win = $("#win");
        win.style.width = `${scene.width - 40}px`;
        win.style.height = `${scene.height - 40}px`;
        document.body.className = scene.body ?? "";
        // islands.css lays the sidebar out with !important; the settings have none
        $("#sidebar").style.setProperty("display", scene.body === "settings" ? "none" : "grid", "important");
        $("#cursor").style.display = scene.still ? "none" : "";

        $$("[data-sprite]").forEach(el => { el.innerHTML = sprite(el.dataset.sprite, Number(el.dataset.size)); });
        $$("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon, el.tagName === "I" && !el.closest(".vc-maska-links-paste") ? 20 : 16); });
        $$(".vbtn[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon, 20); });
        $$(".cover-art").forEach(el => { el.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(COVER)}")`; });
        $("#settings-page").innerHTML = settingsPage();
        scene.prepare?.();
        return { width: scene.width, height: scene.height, seconds: scene.seconds ?? 0, still: !!scene.still, clip: scene.clip ?? null };
    }

    function frame(sceneName, t) {
        const scene = SCENES[sceneName];
        scene.state(t);
        if (!scene.keys) return null;
        const pos = track(t, scene.keys);
        const pressed = (scene.clicks ?? []).some(c => t >= c && t < c + 0.1);
        const cursor = $("#cursor");
        cursor.style.transform = `translate(${pos[0] - 2}px, ${pos[1] - 2}px) scale(${pressed ? 0.85 : 1})`;
        return { x: pos[0], y: pos[1] };
    }

    window.maskaDemo = { show, frame, scenes: Object.keys(SCENES) };
})();
