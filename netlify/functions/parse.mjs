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

  const text = (body.text || "").trim();
  const currency = body.currency || "NGN";
  const today = body.today || new Date().toISOString().split("T")[0];
  const apiKey = (body.apiKey || Netlify.env.get("GEMINI_API_KEY") || process.env.GEMINI_API_KEY || "").trim();

  if (!text) {
    return new Response(JSON.stringify({ error: "Missing expense text" }), {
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

  const model = Netlify.env.get("GEMINI_MODEL") || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = `Extract every expense from this note: "${text}".
Today's date is ${today}. Default currency: ${currency}.
Expand shorthand amounts like "15k" to 15000, "2.5k" to 2500.
Resolve relative dates like "yesterday" against ${today}.
Pick the best category from: Food, Transport, Bills, Shopping, Health, Fun, Other.
Return ONLY a JSON array of objects with exact keys: date (YYYY-MM-DD), item (short string), amount (number), category (string).`;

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
    const parsed = JSON.parse(rawText);

    return new Response(JSON.stringify({ items: Array.isArray(parsed) ? parsed : [parsed] }), {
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
