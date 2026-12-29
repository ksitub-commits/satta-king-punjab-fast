
const GAMES = [
  "Jalandhar",
  "Ludhiana",
  "Amritsar",
  "Dubai",
  "Bahrain",
  "Saudi Arabia",
  "Oman"
];

function indiaDate(offset = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const p = {};
  for (const x of parts) p[x.type] = x.value;

  return new Date(Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day) + offset
  )).toISOString().slice(0, 10);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function page(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function bytesToBase64(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

function base64ToBytes(value) {
  const s = atob(value);
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );
  return bytesToBase64(signature);
}

async function makeSession(secret) {
  const expiry = String(Date.now() + 8 * 60 * 60 * 1000);
  const signature = await sign(expiry, secret);
  return expiry + "." + signature;
}

async function isLoggedIn(request, secret) {
  if (!secret) return false;

  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)pskf_admin=([^;]+)/);
  if (!match) return false;

  try {
    const parts = decodeURIComponent(match[1]).split(".");
    if (parts.length !== 2) return false;

    const expiry = parts[0];
    if (Number(expiry) < Date.now()) return false;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    return await crypto.subtle.verify(
      "HMAC",
      key,
      base64ToBytes(parts[1]),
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
header{background:#ed2424;color:white;text-align:center;padding:17px;font-size:23px;font-weight:bold}
main{max-width:650px;margin:18px auto;padding:12px}
.card{background:white;border:1px solid #ddd;border-radius:6px;padding:15px;margin-bottom:12px}
h2{margin:0 0 14px;font-size:20px}
input{width:100%;padding:12px;border:1px solid #aaa;border-radius:4px;font-size:17px;margin:7px 0}
button{background:#29c99a;color:#111;border:0;border-radius:4px;padding:12px 18px;font-size:16px;font-weight:bold;cursor:pointer}
button.red{background:#ed2424;color:white}
.game{border:1px solid #ddd;border-radius:5px;padding:12px;margin:10px 0}
.game strong{display:block;font-size:17px;margin-bottom:5px}
.old{color:#555;font-size:14px;margin:5px 0}
.msg{padding:10px;margin:10px 0;background:#eee;border-radius:4px}
.hidden{display:none}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px}
small{color:#555}
</style>
</head>
<body>
<header>Punjab Satta King Fast</header>
<main>
  <section class="card" id="loginBox">
    <h2>Admin Login</h2>
    <input id="password" type="password" placeholder="Admin Password" autocomplete="current-password">
    <button id="loginBtn">Login</button>
    <div class="msg" id="loginMsg">Enter your admin password.</div>
  </section>

  <section class="card hidden" id="adminBox">
    <div class="top">
      <h2>Update Results</h2>
      <button class="red" id="logoutBtn">Logout</button>
    </div>
    <p><b>Date:</b> <span id="today"></span></p>
    <div class="msg" id="status">Loading results...</div>
    <div id="games"></div>
  </section>
</main>
<script>
const names = ["Jalandhar","Ludhiana","Amritsar","Dubai","Bahrain","Saudi Arabia","Oman"];
const loginBox = document.getElementById("loginBox");
const adminBox = document.getElementById("adminBox");
const loginMsg = document.getElementById("loginMsg");
const statusBox = document.getElementById("status");

async function api(path, options) {
  const response = await fetch(path, options || {});
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new Error(data.message || "Request failed");
  }
  return data;
}

async function checkLogin() {
  try {
    const data = await api("/api/me");
    if (data.loggedIn) {
      loginBox.classList.add("hidden");
      adminBox.classList.remove("hidden");
      await loadResults();
    }
  } catch (e) {
    loginMsg.textContent = e.message;
  }
}

document.getElementById("loginBtn").onclick = async function() {
  loginMsg.textContent = "Checking...";
  try {
    await api("/api/login", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({
        password: document.getElementById("password").value
      })
    });
    document.getElementById("password").value = "";
    loginBox.classList.add("hidden");
    adminBox.classList.remove("hidden");
    await loadResults();
  } catch (e) {
    loginMsg.textContent = e.message;
  }
};

async function loadResults() {
  statusBox.textContent = "Loading...";
  try {
    const data = await api("/api/data");
    document.getElementById("today").textContent = data.today;
    document.getElementById("games").innerHTML = "";

    names.forEach(function(name) {
      const item = data.games[name] || {new:"",old:""};
      const div = document.createElement("div");
      div.className = "game";

      const heading = document.createElement("strong");
      heading.textContent = name;
      div.appendChild(heading);

      const old = document.createElement("div");
      old.className = "old";
      old.textContent = "Old: " + (item.old || "--");
      div.appendChild(old);

      const label = document.createElement("small");
      label.textContent = "Today's New Number";
      div.appendChild(label);

      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "numeric";
      input.maxLength = 20;
      input.placeholder = "Enter new number";
      input.value = item.new || "";
      input.id = "result-" + names.indexOf(name);
      div.appendChild(input);

      const button = document.createElement("button");
      button.textContent = "Save " + name;
      button.onclick = async function() {
        button.disabled = true;
        button.textContent = "Saving...";
        try {
          await api("/api/save", {
            method: "POST",
            headers: {"Content-Type":"application/json"},
            body: JSON.stringify({
              game: name,
              result: input.value.trim()
            })
          });
          statusBox.textContent = name + " result saved successfully.";
          await loadResults();
        } catch (e) {
          statusBox.textContent = "Error: " + e.message;
          button.disabled = false;
          button.textContent = "Save " + name;
        }
      };
      div.appendChild(button);
      document.getElementById("games").appendChild(div);
    });

    statusBox.textContent = "Results loaded. Enter today's number and Save.";
  } catch (e) {
    statusBox.textContent = "Error: " + e.message;
  }
}

document.getElementById("logoutBtn").onclick = async function() {
  try { await api("/api/logout", {method:"POST"}); } catch(e) {}
  adminBox.classList.add("hidden");
  loginBox.classList.remove("hidden");
  loginMsg.textContent = "Logged out.";
};

checkLogin();
</script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": url.origin,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (url.pathname === "/api/login" && request.method === "POST") {
      if (!env.ADMIN_PASSWORD) {
        return json({success:false, message:"ADMIN_PASSWORD secret missing"}, 500);
      }

      try {
        const body = await request.json();
        if (body.password !== env.ADMIN_PASSWORD) {
          return json({success:false, message:"Wrong password"}, 401);
        }

        const token = await makeSession(env.ADMIN_PASSWORD);
        return json({success:true}, 200, {
          "Set-Cookie": "pskf_admin=" + encodeURIComponent(token) +
            "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800"
        });
      } catch {
        return json({success:false, message:"Login request failed"}, 400);
      }
    }

    if (url.pathname === "/api/logout" && request.method === "POST") {
      return json({success:true}, 200, {
        "Set-Cookie": "pskf_admin=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
      });
    }

    if (url.pathname === "/api/me" && request.method === "GET") {
      return json({
        success:true,
        loggedIn: await isLoggedIn(request, env.ADMIN_PASSWORD)
      });
    }

    if (url.pathname.startsWith("/api/")) {
      if (!await isLoggedIn(request, env.ADMIN_PASSWORD)) {
        return json({success:false, message:"Please login again"}, 401);
      }

      if (!env.PUNJAB_DB) {
        return json({success:false, message:"PUNJAB_DB binding missing"}, 500);
      }

      if (url.pathname === "/api/data" && request.method === "GET") {
        try {
          const today = indiaDate(0);
          const yesterday = indiaDate(-1);

          const [todayRows, oldRows] = await Promise.all([
            env.PUNJAB_DB.prepare(
              "SELECT game, result FROM results WHERE date(result_date)=date(?)"
            ).bind(today).all(),
            env.PUNJAB_DB.prepare(
              "SELECT game, result FROM results WHERE date(result_date)=date(?)"
            ).bind(yesterday).all()
          ]);

          const games = {};
          for (const name of GAMES) games[name] = {new:"", old:""};

          for (const row of todayRows.results || []) {
            if (games[row.game]) games[row.game].new = row.result;
          }
          for (const row of oldRows.results || []) {
            if (games[row.game]) games[row.game].old = row.result;
          }

          return json({success:true, today, yesterday, games});
        } catch (error) {
          return json({success:false, message:"Database error: " + String(error)}, 500);
        }
      }

      if (url.pathname === "/api/save" && request.method === "POST") {
        try {
          const body = await request.json();
          const game = String(body.game || "");
          const result = String(body.result || "").trim();

          if (!GAMES.includes(game)) {
            return json({success:false, message:"Invalid game"}, 400);
          }
          if (!result || result.length > 20) {
            return json({success:false, message:"Enter a result (maximum 20 characters)"}, 400);
          }

          const today = indiaDate(0);

          await env.PUNJAB_DB.prepare(
            "DELETE FROM results WHERE game=? AND date(result_date)=date(?)"
          ).bind(game, today).run();

          await env.PUNJAB_DB.prepare(
            "INSERT INTO results (game, result_date, result, updated_at) VALUES (?, ?, ?, ?)"
          ).bind(game, today, result, new Date().toISOString()).run();

          return json({success:true, message:"Result saved", game, date:today});
        } catch (error) {
          return json({success:false, message:"Save failed: " + String(error)}, 500);
        }
      }

      return json({success:false, message:"API route not found"}, 404);
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return page(HTML);
    }

    return new Response("Not found", {status:404});
  }
};
