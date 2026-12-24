// Lesson tutor: passes a signed-in student's question to the n8n workflow that
// answers only from the course lessons. It first looks up the few lessons that
// match the question (from the site's own kb.json) and sends only those, so
// each AI request stays small. The browser never sees the n8n
// key (kept in Supabase Vault, or an N8N_TUTOR_KEY function secret). Each student gets a small daily
// allowance, counted in public.ai_usage by use_tutor_question().
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED = new Set([
  "https://tradingforbeginners.pages.dev",
  "https://preview.tradingforbeginners.pages.dev",
]);
const DAILY_LIMIT = 20;
const N8N_URL = "https://n8n-d7yx.srv1842740.hstgr.cloud/webhook/tfb-lesson-tutor";
const KB_URL = "https://tradingforbeginners.pages.dev/assets/data/kb.json";
const MAX_CONTEXT = 9000; // characters of lesson text sent with one question

type KbLesson = { id: string; num: string; title: string; market: string | null; words: string[]; text: string };
let kb: { lessons: (KbLesson & { tt: string[]; wt: string[]; bt: Set<string> })[]; at: number } | null = null;

const STOP = new Set(("a an the is are was what whats how do does did i me my you your to of in on for and or it its " +
  "mean means meaning about tell explain please can should when where why which with this that be ano ang ng sa mga " +
  "ba po paano bakit kung yung na ko ako").split(" "));
function tokens(s: string) {
  return s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9%]+/g, " ").split(" ")
    .filter((w) => w && !STOP.has(w))
    .map(stem);
}
// rough word endings, so "backtesting" matches "backtest" and "trades" matches "trade"
function stem(w: string) {
  if (w.length > 6 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 5 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith("es") && !w.endsWith("ses")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}
async function loadKb() {
  if (kb && Date.now() - kb.at < 3600_000) return kb;
  let r = await fetch(KB_URL, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) r = await fetch(KB_URL.replace("://", "://preview."), { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("kb " + r.status);
  const d = await r.json() as { lessons: KbLesson[] };
  kb = {
    at: Date.now(),
    lessons: d.lessons.map((l) => ({ ...l, tt: tokens(l.title), wt: tokens(l.words.join(" ")), bt: new Set(tokens(l.text)) })),
  };
  return kb;
}
// the lessons that best match the question; the lesson the student is reading comes first
async function contextFor(question: string, lessonTitle: string) {
  let data;
  try { data = await loadKb(); } catch (e) { console.error("kb load failed", (e as Error).message); return ""; }
  const q = tokens(question);
  const scored = data.lessons.map((l) => {
    let s = 0;
    for (const t of q) {
      if (l.tt.includes(t)) s += 4;
      if (l.wt.includes(t)) s += 3;
      if (l.bt.has(t)) s += 1;
    }
    if (lessonTitle && l.title.toLowerCase() === lessonTitle.toLowerCase()) s += 6;
    return { l, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const top = scored.length ? scored[0].s : 0;
  const best = scored.filter((x) => x.s >= Math.max(2, top * 0.3)).slice(0, 4);
  let out = "";
  for (const { l } of best) {
    const block = `### Lesson ${l.num}: ${l.title}\n${l.text}\n\n`;
    if (out.length + block.length > MAX_CONTEXT) break;
    out += block;
  }
  return out;
}

function cors(origin: string | null) {
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && ALLOWED.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "Please log in to ask Pip." });

  let body: { question?: unknown; lesson?: unknown };
  try { body = await req.json(); } catch { return json(400, { error: "Send your question as JSON." }); }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const lesson = typeof body.lesson === "string" ? body.lesson.slice(0, 120) : "";
  if (!question) return json(400, { error: "Type a question first." });
  if (question.length > 600) return json(400, { error: "Keep your question under 600 characters." });

  // A client that acts as the student, so auth.uid() inside the RPC is theirs.
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: who, error: whoError } = await db.auth.getUser(token);
  if (whoError || !who.user) return json(401, { error: "Please log in to ask Pip." });

  const { data: left, error: limitError } = await db.rpc("use_tutor_question", { daily_limit: DAILY_LIMIT });
  if (limitError) {
    console.error("limit check failed", limitError.message);
    return json(500, { error: "Pip is unavailable right now. Try again later." });
  }
  if (left === -1) {
    return json(429, { error: `You've asked ${DAILY_LIMIT} questions today. Pip resets at 00:00 GMT.`, left: 0 });
  }

  const url = Deno.env.get("N8N_TUTOR_URL") ?? N8N_URL;
  let key = Deno.env.get("N8N_TUTOR_KEY");
  if (!key) {
    // Kept in Supabase Vault; only the server role may read it.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await admin.rpc("tutor_n8n_key");
    key = typeof data === "string" ? data : undefined;
  }
  if (!url || !key) {
    console.error("tutor secrets missing");
    return json(500, { error: "Pip is unavailable right now. Try again later." });
  }

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tfb-key": key },
      body: JSON.stringify({ userId: who.user.id, question, lesson, context: await contextFor(question, lesson) }),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw new Error(`n8n answered ${r.status}`);
    const out = await r.json();
    const reply = typeof out?.reply === "string" ? out.reply.slice(0, 3000) : "";
    if (!reply) throw new Error("empty reply");
    return json(200, { reply, left });
  } catch (error) {
    console.error("tutor call failed", (error as Error).message);
    return json(502, { error: "Pip didn't answer. Please ask again in a moment.", left });
  }
});
