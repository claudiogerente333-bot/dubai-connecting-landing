const ALLOWED = [
  "https://claudiogerente333-bot.github.io",
  "https://dubaiconnectinglegal.com",
  "https://www.dubaiconnectinglegal.com",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];

function cors(origin) {
  const allow = ALLOWED.includes(origin) ? origin : ALLOWED[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

function normalizeEmail(v) {
  return String(v || "").trim().toLowerCase();
}

function normalizeName(v) {
  return String(v || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function sha256(value) {
  if (!value) return "";
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") {
      return new Response("method", { status: 405, headers });
    }
    if (origin && !ALLOWED.includes(origin)) {
      return new Response("origin", { status: 403, headers });
    }
    if (!env.FB_ACCESS_TOKEN) {
      return new Response("config", { status: 500, headers });
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return new Response("json", { status: 400, headers });
    }

    const email = normalizeEmail(body.email);
    if (!email || !body.event_id) {
      return new Response("fields", { status: 400, headers });
    }

    const em = await sha256(email);
    const fn = await sha256(normalizeName(body.nombre).split(/\s+/)[0] || "");
    const userData = {
      em: [em],
      client_ip_address: request.headers.get("CF-Connecting-IP") || undefined,
      client_user_agent: request.headers.get("User-Agent") || undefined
    };
    if (fn) userData.fn = [fn];
    if (body.fbp) userData.fbp = body.fbp;
    if (body.fbc) userData.fbc = body.fbc;

    const payload = {
      data: [
        {
          event_name: "Lead",
          event_time: Math.floor(Date.now() / 1000),
          event_id: String(body.event_id),
          event_source_url: body.event_source_url || "https://dubaiconnectinglegal.com/",
          action_source: "website",
          user_data: userData,
          custom_data: {
            content_name: "Formulario WhatsApp",
            content_category: body.actividad || ""
          }
        }
      ]
    };

    const graph = await fetch(
      "https://graph.facebook.com/v21.0/" + env.PIXEL_ID + "/events",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: payload.data,
          access_token: env.FB_ACCESS_TOKEN
        })
      }
    );

    const text = await graph.text();
    if (!graph.ok) {
      return new Response("meta", { status: 502, headers });
    }
    return new Response(text, {
      status: 200,
      headers: { ...headers, "Content-Type": "application/json" }
    });
  }
};
