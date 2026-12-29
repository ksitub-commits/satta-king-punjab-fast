
const GAMES = [
  "Jalandhar",
  "Ludhiana",
  "Amritsar",
  "Dubai",
  "Bahrain",
  "Saudi Arabia",
  "Oman"
];

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function indiaDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type => parts.find(p => p.type === type).value;
  return get("year") + "-" + get("month") + "-" + get("day");
}

function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  const item = cookies.split(";").map(v => v.trim())
    .find(v => v.startsWith(name + "="));
  return item ? item.substring(name.length + 1) : "";
}

function base64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-")
    .replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64url(value) {
  value = value.replace(/-/g, "+").replace(/_/g, "/");
  while (value.length % 4) value += "=";
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

async function getKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function makeToken(secret) {
  const expiry = String(Date.now() + 8 * 60 * 60 * 1000);
  const key = await getKey(secret);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(expiry)
  );
  return expiry + "." + base64url(signature);
}

async function checkLogin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;

  const token = cookieValue(request, "pskf_admin");
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const expiry = parts[0];
  if (!/^\d+$/.test(expiry) || Number(expiry) < Date.now()) {
    return false;
  }

  try {
    const key = await getKey(env.ADMIN_PASSWORD);
    return await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64url(parts[1]),
      new TextEncoder().encode(expiry)
    );
  } catch {
    return false;
  }
}

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Punjab Satta King Fast - Admin</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f1f1f1;font-family:Arial,sans-serif;color:#111}
header{background:#ed2424;color:white;text-align:center;padding:18px 10px;font-size:23px;font-weight:bold}
.wrap{max-width:650px;margin:18px auto;padding:12px}
.panel{background:white;padding:18px;border-radius:7px;margin-bottom:14px}
h2{margin:0 0 15px;font-size:20px}
input{width:100%;padding:12px;font-size:17px;border:1px solid #bbb;border-radius:5px;margin:7px 0 12px}
button{background:#29c99a;color:#111;border:0;border-radius:5px;padding:12px 18px;font-size:16px;font-weight:bold;cursor:pointer}
.logout{background:#414141;color:white}
.game{display:grid;grid-template-columns:1fr 110px;gap:10px;align-items:center;border-bottom:1px solid #ddd;padding:10px 0}
.game input{margin:0}
.msg{margin:10px 0;font-weight:bold}
.hidden{display:none}
.small{color:#555;font-size:13px}
</style>
</head>
<body>
<header>Punjab Satta King Fast - Admin</header>
<div class="wrap">
  <div id="loginBox" class="panel">
    <h2>Admin Login</h2>
    <input id="password" type="password" placeholder="Enter Admin Password">
    <button id="loginBtn">Login</button>
    <div id="loginMsg" class="msg"></div>
  </div>

  <div id="adminBox" class="hidden">
    <div class="panel">
      <h2>Update Today's Results</h2>
      <div id="today" class="small"></div>
      <div id="games"></div>
      <div id="saveMsg" class="msg"></div>
      <button id="saveBtn">Save All Results</button>
      <button id="logoutBtn" class="logout">Logout</button>
    </div>
  </div>
</div>

<script>
const GAMES = ${JSON.stringify(GAMES)};

async function api(url, options) {
  const response = await fetch(url, options || {});
  let data;
  try { data = await response.json(); }
  catch { throw new Error("Server response error"); }
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showAdmin() {
  document.getElementById("loginBox").classList.add("hidden");
  document.getElementById("adminBox").classList.remove("hidden");
  document.getElementById("games").innerHTML = GAMES.map(function(game, i) {
    return '<div class="game"><strong>' + game +
      '</strong><input id="result' + i +
      '" type="text" maxlength="20" placeholder="Result"></div>';
  }).join("");
}

async function loadData() {
  const data = await api("/api/data");
  document.getElementById("today").textContent =
    "Date: " + data.date + " (India)";
  GAMES.forEach(function(game, i) {
    const found = data.results.find(r => r.game === game);
    document.getElementById("result" + i).value =
      found ? found.result : "";
  });
}

document.getElementById("loginBtn").onclick = async function() {
  const password = document.getElementById("password").value;
  const msg = document.getElementById("loginMsg");
  msg.textContent = "Please wait...";
  try {
    await api("/api/login", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({password: password})
    });
    showAdmin();
    await loadData();
  } catch (e) {
    msg.textContent = e.message;
  }
};

document.getElementById("saveBtn").onclick = async function() {
  const msg = document.getElementById("saveMsg");
  msg.textContent = "Saving...";
  try {
    const results = GAMES.map(function(game, i) {
      return {
        game: game,
        result: document.getElementById("result" + i).value.trim()
      };
    }).filter(r => r.result !== "");

    await api("/api/save", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({results: results})
    });
    msg.textContent = "Results saved successfully!";
  } catch (e) {
    msg.textContent = e.message;
  }
};

document.getElementById("logoutBtn").onclick = async function() {
  await fetch("/api/logout", {method:"POST"});
  location.reload();
};

(async function() {
  try {
    const data = await api("/api/me");
    if (data.loggedIn) {
      showAdmin();
      await loadData();
    }
  } catch (e) {}
})();
</script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (path === "/" && method === "GET") {
      return new Response(HTML, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }

    if (path === "/api/login" && method === "POST") {
      if (!env.ADMIN_PASSWORD) {
        return json({error: "ADMIN_PASSWORD secret is missing"}, 500);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({error: "Invalid request"}, 400);
      }

      if (body.password !== env.ADMIN_PASSWORD) {
        return json({error: "Wrong password"}, 401);
      }

      const token = await makeToken(env.ADMIN_PASSWORD);
      return json(
        {success: true},
        200,
        {
          "Set-Cookie": "pskf_admin=" + token +
            "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800"
        }
      );
    }

    if (path === "/api/logout" && method === "POST") {
      return json(
        {success: true},
        200,
        {
          "Set-Cookie": "pskf_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"
        }
      );
    }

    if (path === "/api/me" && method === "GET") {
      return json({success: true, loggedIn: await checkLogin(request, env)});
    }

    if (path.startsWith("/api/")) {
      if (!(await checkLogin(request, env))) {
        return json({error: "Please login again"}, 401);
      }

      if (!env.PUNJAB_DB) {
        return json({error: "PUNJAB_DB binding is missing"}, 500);
      }

      if (path === "/api/data" && method === "GET") {
        const date = indiaDate();
        const rows = await env.PUNJAB_DB.prepare(
          "SELECT game, result FROM results WHERE result_date = ?"
        ).bind(date).all();

        return json({
          success: true,
          date: date,
          results: rows.results || []
        });
      }

      if (path === "/api/save" && method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return json({error: "Invalid request"}, 400);
        }

        if (!Array.isArray(body.results)) {
          return json({error: "Results list missing"}, 400);
        }

        const date = indiaDate();
        const now = new Date().toISOString();
        const statements = [];

        for (const item of body.results) {
          if (!GAMES.includes(item.game)) {
            return json({error: "Invalid game name"}, 400);
          }

          const result = String(item.result || "").trim();
          if (!result || result.length > 20) {
            return json({error: "Invalid result for " + item.game}, 400);
          }

          statements.push(
            env.PUNJAB_DB.prepare(
              "DELETE FROM results WHERE game = ? AND result_date = ?"
            ).bind(item.game, date)
          );

          statements.push(
            env.PUNJAB_DB.prepare(
              "INSERT INTO results (game, result_date, result, updated_at) VALUES (?, ?, ?, ?)"
            ).bind(item.game, date, result, now)
          );
        }

        if (statements.length) {
          await env.PUNJAB_DB.batch(statements);
        }

        return json({success: true, message: "Results saved"});
      }

      return json({error: "API not found"}, 404);
    }

    return json({error: "Not found"}, 404);
  }
};
