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

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const text = String(body.text || "").trim();
  const currency = VALID_CURRENCIES.includes(body.currency) ? body.currency : "NGN";
  const today = isValidDateStr(body.today) ? body.today : new Date().toISOString().split("T")[0];
  const apiKey = String(body.apiKey || getEnv("GEMINI_API_KEY") || "").trim();

  if (!text) {
    return new Response(JSON.stringify({ error: "Missing expense text" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (text.length > 2000) {
    return new Response(JSON.stringify({ error: "Expense text is too long" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!apiKey) {
    return new Response(JSON.stringify({ error: "Missing GEMINI_API_KEY in Netlify environment variables" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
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
      return new Response(JSON.stringify({ error: data?.error?.message || "Gemini API error" }), {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const cleaned = String(rawText).replace(/```(?:json)?/gi, "").trim();
    const parsed = JSON.parse(cleaned);
    const items = sanitizeItems(Array.isArray(parsed) ? parsed : [parsed], today, currency);

    return new Response(JSON.stringify({ items }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Failed to parse expense" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
