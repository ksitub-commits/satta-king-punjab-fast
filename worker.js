
const GAMES = [
  { name: "Jalandhar", time: "2:00pm" },
  { name: "Ludhiana", time: "3:00pm" },
  { name: "Amritsar", time: "4:00pm" },
  { name: "Dubai", time: "5:00pm" },
  { name: "Bahrain", time: "6:00pm" },
  { name: "Saudi Arabia", time: "7:00pm" },
  { name: "Oman", time: "8:00pm" }
];

const PERIODS = {
  "1m": 1,
  "3m": 3,
  "6m": 6,
  "1y": 12,
  "5y": 60,
  "10y": 120
};

const SITE_URL =
  "https://satta-king-punjab-fast.punjabsattakingfast.workers.dev";

function indiaDate(offset = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const p = {};
  for (const x of parts) p[x.type] = x.value;

  const d = new Date(Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day) + offset
  ));

  return d.toISOString().slice(0, 10);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

function subtractMonths(date, months) {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 - months, 1));

  const last = new Date(Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    0
  )).getUTCDate();

  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (url.pathname === "/robots.txt") {
      return new Response(
        "User-agent: *\nAllow: /\nSitemap: " +
        SITE_URL + "/sitemap.xml\n",
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600"
          }
        }
      );
    }

    if (url.pathname === "/sitemap.xml") {
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
  </url>
</urlset>`;

      return new Response(sitemap, {
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600"
        }
      });
    }

    if (url.pathname === "/api/results") {
      try {
        if (!env.PUNJAB_DB) {
          return json({
            success: false,
            message: "PUNJAB_DB binding missing"
          }, 500);
        }

        const today = indiaDate();
        const yesterday = indiaDate(-1);
        const period = url.searchParams.get("period") || "10y";

        const startDate = subtractMonths(
          today,
          PERIODS[period] || 120
        );

        const [todayData, oldData, historyData] =
          await Promise.all([
            env.PUNJAB_DB.prepare(
              "SELECT game, result FROM results WHERE date(result_date) = date(?)"
            ).bind(today).all(),

            env.PUNJAB_DB.prepare(
              "SELECT game, result FROM results WHERE date(result_date) = date(?)"
            ).bind(yesterday).all(),

            env.PUNJAB_DB.prepare(
              "SELECT game, result_date, result FROM results " +
              "WHERE date(result_date) >= date(?) " +
              "AND date(result_date) <= date(?) " +
              "ORDER BY date(result_date) DESC, id DESC"
            ).bind(startDate, today).all()
          ]);

        const todayMap = {};
        const oldMap = {};

        for (const r of todayData.results || []) {
          todayMap[r.game] = r.result;
        }

        for (const r of oldData.results || []) {
          oldMap[r.game] = r.result;
        }

        const games = GAMES.map(g => ({
          name: g.name,
          time: g.time,
          new: todayMap[g.name] || "",
          old: oldMap[g.name] || ""
        }));

        const history = historyData.results || [];

        return json({
          success: true,
          website: "Punjab Satta King Fast",
          today,
          yesterday,
          games,
          results: history,
          history
        });

      } catch (error) {
        return json({
          success: false,
          message: "Database error",
          detail: String(error)
        }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Website assets binding missing", {
      status: 500
    });
  }
};
