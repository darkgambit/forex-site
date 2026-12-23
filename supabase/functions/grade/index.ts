// Marks the Foundation checkpoint, the market end tests and the final quiz on
// the server, and issues certificates. The right answers live only in the
// database (public.test_answers, no client access). Guests can take tests:
// their result is returned but not stored. Results of signed-in students are
// stored, and a certificate is issued only after a passed final quiz that this
// function itself marked.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED = new Set([
  "https://tradingforbeginners.pages.dev",
  "https://preview.tradingforbeginners.pages.dev",
]);
const MARKETS = ["forex", "gold", "crypto", "stocks", "indices"];
// test id -> [questions shown, pool size, pass mark]
const TESTS: Record<string, [number, number, number]> = {
  "foundation-checkpoint": [15, 30, 12],
  "forex-end-test": [15, 30, 12],
  "gold-end-test": [15, 30, 12],
  "crypto-end-test": [15, 30, 12],
  "stocks-end-test": [15, 30, 12],
  "indices-end-test": [15, 30, 12],
  "final": [20, 20, 16],
};
const ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I

function cors(origin: string | null) {
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && ALLOWED.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function certId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const s = Array.from(bytes, (b) => ID_CHARS[b % ID_CHARS.length]).join("");
  return `TFB-${s.slice(0, 4)}-${s.slice(4)}`;
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(400, { error: "Send JSON." }); }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // who is asking? (a guest sends no user token)
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let userId: string | null = null;
  if (token && token.split(".").length === 3) {
    const { data } = await admin.auth.getUser(token);
    userId = data.user?.id ?? null;
  }

  const action = body.action === "certificate" ? "certificate" : "grade";

  if (action === "grade") {
    const testId = String(body.test ?? "");
    const spec = TESTS[testId];
    if (!spec) return json(400, { error: "Unknown test." });
    const [shown, pool, passMark] = spec;
    const market = testId === "final" ? String(body.market ?? "") : null;
    if (testId === "final") {
      if (!userId) return json(401, { error: "Please log in to take the final quiz." });
      if (!MARKETS.includes(market!)) return json(400, { error: "Choose a market first." });
    }
    const answers = Array.isArray(body.answers) ? body.answers : [];
    if (answers.length !== shown) return json(400, { error: "Answer every question." });
    const seen = new Set<number>();
    const picks: { i: number; c: number }[] = [];
    for (const a of answers) {
      const i = Number((a as Record<string, unknown>)?.i), c = Number((a as Record<string, unknown>)?.c);
      if (!Number.isInteger(i) || i < 0 || i >= pool || seen.has(i) || !Number.isInteger(c) || c < 0 || c > 3) {
        return json(400, { error: "Those answers don't match this test." });
      }
      seen.add(i);
      picks.push({ i, c });
    }
    const { data: rows, error } = await admin.from("test_answers").select("idx, answer, why")
      .eq("test_id", testId).in("idx", picks.map((p) => p.i));
    if (error || !rows || rows.length !== shown) {
      console.error("answers lookup failed", error?.message);
      return json(500, { error: "We could not check your answers right now." });
    }
    const key = new Map(rows.map((r) => [r.idx as number, r]));
    let score = 0;
    const results = picks.map((p) => {
      const r = key.get(p.i)!;
      if (r.answer === p.c) score++;
      return { i: p.i, answer: r.answer, why: r.why };
    });
    const passed = score >= passMark;
    if (userId) {
      const { error: insError } = await admin.from("test_results").insert({
        user_id: userId, test_id: testId, market, score, total: shown, passed,
      });
      if (insError) console.error("result not stored", insError.message);
    }
    return json(200, { score, total: shown, passed, results });
  }

  // ---- certificate
  if (!userId) return json(401, { error: "Please log in to get your certificate." });
  const market = String(body.market ?? "");
  if (!MARKETS.includes(market)) return json(400, { error: "Choose a market first." });
  const name = String(body.name ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80) return json(400, { error: "Enter your name (2 to 80 characters)." });

  const existing = await admin.from("certificates").select("id, name, market, issued_on")
    .eq("user_id", userId).eq("market", market).maybeSingle();
  if (existing.data) return json(200, { certificate: existing.data });

  const { data: pass } = await admin.from("test_results").select("id").eq("user_id", userId)
    .eq("test_id", "final").eq("market", market).eq("passed", true).limit(1);
  if (!pass || !pass.length) return json(403, { error: "Pass the final quiz while logged in to get your certificate." });

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin.from("certificates")
      .insert({ id: certId(), user_id: userId, market, name })
      .select("id, name, market, issued_on").single();
    if (!error) return json(200, { certificate: data });
    if (error.code === "23505") {
      // either the random ID was taken (try again) or a certificate for this market now exists
      const again = await admin.from("certificates").select("id, name, market, issued_on")
        .eq("user_id", userId).eq("market", market).maybeSingle();
      if (again.data) return json(200, { certificate: again.data });
      continue;
    }
    console.error("certificate insert failed", error.message);
    break;
  }
  return json(500, { error: "We could not create your certificate. Please try again." });
});
