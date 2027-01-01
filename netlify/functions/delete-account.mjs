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

// Verify the caller is a signed-in Supabase user (same approach as parse.mjs).
async function verifySupabaseUser(req, supabaseUrl, supabaseKey) {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token || !supabaseUrl || !supabaseKey) return null;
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

// Best-effort: remove every object under receipts/<userId>/ using the
// service key. Storage rows are not cascaded by auth deletion, so without
// this the files would be orphaned forever.
async function deleteReceiptFilesBestEffort(supabaseUrl, serviceKey, userId) {
  try {
    const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/receipts`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prefix: `${userId}/`,
        limit: 1000,
        offset: 0,
        sortBy: { column: "created_at", order: "asc" },
      }),
    });
    if (!listRes.ok) return;
    const objects = await listRes.json().catch(() => []);
    const prefixes = (Array.isArray(objects) ? objects : [])
      .filter((o) => o?.name && o?.id)
      .map((o) => `${userId}/${o.name}`);
    if (!prefixes.length) return;
    await fetch(`${supabaseUrl}/storage/v1/object/receipts`, {
      method: "DELETE",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prefixes }),
    });
  } catch {
    // Best effort only — account deletion below still proceeds and the
    // database rows cascade away with the auth user.
  }
}

export default async (req) => {
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method Not Allowed" });
  }
  try {
    await req.json();
  } catch {
    // Body is optional for this endpoint.
  }

  const supabaseUrl = String(getEnv("SUPABASE_URL") || "").replace(/\/+$/, "");
  const supabaseKey = String(
    getEnv("SUPABASE_ANON_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY") || ""
  ).trim();
  const serviceKey = String(getEnv("SUPABASE_SERVICE_ROLE_KEY") || "").trim();

  const user = await verifySupabaseUser(req, supabaseUrl, supabaseKey);
  if (!user) {
    return jsonResponse(401, { error: "Sign in to delete your account." });
  }

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse(500, {
      error:
        "Account deletion is not configured on the server yet. Add SUPABASE_SERVICE_ROLE_KEY to the server environment.",
    });
  }

  await deleteReceiptFilesBestEffort(supabaseUrl, serviceKey, user.id);

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
      method: "DELETE",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    if (res.ok || res.status === 404) {
      return jsonResponse(200, { deleted: true });
    }
    const payload = await res.json().catch(() => ({}));
    return jsonResponse(res.status, {
      error: payload?.message || payload?.msg || "Account deletion failed. Please try again.",
    });
  } catch (err) {
    return jsonResponse(500, { error: err.message || "Account deletion failed. Please try again." });
  }
};
