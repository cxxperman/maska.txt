// @description Maska-lite: Discord Phoenix in the dev.txt family. Calls for other dev.txt apps, Do Not Disturb from core.txt, the dev.txt palette
// @version 0.1.0
// @author dev.txt
// @permissions gateway gateway-send http discord
// @platform desktop
// @ts-check
/// <reference path="./phoenix.d.ts" />

// A light port of the Vencord plugin Maska (src/plugins/maska.desktop) to Sunbird. The hub client is hub.ts
// rewritten for phoenix.fetch and phoenix.sleep, QuickJS has no timers.

const VERSION = "0.1.0";
const HUB = "http://127.0.0.1:42080/hub/http";
const PROTOCOL = 1;
const RETRY_MIN = 1000;
const RETRY_MAX = 15000;
// a link cut sooner than this was not a hub restart: most likely another "maska" took the name
const LIVED = 30000;
// Phoenix's HTTP stack gives up on a reply after 15 s, the hub holds a poll for up to 20 s
const POLL_OVERLAP = 12000;
const FOCUS_RETRY_MIN = 2000;
const FOCUS_RETRY_MAX = 30000;

// Windows 11 dark, the kit.txt tokens Maska's solid.css uses (maska.css, kit.css); the translucent ones are
// flattened onto --dt-surface (#272727) because a theme slot takes one colour
const PALETTE = [
    "--bg-tertiary: #202020", // --dt-bg
    "--bg-secondary: #242424", // halfway between --dt-bg and --dt-surface
    "--bg-primary: #272727", // --dt-surface
    "--bg-elevated: #2c2c2c", // --dt-raised
    "--text-normal: #ffffff", // --dt-label
    "--text-muted: #9d9d9d", // --dt-label-3, white at 0.544
    "--ui-border-color: #393939", // --dt-separator, white at 0.0837
    // a multiplier on Discord's own corner radii (0 to 2.5): its usual 6px become about 8px, kit.txt's --dt-radius-block
    "--radius-scale: 1.3"
];

const settings = phoenix.settings.define({
    shareCalls: {
        type: "switch",
        title: "Показывать звонки другим приложениям dev.txt",
        description: "Где вы сейчас в голосе, с микрофоном и звуком, для kapsula.txt и других",
        default: true,
        onChange: () => publishVoice()
    },
    familyFocus: {
        type: "switch",
        title: "„Не беспокоить“ из core.txt",
        description: "Когда в core.txt включён режим „Не беспокоить“, статус в Discord тоже становится „Не беспокоить“, а после возвращается прежний",
        default: true,
        onChange: () => syncFocus()
    },
    theme: {
        type: "switch",
        title: "Оформление dev.txt",
        description: "Тёмные цвета Windows 11, акцент из core.txt и чуть более круглые углы",
        default: true,
        onChange: () => applyLook()
    },
    limits: {
        type: "notice",
        title: "Чего Maska-lite пока не умеет",
        description: "Острова, прозрачное окно, маска, карточка музыки и команды мута из других приложений dev.txt. "
            + "Phoenix пока не даёт плагинам нужного для этого доступа. Полная Maska работает в сборке Vencord для обычного Discord."
    }
});

// ---- the hub link (hub.ts)

/** @type {string | null} */
let client = null;
/** @type {object[]} */
let out = [];
/** what this plugin last said: the hub forgets it when it restarts, so it is repeated after every hello @type {Map<string, unknown>} */
const own = new Map();
let busy = false;
// no connection to send on: before the first hello and between retries
let waiting = true;
let stopped = false;
let online = false;
let gen = 0;
let delay = RETRY_MIN;
// when the hub last welcomed this client, 0 while there is no link
let upSince = 0;

/**
 * @param {"GET" | "POST"} method
 * @param {object | null} body
 * @returns {Promise<{ status: number, json: any } | null>}
 */
async function call(method, body) {
    try {
        // no Origin header: the hub lets local programs in and turns web pages away
        const r = method === "GET"
            ? await phoenix.fetch(HUB + "?client=" + encodeURIComponent(client ?? ""), { method })
            : await phoenix.fetch(HUB, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        let json = null;
        try {
            json = r.json();
        } catch { }
        return { status: r.status, json };
    } catch {
        return null;
    }
}

/** @param {boolean} on */
function setOnline(on) {
    if (online === on) return;
    online = on;
    phoenix.log.info(on ? "dev.txt hub: online" : "dev.txt hub: offline");
}

/** @param {unknown} list */
function deliver(list) {
    if (!Array.isArray(list)) return;
    for (const m of list) {
        if (!m || typeof m.type !== "string") continue;
        if (m.type === "welcome") {
            upSince = Date.now();
            setOnline(true);
        } else if (m.type !== "pong") handle(m);
    }
}

function start() {
    waiting = false;
    client = null;
    out = [
        { type: "hello", v: PROTOCOL, app: "maska", name: "Maska", version: VERSION, commands: [] },
        { type: "subscribe", topics: ["hub.theme", "core.family"] }
    ];
    for (const [topic, data] of own) out.push({ type: "state", topic, data });
    flush();
}

// No hub (core.txt is not running) is normal: try again quietly after 1, 2, 4… up to 15 seconds.
// A hub that answers 410 after a link that lived a while has just restarted and is there: say hello again right away.
// A link cut sooner backs off the same way, so two clients with one app name do not push each other out in a loop
/** @param {boolean} restarted */
async function lost(restarted) {
    if (stopped || waiting) return;
    waiting = true;
    gen++;
    client = null;
    out = [];
    setOnline(false);
    const lived = upSince > 0 && Date.now() - upSince >= LIVED;
    upSince = 0;
    if (lived) delay = RETRY_MIN;
    if (!(restarted && lived)) {
        await phoenix.sleep(delay);
        delay = Math.min(delay * 2, RETRY_MAX);
    }
    if (!stopped) start();
}

async function flush() {
    if (busy || stopped || waiting || !out.length) return;
    busy = true;
    const mine = gen;
    const first = client === null;
    const batch = out;
    out = [];
    const r = await call("POST", { client, messages: batch });
    busy = false;
    if (stopped) return;
    // the connection was restarted while this request was on its way: its answer is stale, the new hello is waiting
    if (mine !== gen) return void flush();
    if (r?.status !== 200 || typeof r.json?.client !== "string") return void lost(r?.status === 410);
    client = r.json.client;
    deliver(r.json.messages);
    if (first) poll(mine);
    flush();
}

// A GET the hub still holds after 12 s is overtaken by the next one before the HTTP stack cuts it: the hub then answers
// the older one at once and never keeps a dead one, which would swallow what it pushes into it
/** @param {number} mine */
async function poll(mine) {
    while (!stopped && mine === gen) {
        const get = call("GET", null);
        if (await Promise.race([get.then(() => true), phoenix.sleep(POLL_OVERLAP).then(() => false)])) {
            if (!polled(mine, await get, true)) return;
        } else {
            // whatever the hub still puts into it is delivered
            get.then(r => polled(mine, r, false));
        }
    }
}

/**
 * What one GET brought; false once the link is gone. Only the newest GET's failure counts: an overtaken one's is the
 * HTTP stack's cut, or the same failure the newest one meets
 * @param {number} mine
 * @param {{ status: number, json: any } | null} r
 * @param {boolean} newest
 */
function polled(mine, r, newest) {
    if (stopped || mine !== gen) return false;
    if (r?.status === 200 && r.json) {
        deliver(r.json.messages);
        return true;
    }
    if (r?.status === 410) lost(true);
    else if (newest) lost(false);
    return false;
}

/** @param {object} message */
function send(message) {
    if (stopped || waiting) return;
    out.push(message);
    flush();
}

// always the full picture; null means "there is no such state any more"
/** @param {string} topic @param {unknown} data */
function state(topic, data) {
    if (data == null) own.delete(topic);
    else own.set(topic, data);
    send({ type: "state", topic, data: data ?? null });
}

/** @param {any} m */
function handle(m) {
    if (m.type === "state" && m.topic === "hub.theme") {
        hubTheme = m.data ?? {};
        applyLook();
    } else if (m.type === "state" && m.topic === "core.family") {
        familyChanged(m.data);
    } else if (m.type === "command") {
        send({ type: "result", id: m.id, to: m.from, ok: false, data: null, error: "unsupported" });
    }
}

// ---- maska.voice: where you are in voice, from the Voice State Update the client sends (op 4) and the server's word on it

const voice = {
    /** @type {string | null} */ channel: null,
    /** @type {string | null} */ guild: null,
    channelName: "",
    guildName: "",
    mute: false,
    deaf: false,
    video: false,
    since: 0
};
/** @typedef {{ id: string, guild: string | null, channel: string, name: string, mute: boolean, deaf: boolean, video: boolean, stream: boolean }} Person */
/** everyone in voice the gateway told about, by guild ("0" outside servers) and user id: a bot can be in voice in several servers @type {Map<string, Person>} */
const voiceUsers = new Map();
/** the front account @type {string | null} */
let me = null;
/** READY's session by account, Desktop Phoenix keeps every signed-in account connected @type {Map<string, string>} */
const sessions = new Map();
/** the channel the last op 4 asked for, until the server's answer tells this client's session @type {string | null} */
let asked = null;
let lastVoice = "";

/** @param {string | null} guild @param {string} id */
const personKey = (guild, id) => (guild ?? "0") + ":" + id;

// The cache is Phoenix's: every table is (k TEXT, v BLOB of JSON), ids in keys are zero-padded to 20 digits
/** @param {string} id */
const pad = id => id.padStart(20, "0");

/** Best effort: one field of one row, "" when anything is missing @param {string} table @param {string} key @param {string} path */
async function cached(table, key, path) {
    try {
        const rows = await phoenix.stores.sql(`SELECT json_extract(CAST(v AS TEXT), '${path}') AS x FROM ${table} WHERE k = ?`, key);
        const x = rows[0]?.x;
        return typeof x === "string" ? x : "";
    } catch {
        return "";
    }
}

/** @param {string | null} guild @param {string} id */
async function userName(guild, id) {
    const nick = guild ? await cached("members", pad(guild) + ":" + pad(id), "$.nick") : "";
    return nick || (await cached("users", pad(id), "$.global_name")) || (await cached("users", pad(id), "$.username"));
}

/** @param {string} id */
async function guildName(id) {
    return cached("guilds", pad(id), "$.properties.name");
}

/** @param {string | null} guild @param {string} id */
async function channelName(guild, id) {
    const key = pad(guild ?? "0") + ":" + pad(id);
    const name = await cached("channels", key, "$.name");
    if (name) return name;
    // a 1:1 DM has no name, only the other people
    try {
        const ids = JSON.parse(await cached("channels", key, "$.recipient_ids"));
        if (!Array.isArray(ids)) return "";
        const names = await Promise.all(ids.filter(x => typeof x === "string").map(x => userName(null, x)));
        return names.filter(Boolean).join(", ");
    } catch {
        return "";
    }
}

/** names of people the gateway gave none for, keyed like voiceUsers; "" is kept too, so a miss is asked once @type {Map<string, string>} */
const resolved = new Map();
/** @type {Set<string>} */
const resolving = new Set();

/** A name already looked up is filled in at once, before the first await; a new one goes out with the next picture @param {Person} person */
async function resolveName(person) {
    const key = personKey(person.guild, person.id);
    let name = resolved.get(key);
    if (name !== undefined) {
        person.name = name;
        return;
    }
    if (resolving.has(key)) return;
    resolving.add(key);
    name = await userName(person.guild, person.id);
    resolving.delete(key);
    resolved.set(key, name);
    const entry = voiceUsers.get(key);
    if (!name || !entry || entry.name) return;
    entry.name = name;
    publishVoice();
}

/** Your own call, from op 4 and from the server @param {string | null} channel @param {string | null} guild @param {{ mute: boolean, deaf: boolean, video: boolean }} flags */
async function applyOwn(channel, guild, flags) {
    voice.mute = flags.mute;
    voice.deaf = flags.deaf;
    voice.video = flags.video;
    if (channel !== voice.channel) {
        voice.channel = channel;
        voice.guild = channel ? guild : null;
        voice.since = channel ? Date.now() : 0;
        voice.channelName = "";
        voice.guildName = "";
        publishVoice();
        if (!channel) return;
        const [c, g] = await Promise.all([channelName(guild, channel), guild ? guildName(guild) : ""]);
        if (voice.channel !== channel) return;
        voice.channelName = c;
        voice.guildName = g;
    }
    publishVoice();
}

/** @param {Promise<void>} job */
function logged(job) {
    job.catch(e => phoenix.log.error("maska.voice:", String(e)));
}

/**
 * The server's word on your voice state, for moves and disconnects Phoenix sends no op 4 for. This client's session is
 * READY's, or for a plugin started after READY the one the server answers the last op 4 with
 * @param {any} json
 * @param {string | null} guild
 */
function ownState(json, guild) {
    if (!me || typeof json.session_id !== "string") return;
    const channel = json.channel_id ?? null;
    if (!sessions.has(me) && channel && channel === asked) {
        sessions.set(me, json.session_id);
        asked = null;
    }
    const session = sessions.get(me);
    if (!session) return;
    if (json.session_id === session) logged(applyOwn(channel, guild, { mute: !!json.self_mute, deaf: !!json.self_deaf, video: !!json.self_video }));
    // you have one voice state, so a call another device took ends this one; another device leaving says nothing about it
    else if (channel && voice.channel != null) logged(applyOwn(null, null, { mute: voice.mute, deaf: voice.deaf, video: false }));
}

/** One voice state, a list of them, or whatever carries them (a guild, a call, a batch), as the voice-indicator plugin reads them @param {any} json @param {string | null} guild */
function readVoice(json, guild) {
    if (Array.isArray(json)) {
        for (const item of json) readVoice(item, guild);
        return;
    }
    if (!json || typeof json !== "object") return;
    const g = json.guild_id ?? json.id ?? guild ?? null;
    if (typeof json.user_id === "string") {
        const id = json.user_id;
        const key = personKey(g, id);
        if (!json.channel_id) voiceUsers.delete(key);
        else {
            const { member } = json;
            voiceUsers.set(key, {
                id,
                guild: g,
                channel: json.channel_id,
                name: member?.nick ?? member?.user?.global_name ?? member?.user?.username ?? voiceUsers.get(key)?.name ?? "",
                mute: !!(json.self_mute || json.mute),
                deaf: !!(json.self_deaf || json.deaf),
                video: !!json.self_video,
                stream: !!json.self_stream
            });
        }
        if (id === me) ownState(json, g);
    }
    if (json.voice_states) readVoice(json.voice_states, g);
    if (json.guilds) readVoice(json.guilds, null);
}

// The same shape the Vencord Maska sends; what Phoenix does not tell a plugin stays empty
function snapshot() {
    const inCall = voice.channel != null;
    /** one per person: a state from a source of unknown shape may also be kept under "0" @type {Map<string, Person>} */
    const here = new Map();
    if (inCall) for (const s of voiceUsers.values()) if (s.channel === voice.channel && !here.has(s.id)) here.set(s.id, s);
    // names are looked up only for your own call: the login baseline holds thousands of states
    for (const s of here.values()) if (!s.name) resolveName(s);
    const people = [...here.values()].slice(0, 12).map(s => ({
        id: s.id,
        name: s.name,
        avatar: "",
        speaking: false,
        mute: s.mute,
        deaf: s.deaf,
        video: s.video,
        stream: s.stream,
        me: s.id === me
    }));
    const mine = me ? voiceUsers.get(personKey(voice.guild, me)) : undefined;
    return {
        inCall,
        channel: voice.channelName,
        guild: voice.guildName,
        users: here.size,
        mute: voice.mute,
        deaf: voice.deaf,
        stream: !!(mine && mine.channel === voice.channel && mine.stream),
        video: voice.video,
        speaking: false,
        meSpeaking: false,
        since: voice.since,
        people,
        incoming: null
    };
}

// The full picture every time, and only when something in it has changed
function publishVoice() {
    if (stopped) return;
    const data = settings.shareCalls ? snapshot() : null;
    const body = JSON.stringify(data);
    if (body === lastVoice) return;
    lastVoice = body;
    state("maska.voice", data);
}

// ---- Do Not Disturb from core.txt (familyChanged in index.tsx)

/** core.family.focus as last heard; null until the first one after the start @type {boolean | null} */
let lastFocus = null;
/** the wish syncFocus last carried out; null before the first time @type {boolean | null} */
let focusApplied = null;
let syncing = false;

async function getStatus() {
    const r = await phoenix.discord.get("/users/@me/settings");
    if (!r.ok) throw new Error("status: HTTP " + r.status);
    /** @type {any} */
    const json = r.json();
    return typeof json?.status === "string" ? json.status : null;
}

/** @param {string} status */
async function setStatus(status) {
    const r = await phoenix.discord.patch("/users/@me/settings", { status });
    if (!r.ok) throw new Error("status: HTTP " + r.status);
}

/** @param {any} data */
function familyChanged(data) {
    if (!data || typeof data.focus !== "boolean") return;
    lastFocus = data.focus;
    syncFocus();
}

/** Whether Discord should be on dnd for core.txt; null while core.txt has not said, with the switch on @returns {boolean | null} */
function wantedFocus() {
    return !stopped && settings.familyFocus ? lastFocus : false;
}

// One pass at a time, always towards the latest wish, and a failed request is tried again after 2, 4… up to 30 seconds:
// right after Discord starts, phoenix.discord refuses until the app has made a request of its own
async function syncFocus() {
    if (syncing) return;
    syncing = true;
    let wait = FOCUS_RETRY_MIN;
    try {
        while (!stopped) {
            const want = wantedFocus();
            if (want === null || want === focusApplied) return;
            try {
                if (await stepFocus(want)) focusApplied = want;
                wait = FOCUS_RETRY_MIN;
            } catch (e) {
                if (wait === FOCUS_RETRY_MIN) phoenix.log.warn("Do Not Disturb from core.txt, trying again:", String(e));
                await phoenix.sleep(wait);
                wait = Math.min(wait * 2, FOCUS_RETRY_MAX);
            }
        }
    } finally {
        syncing = false;
    }
}

// On, the status goes to dnd and the one before is kept (in storage, so a restart in between does not lose it): the kept
// status is the mark that maska put dnd on. Off, it comes back unless it was changed meanwhile. A dnd that was there
// already is left alone and not "brought back"
/** One try; false when the wish changed on the way, so the pass starts over @param {boolean} want */
async function stepFocus(want) {
    const saved = phoenix.storage.get("focusSaved");
    const kept = typeof saved === "string" && saved ? saved : null;
    if (want) {
        if (kept) return true;
        const now = await getStatus();
        if (wantedFocus() !== want) return false;
        if (!now || now === "dnd") return true;
        phoenix.storage.set("focusSaved", now);
        try {
            await setStatus("dnd");
        } catch (e) {
            // not on after all: the next try starts from the status Discord has then
            phoenix.storage.delete("focusSaved");
            throw e;
        }
        return true;
    }
    if (!kept) return true;
    const now = await getStatus();
    if (wantedFocus() !== want) return false;
    if (now === "dnd") await setStatus(kept);
    phoenix.storage.delete("focusSaved");
    return true;
}

// ---- the dev.txt palette

/** hub.theme as the hub last sent it; kept while the hub is away @type {{ accent?: unknown }} */
let hubTheme = {};
let themed = false;

// A theme file picked in Sunbird's Themes tab wins: maska neither takes the look back from it nor clears it
function applyLook() {
    const { themes } = phoenix;
    if (!themes?.supported()) return;
    const picked = themes.list().some(t => t.active);
    if (stopped || !settings.theme || picked) {
        if (themed && !picked) themes.clear();
        themed = false;
        return;
    }
    const { accent } = hubTheme;
    const vars = typeof accent === "string" && /^#[0-9a-f]{6}$/i.test(accent) ? [...PALETTE, "--accent-color: " + accent] : PALETTE;
    themes.setCss(":root {\n    " + vars.join(";\n    ") + ";\n}\n");
    themed = true;
}

// ---- start

phoenix.gateway.onSend(4, p => {
    const channel = p.channel_id ?? null;
    asked = channel;
    logged(applyOwn(channel, p.guild_id ?? null, { mute: !!p.self_mute, deaf: !!p.self_deaf, video: !!p.self_video }));
});

const { gateway } = phoenix;
for (const event of ["voiceStateUpdate", "voiceStateUpdateBatch", "guildCreate", "callCreate"]) {
    const sig = gateway[event];
    if (sig) phoenix.on(sig, payload => {
        readVoice(payload, null);
        publishVoice();
    });
}
// every server's voice as of login, so it replaces what a reconnect missed; only for the servers it lists, as each
// signed-in account sends its own
if (gateway.readySupplemental) phoenix.on(gateway.readySupplemental, /** @param {any} p */ p => {
    const guilds = new Set(Array.isArray(p?.guilds) ? p.guilds.map(/** @param {any} g */ g => g?.id) : []);
    for (const [key, s] of voiceUsers) if (s.guild && guilds.has(s.guild)) voiceUsers.delete(key);
    readVoice(p, null);
    publishVoice();
});
// voice in servers that are not open, as changes
if (gateway.passiveUpdateV2) phoenix.on(gateway.passiveUpdateV2, /** @param {any} p */ p => {
    const guild = p?.guild_id;
    if (typeof guild !== "string") return;
    readVoice(p.updated_voice_states ?? [], guild);
    for (const id of p.removed_voice_states ?? []) {
        voiceUsers.delete(personKey(guild, id));
        // no voice state left for you there at all, so not this client's either
        if (id === me && voice.guild === guild) logged(applyOwn(null, null, { mute: voice.mute, deaf: voice.deaf, video: false }));
    }
    publishVoice();
});
// an outage marks a call unavailable while it goes on
if (gateway.callDelete) phoenix.on(gateway.callDelete, /** @param {any} p */ p => {
    if (!p || p.unavailable) return;
    for (const [key, s] of voiceUsers) if (s.channel === p.channel_id) voiceUsers.delete(key);
    publishVoice();
});
// READY is parsed whole for this, but its session is the only way to tell this client's voice state from another device's
if (gateway.ready) phoenix.on(gateway.ready, ready => {
    const id = ready.user?.id;
    if (!id) return;
    if (typeof ready.session_id === "string") sessions.set(id, ready.session_id);
    // a background account's READY must not take the front's place
    if (!me) me = id;
});
phoenix.discord.me().then(user => {
    me = user?.id ?? me;
}, () => { });
phoenix.onAccountSwitch(id => {
    me = id;
    publishVoice();
});

// For the owner to send us: what Phoenix's cache holds, so names can be read from it properly
phoenix.commands.register({
    name: "maska-lite-debug",
    description: "Maska-lite: tables and columns of Phoenix's cache",
    async execute(args, ctx) {
        try {
            /** @type {{ t: string, c: string }[]} */
            const rows = await phoenix.stores.sql("SELECT m.name AS t, p.name AS c FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type = 'table' ORDER BY m.name, p.cid");
            /** @type {Map<string, string[]>} */
            const tables = new Map();
            for (const { t, c } of rows) tables.set(t, [...tables.get(t) ?? [], c]);
            ctx.reply([...tables].map(([t, cols]) => t + ": " + cols.join(", ")).join("\n") || "Таблиц нет");
        } catch {
            try {
                /** @type {{ sql: string | null }[]} */
                const rows = await phoenix.stores.sql("SELECT sql FROM sqlite_master WHERE type = 'table'");
                ctx.reply(rows.map(r => r.sql).filter(Boolean).join("\n") || "Таблиц нет");
            } catch (e) {
                ctx.reply("Кэш Phoenix не читается: " + String(e));
            }
        }
    }
});

phoenix.onUnload(() => {
    if (stopped) return;
    // say goodbye so the hub drops maska and its maska.voice at once. This runs when the plugin is turned off, reloaded
    // or removed, not when Phoenix quits: then the hub finds out only when its own timeout runs out
    if (client) call("POST", { client, messages: [...out, { type: "bye" }] });
    stopped = true;
    // Sunbird takes the palette back itself, and only while it is still maska's
    themed = false;
    setOnline(false);
});

applyLook();
publishVoice();
start();
