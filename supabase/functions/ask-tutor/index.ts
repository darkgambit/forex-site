// Lesson tutor: passes a signed-in student's question to the n8n workflow that
// answers only from the Foundation lessons. The browser never sees the n8n
// key (kept in Supabase Vault, or an N8N_TUTOR_KEY function secret). Each student gets a small daily
// allowance, counted in public.ai_usage by use_tutor_question().
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED = new Set([
  "https://tradingforbeginners.pages.dev",
  "https://preview.tradingforbeginners.pages.dev",
]);
const DAILY_LIMIT = 20;
const N8N_URL = "https://n8n-d7yx.srv1842740.hstgr.cloud/webhook/tfb-lesson-tutor";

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
  if (!token) return json(401, { error: "Please log in to ask the tutor." });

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
  if (whoError || !who.user) return json(401, { error: "Please log in to ask the tutor." });

  const { data: left, error: limitError } = await db.rpc("use_tutor_question", { daily_limit: DAILY_LIMIT });
  if (limitError) {
    console.error("limit check failed", limitError.message);
    return json(500, { error: "The tutor is unavailable right now. Try again later." });
  }
  if (left === -1) {
    return json(429, { error: `You've asked ${DAILY_LIMIT} questions today. The tutor resets at 00:00 GMT.`, left: 0 });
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
    return json(500, { error: "The tutor is unavailable right now. Try again later." });
  }

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tfb-key": key },
      body: JSON.stringify({ userId: who.user.id, question, lesson }),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw new Error(`n8n answered ${r.status}`);
    const out = await r.json();
    const reply = typeof out?.reply === "string" ? out.reply.slice(0, 3000) : "";
    if (!reply) throw new Error("empty reply");
    return json(200, { reply, left });
  } catch (error) {
    console.error("tutor call failed", (error as Error).message);
    return json(502, { error: "The tutor didn't answer. Please ask again in a moment.", left });
  }
});
