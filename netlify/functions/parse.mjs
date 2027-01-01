const VALID_CATEGORIES = ["Food", "Transport", "Bills", "Shopping", "Health", "Fun", "Other"];
const VALID_CURRENCIES = ["NGN", "USD", "GBP"];

function getEnv(name) {
  try {
    const fromNetlify = typeof Netlify !== "undefined" ? Netlify.env?.get?.(name) : "";
    return fromNetlify || process.env[name] || "";
  } catch {
    return process.env[name] || "";
  }
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isValidDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function sanitizeItems(rawItems, fallbackDate, fallbackCurrency = "NGN") {
  if (!Array.isArray(rawItems)) return [];
  const safeFallbackCurrency = VALID_CURRENCIES.includes(fallbackCurrency) ? fallbackCurrency : "NGN";
  return rawItems
    .slice(0, 20)
    .map((it) => {
      const amount = Number(it?.amount);
      const item = String(it?.item ?? "Expense").trim().slice(0, 120) || "Expense";
      const date = isValidDateStr(it?.date) ? it.date : fallbackDate;
      const category = VALID_CATEGORIES.includes(it?.category) ? it.category : "Other";
      const currency = VALID_CURRENCIES.includes(it?.currency) ? it.currency : safeFallbackCurrency;
      return { date, item, amount, category, currency };
    })
    .filter((it) => Number.isFinite(it.amount) && it.amount > 0);
}

// Phase 2: the server's GEMINI_API_KEY is only available to signed-in
// Supabase users. We verify the caller's access token against Supabase Auth
// (GET /auth/v1/user) using the public publishable/anon key — no secret
// service key is needed or stored here. Callers with their own Gemini key
// (BYOK) skip this check entirely.
async function verifySupabaseUser(req) {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;

  const supabaseUrl = String(getEnv("SUPABASE_URL") || "").replace(/\/+$/, "");
  const supabaseKey = String(
    getEnv("SUPABASE_ANON_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY") || ""
  ).trim();
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

export default async (req) => {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method Not Allowed" });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { error: "Invalid JSON body" });
  }

  const text = String(body.text || "").trim();
  const currency = VALID_CURRENCIES.includes(body.currency) ? body.currency : "NGN";
  const today = isValidDateStr(body.today) ? body.today : new Date().toISOString().split("T")[0];
  const clientApiKey = String(body.apiKey || "").trim();

  if (!text) {
    return jsonResponse(400, { error: "Missing expense text" });
  }

  if (text.length > 2000) {
    return jsonResponse(400, { error: "Expense text is too long" });
  }

  let apiKey = clientApiKey;
  if (!apiKey) {
    const user = await verifySupabaseUser(req);
    if (!user) {
      return jsonResponse(401, {
        error: "Sign in to use SpendNote AI parsing, or add your own Gemini key in Profile.",
      });
    }
    apiKey = String(getEnv("GEMINI_API_KEY") || "").trim();
    if (!apiKey) {
      return jsonResponse(500, { error: "Missing GEMINI_API_KEY in Netlify environment variables" });
    }
  }

  const model = getEnv("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = `Extract every expense from this note: ${JSON.stringify(text)}.
Today's date is ${today}. Default currency: ${currency}.
Expand shorthand amounts like "15k" to 15000, "2.5k" to 2500.
Resolve relative dates like "yesterday" against ${today}.
Pick the best category from: ${VALID_CATEGORIES.join(", ")}.
Include currency (one of: ${VALID_CURRENCIES.join(", ")}); use ${currency} if the note does not state a currency.
Return ONLY a JSON array of objects with exact keys: date (YYYY-MM-DD), item (short string), amount (number), category (string), currency (string).`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      return jsonResponse(res.status, { error: data?.error?.message || "Gemini API error" });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const cleaned = String(rawText).replace(/```(?:json)?/gi, "").trim();
    const parsed = JSON.parse(cleaned);
    const items = sanitizeItems(Array.isArray(parsed) ? parsed : [parsed], today, currency);

    return jsonResponse(200, { items });
  } catch (err) {
    return jsonResponse(500, { error: err.message || "Failed to parse expense" });
  }
};
