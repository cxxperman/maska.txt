/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Runs maska-lite.js against the live dev.txt hub (core.txt on 127.0.0.1:42080) with a stand-in `phoenix` object.
// Not part of the build. Node 22+:  node maska-lite/test/run.mjs
// The plugin is loaded as app "maska-lite-test" (with its topic renamed to match, the hub lets an app publish only
// under its own name), so it never pushes out a real Maska: two clients with one app name replace each other.

import { readFileSync } from "fs";
import { runInThisContext } from "vm";

const HUB = "http://127.0.0.1:42080/hub/http";
const APP = "maska-lite-test";
const TOPIC = APP + ".voice";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

// The hub name and topic the plugin uses, each exactly once, or nothing runs
let source = readFileSync(new URL("../maska-lite.js", import.meta.url), "utf8");
for (const [from, to] of [["app: \"maska\",", `app: "${APP}",`], ["state(\"maska.voice\",", `state("${TOPIC}",`]]) {
    const found = source.split(from).length - 1;
    if (found !== 1) {
        console.error(`maska-lite.js has ${found} × ${from} instead of one: not run, it could take the real Maska's place in the hub`);
        process.exit(1);
    }
    source = source.replace(from, to);
}

function check(what, ok) {
    console.log((ok ? "  ok    " : "  FAIL  ") + what);
    if (!ok) failed++;
}

async function until(what, test, ms = 6000) {
    const end = Date.now() + ms;
    while (Date.now() < end && !test()) await sleep(25);
    check(what, !!test());
}

async function post(body) {
    const r = await fetch(HUB, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => null) };
}

// A second tiny hub client that watches what Maska-lite says; it sends commands only to the test's own Maska-lite
function observer() {
    const seen = { apps: [], voice: [], results: [] };
    let client = null;
    let stopped = false;
    const take = list => {
        for (const m of list ?? []) {
            if (m.type === "state" && m.topic === "hub.apps") seen.apps = m.data ?? [];
            else if (m.type === "state" && m.topic === TOPIC) seen.voice.push(m.data);
            else if (m.type === "result") seen.results.push(m);
        }
    };
    return {
        seen,
        async start() {
            const r = await post({ client: null, messages: [{ type: "hello", v: 1, app: "maska-lite-check", name: "Maska-lite check", version: "0", commands: [] }, { type: "subscribe", topics: ["hub.apps", TOPIC] }] });
            if (r.status !== 200) throw new Error("observer hello: HTTP " + r.status);
            client = r.json.client;
            for (const m of r.json.messages ?? []) if (m.type === "welcome") seen.apps = m.apps ?? [];
            take(r.json.messages);
            (async () => {
                while (!stopped) {
                    const g = await fetch(HUB + "?client=" + encodeURIComponent(client)).catch(() => null);
                    if (stopped || !g || g.status !== 200) return;
                    take((await g.json()).messages);
                }
            })();
        },
        async send(message) {
            take((await post({ client, messages: [message] })).json?.messages);
        },
        async stop() {
            stopped = true;
            await post({ client, messages: [{ type: "bye" }] });
        }
    };
}

// What the plugin did through the stand-in
const did = { hellos: [], byes: 0, css: [], cleared: 0, discord: [], logs: [], commands: [], unload: [], send: {}, storage: new Map(), sql: 0, openGets: 0, maxOpenGets: 0, liveFocus: [] };
// Discord's status as the stand-in keeps it, and how many requests to refuse first, as Phoenix does before its own first one
const account = { status: "online", refuse: 0 };
let themeFiles = [];
const specs = {};
const values = {};
const listeners = new Map();
const switches = [];
const gateway = {};
for (const name of ["ready", "readySupplemental", "voiceStateUpdate", "voiceStateUpdateBatch", "guildCreate", "callCreate", "callDelete", "passiveUpdateV2"]) gateway[name] = { name };

const emit = (name, payload) => {
    for (const listener of listeners.get(gateway[name]) ?? []) listener(payload);
};
const setSetting = (key, value) => {
    values[key] = value;
    specs[key].onChange?.(value);
};
const inside = expression => runInThisContext(expression);

/** @param {string} text */
function withoutFocus(text) {
    // core.txt's real Do Not Disturb stays out: the test plays core.family itself
    try {
        const json = JSON.parse(text);
        if (!Array.isArray(json?.messages)) return text;
        const family = m => m?.type === "state" && m.topic === "core.family";
        did.liveFocus.push(...json.messages.filter(family).map(m => m.data?.focus));
        json.messages = json.messages.filter(m => !family(m));
        return JSON.stringify(json);
    } catch {
        return text;
    }
}

function refuse(what) {
    if (account.refuse <= 0) return;
    account.refuse--;
    did.discord.push(what + " refused");
    throw new Error("NoSession");
}

globalThis.phoenix = {
    async fetch(url, init = {}) {
        if (init.method === "POST") {
            const body = JSON.parse(init.body);
            if (body.messages.some(m => m.type === "hello" && m.app !== APP)) {
                console.error("The plugin said hello as something other than " + APP + ": stopped before it reached the hub");
                process.exit(1);
            }
        }
        const get = init.method !== "POST";
        if (get) did.maxOpenGets = Math.max(did.maxOpenGets, ++did.openGets);
        try {
            // Node's fetch sends no Origin header, like Phoenix's own HTTP stack
            const r = await fetch(url, { method: init.method, headers: init.headers, body: init.body == null || typeof init.body === "string" ? init.body : JSON.stringify(init.body) });
            const text = withoutFocus(await r.text());
            if (init.method === "POST") {
                const body = JSON.parse(init.body);
                if (body.messages.some(m => m.type === "hello")) did.hellos.push({ status: r.status, client: JSON.parse(text || "{}").client });
                if (body.messages.some(m => m.type === "bye")) did.byes++;
            }
            return { status: r.status, ok: r.ok, text: () => text, json: () => JSON.parse(text) };
        } finally {
            if (get) did.openGets--;
        }
    },
    sleep,
    storage: {
        get: key => did.storage.get(key),
        set: (key, value) => void did.storage.set(key, value),
        delete: key => void did.storage.delete(key),
        keys: () => [...did.storage.keys()]
    },
    settings: {
        define(schema) {
            for (const [key, spec] of Object.entries(schema)) {
                specs[key] = spec;
                if ("default" in spec) values[key] = spec.default;
            }
            return values;
        }
    },
    log: {
        debug: (...a) => did.logs.push(a.join(" ")),
        info: (...a) => did.logs.push(a.join(" ")),
        warn: (...a) => did.logs.push("WARN " + a.join(" ")),
        error: (...a) => did.logs.push("ERROR " + a.join(" "))
    },
    onUnload: cleanup => did.unload.push(cleanup),
    onAccountSwitch: handler => void switches.push(handler),
    gateway: {
        ...gateway,
        onSend(op, handler) {
            did.send[op] = handler;
            return () => delete did.send[op];
        }
    },
    on(sig, listener) {
        listeners.set(sig, [...listeners.get(sig) ?? [], listener]);
    },
    themes: {
        supported: () => true,
        list: () => themeFiles,
        setCss(css) {
            did.css.push(css);
            return true;
        },
        clear: () => void did.cleared++
    },
    stores: {
        async sql() {
            did.sql++;
            return [];
        }
    },
    discord: {
        async me() {
            return { id: "42" };
        },
        async get(path) {
            refuse("GET");
            did.discord.push("GET " + path);
            const text = JSON.stringify({ status: account.status });
            return { status: 200, ok: true, text: () => text, json: () => JSON.parse(text) };
        },
        async patch(path, body) {
            refuse("PATCH");
            did.discord.push("PATCH " + JSON.stringify(body));
            account.status = body.status;
            return { status: 200, ok: true, text: () => "{}", json: () => ({}) };
        }
    },
    commands: { register: command => void did.commands.push(command.name) },
    ui: { toast() { } }
};

// 0. Is the hub there?
const watch = observer();
try {
    await watch.start();
} catch (e) {
    console.log("No dev.txt hub on 127.0.0.1:42080 (" + e.message + "): core.txt is not running, nothing checked");
    process.exit(2);
}
const realMaska = watch.seen.apps.some(a => a.app === "maska");
console.log("Hub apps: " + watch.seen.apps.map(a => a.app + " " + a.version).join(", "));

// 1. Start: hello gets a client id, the palette goes on, the debug command is there
const started = Date.now();
runInThisContext(source, { filename: "maska-lite.js" });
const handle = inside("handle");
const lastVoice = () => watch.seen.voice.at(-1);
await until("hello got a client id from the hub", () => did.hellos.some(h => h.status === 200 && typeof h.client === "string"));
await until("hub online is logged", () => did.logs.includes("dev.txt hub: online"));
await until(`hub.apps lists ${APP} as Maska 0.1.0 with no commands`, () => watch.seen.apps.some(a => a.app === APP && a.name === "Maska" && a.version === "0.1.0" && a.commands.length === 0));
check("the dev.txt palette is applied", did.css.some(c => c.includes("--bg-primary: #272727") && c.includes("--radius-scale: 1.3")));
check("/maska-lite-debug is registered", did.commands.includes("maska-lite-debug"));
check("op 4 is watched", typeof did.send[4] === "function");
check("the account switch is followed", switches.length === 1);
for (const name of ["ready", "readySupplemental", "voiceStateUpdate", "passiveUpdateV2", "callDelete"]) check(name + " is listened to", listeners.has(gateway[name]));
await until("maska.voice out of a call is published", () => watch.seen.voice.some(v => v?.inCall === false));

// 2. Joining voice: what the client sends as op 4 reaches other apps as maska.voice
emit("ready", { v: 9, user: { id: "42" }, session_id: "S1" });
emit("ready", { v: 9, user: { id: "43" }, session_id: "S43" });
check("a background account's READY does not take the front's place", inside("me") === "42");
const ret = did.send[4]({ guild_id: "G1", channel_id: "123", self_mute: true, self_deaf: false });
check("op 4 passes on unchanged", ret === undefined);
await until("maska.voice in a call reaches a subscriber", () => watch.seen.voice.some(v => v?.inCall === true && v.mute === true && v.deaf === false && v.since > 0));
console.log("    maska.voice: " + JSON.stringify(lastVoice()));
await sleep(300);
const sent = watch.seen.voice.length;
did.send[4]({ guild_id: "G1", channel_id: "123", self_mute: true, self_deaf: false });
await sleep(500);
check("the same op 4 again sends nothing", watch.seen.voice.length === sent);
const { since } = lastVoice();

// 3. People, keyed by server: the server's state for you, a bot in two servers, deltas, the login baseline
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "123", user_id: "42", session_id: "S1", self_mute: true, self_stream: true, member: { nick: "Me" } });
await until("your own stream sets the top-level stream", () => lastVoice()?.stream === true && lastVoice().people.some(p => p.me && p.stream && p.name === "Me"));
check("your own state from the server keeps the call", lastVoice()?.since === since && lastVoice().users === 1);
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "123", user_id: "77", member: { nick: "Bot" } });
emit("voiceStateUpdate", { guild_id: "G2", channel_id: "999", user_id: "77", member: { nick: "Bot" } });
await until("a bot in voice in another server too stays in your call", () => lastVoice()?.users === 2 && lastVoice().people.some(p => p.id === "77"));
emit("voiceStateUpdate", { guild_id: "G2", channel_id: null, user_id: "77" });
await sleep(200);
check("the bot leaving the other server leaves it in your call", lastVoice()?.users === 2 && inside("voiceUsers.has('G1:77') && !voiceUsers.has('G2:77')"));
emit("passiveUpdateV2", { guild_id: "G1", updated_voice_states: [{ user_id: "88", channel_id: "123", member: { nick: "Passive" } }], removed_voice_states: [] });
await until("a passive update adds someone", () => lastVoice()?.users === 3);
emit("passiveUpdateV2", { guild_id: "G1", updated_voice_states: [], removed_voice_states: ["88"] });
await until("a passive update removes them", () => lastVoice()?.users === 2);

let queries = did.sql;
emit("passiveUpdateV2", { guild_id: "G3", updated_voice_states: Array.from({ length: 200 }, (_, i) => ({ user_id: String(1000 + i), channel_id: "elsewhere" })), removed_voice_states: [] });
await sleep(300);
check("200 nameless people elsewhere cost no name lookups", did.sql === queries);
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "123", user_id: "99" });
await until("a nameless person in your call is looked up", () => did.sql > queries);
await sleep(300);
queries = did.sql;
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "123", user_id: "99", self_mute: true });
await sleep(300);
check("and only once", did.sql === queries);

emit("readySupplemental", { guilds: [{ id: "G1", voice_states: [{ user_id: "42", channel_id: "123", session_id: "S1", self_mute: true, self_stream: true }, { user_id: "55", channel_id: "123", member: { nick: "Late" } }] }] });
await until("READY_SUPPLEMENTAL replaces its servers' people", () => lastVoice()?.users === 2 && lastVoice().people.map(p => p.id).sort().join() === "42,55");
check("and keeps the servers it does not list", inside("voiceUsers.has('G3:1000')"));
emit("voiceStateUpdate", { channel_id: "DM1", user_id: "66" });
check("a DM call's person is kept under 0", inside("voiceUsers.has('0:66')"));
emit("callDelete", { channel_id: "DM1", unavailable: true });
check("an unavailable call is kept", inside("voiceUsers.has('0:66')"));
emit("callDelete", { channel_id: "DM1" });
check("a deleted call takes its people", !inside("voiceUsers.has('0:66')"));

// 4. Your call as the server has it: a move, another device, another device leaving, a session learnt late
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "124", user_id: "42", session_id: "S1", self_mute: true });
await until("a move by the server is followed", () => inside("voice.channel") === "124" && lastVoice()?.inCall === true && lastVoice().users === 1 && lastVoice().since !== since);
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "555", user_id: "42", session_id: "PHONE" });
await until("another device taking the call ends this one", () => lastVoice()?.inCall === false && lastVoice().stream === false);
did.send[4]({ guild_id: "G1", channel_id: "123", self_mute: false, self_deaf: false });
await until("op 4 joins again", () => lastVoice()?.inCall === true);
emit("voiceStateUpdate", { guild_id: "G9", channel_id: null, user_id: "42", session_id: "PHONE" });
await sleep(200);
check("another device leaving does not end it", lastVoice()?.inCall === true);
for (const handler of switches) handler("44");
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "321", user_id: "44", session_id: "S44" });
await sleep(200);
check("with no session known, a state op 4 did not ask for is not taken as yours", inside("voice.channel") === "123");
did.send[4]({ guild_id: "G1", channel_id: "321", self_mute: false, self_deaf: false });
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "321", user_id: "44", session_id: "S44" });
check("the session is learnt from the answer to op 4", inside("sessions.get('44')") === "S44");
emit("voiceStateUpdate", { guild_id: "G1", channel_id: "322", user_id: "44", session_id: "S44" });
await until("and then followed", () => inside("voice.channel") === "322");
for (const handler of switches) handler("42");
check("the account switch moves me", inside("me") === "42");
did.send[4]({ guild_id: null, channel_id: null, self_mute: false, self_deaf: false });
await until("op 4 leaves", () => lastVoice()?.inCall === false);

// 5. Do Not Disturb from core.txt, played by the test; Discord refuses the first two requests
console.log("    core.txt's own focus, kept out of the test: " + (did.liveFocus.join(", ") || "none"));
const patches = () => did.discord.filter(d => d.startsWith("PATCH ") && !d.endsWith("refused")).length;
account.refuse = 2;
handle({ type: "state", topic: "core.family", data: { focus: true } });
await until("focus on: dnd after two refusals", () => account.status === "dnd", 15000);
check("the status before is kept", did.storage.get("focusSaved") === "online");
check("two refusals, then it went through", did.discord.filter(d => d.endsWith("refused")).length === 2);
check("the retry is logged once, as a warning", did.logs.filter(l => l.startsWith("WARN Do Not Disturb")).length === 1);
handle({ type: "state", topic: "core.family", data: { focus: false } });
await until("focus off: the status comes back", () => account.status === "online" && !did.storage.has("focusSaved"));

let before = patches();
handle({ type: "state", topic: "core.family", data: { focus: true } });
handle({ type: "state", topic: "core.family", data: { focus: false } });
await sleep(1000);
check("on and off at once: nothing changes", account.status === "online" && !did.storage.has("focusSaved") && patches() === before);

handle({ type: "state", topic: "core.family", data: { focus: true } });
await until("focus on again: dnd", () => account.status === "dnd");
setSetting("familyFocus", false);
await until("the switch off brings the status back", () => account.status === "online" && !did.storage.has("focusSaved"));
setSetting("familyFocus", true);
await until("the switch on during focus: dnd at once", () => account.status === "dnd" && did.storage.get("focusSaved") === "online");
handle({ type: "state", topic: "core.family", data: { focus: false } });
await until("focus off: back again", () => account.status === "online");

account.status = "dnd";
before = patches();
handle({ type: "state", topic: "core.family", data: { focus: true } });
await sleep(500);
handle({ type: "state", topic: "core.family", data: { focus: false } });
await sleep(500);
check("a dnd that was there is left alone and not brought back", account.status === "dnd" && patches() === before && !did.storage.has("focusSaved"));
account.status = "online";
console.log("    Discord calls: " + did.discord.length);

// 6. The palette: a theme file the user picked wins
const css = did.css.length;
themeFiles = [{ id: "mine.theme.css", name: "Mine", authors: [], active: true }];
handle({ type: "state", topic: "hub.theme", data: { accent: "#123456" } });
check("hub.theme does not take the look from a picked theme", did.css.length === css);
setSetting("theme", false);
check("the switch off does not clear a picked theme", did.cleared === 0);
themeFiles = [];
setSetting("theme", true);
check("with no theme picked the palette comes back, with the accent", did.css.length === css + 1 && did.css.at(-1).includes("--accent-color: #123456"));
setSetting("theme", false);
check("the switch off clears maska's own palette", did.cleared === 1);
setSetting("theme", true);

// 7. A GET held past 12 s is overtaken, and what comes after still arrives
await sleep(Math.max(0, started + 14000 - Date.now()));
check("a held GET was overtaken by the next one", did.maxOpenGets >= 2);
check("the link never dropped", !did.logs.includes("dev.txt hub: offline"));
await watch.send({ type: "command", id: "t1", to: APP, name: "voice.mute", args: { on: true } });
await until("a command gets ok:false, unsupported", () => watch.seen.results.some(r => r.id === "t1" && r.ok === false && r.error === "unsupported"), 4000);

// 8. Unload: bye, Sunbird takes the palette back itself, Maska-lite leaves the hub
for (const cleanup of did.unload) cleanup();
await until("bye is sent", () => did.byes === 1, 3000);
check("unloading leaves the palette to Sunbird", did.cleared === 1);
await until(APP + " leaves hub.apps", () => !watch.seen.apps.some(a => a.app === APP), 4000);
check("a real Maska that was connected still is", !realMaska || watch.seen.apps.some(a => a.app === "maska"));
check("no errors logged", !did.logs.some(l => l.startsWith("ERROR")));
console.log("    log: " + did.logs.join(" | "));

await watch.stop();
console.log(failed ? failed + " check(s) FAILED" : "All checks passed");
process.exit(failed ? 1 : 0);
