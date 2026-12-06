import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import styles from "./Observatory.module.css";

const FALLBACK = {
  title: "The Cosmic Cliffs of the Carina Nebula",
  summary:
    "Live news is unreachable right now. This is NGC 3324 in the Carina Nebula as seen by the James Webb Space Telescope — the edge of a gaseous cavity carved by the radiation of young, massive stars, about 7,600 light-years away.",
  image:
    "https://assets.science.nasa.gov/dynamicimage/assets/science/missions/webb/science/2022/07/STScI-01GA6KKWG229B16K4Q38CH3BXS.png?w=900&h=521&fit=crop&crop=faces%2Cfocalpoint",
  url: "https://science.nasa.gov/missions/webb/nasas-webb-reveals-cosmic-cliffs-glittering-landscape-of-star-birth/",
  source: "NASA (offline fallback)",
  date: null,
};

const fromSnapi = (a) => ({
  title: a.title,
  summary: a.summary,
  image: a.image_url,
  url: a.url,
  source: a.news_site || "Spaceflight News",
  date: a.published_at,
});

async function fetchBrief() {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const cached = JSON.parse(localStorage.getItem("astraeus.brief") || "null");
    if (cached?.day === today) return cached.data;
  } catch {
    /* storage unavailable */
  }

  const attempts = [
    // Vercel function (production) — avoids CORS and rate limits
    async () => {
      const r = await fetch("/api/space-news");
      if (!r.ok) throw new Error();
      const a = (await r.json()).results?.[0];
      if (!a) throw new Error();
      return fromSnapi(a);
    },
    // Spaceflight News API directly (works in local dev)
    async () => {
      const r = await fetch("https://api.spaceflightnewsapi.net/v4/articles/?limit=1");
      if (!r.ok) throw new Error();
      const a = (await r.json()).results?.[0];
      if (!a) throw new Error();
      return fromSnapi(a);
    },
    async () => {
      const r = await fetch("/api/esa-news");
      if (!r.ok) throw new Error();
      const j = await r.json();
      const it = j?.[0] || j.results?.[0] || j.items?.[0];
      if (!it) throw new Error();
      return {
        title: it.title,
        summary: it.description,
        image: it.image?.url || "",
        url: it.permalink || it.links?.[0]?.href || "https://www.esa.int/",
        source: "European Space Agency",
        date: null,
      };
    },
  ];

  for (const attempt of attempts) {
    try {
      const data = await attempt();
      try {
        localStorage.setItem("astraeus.brief", JSON.stringify({ day: today, data }));
      } catch {
        /* storage unavailable */
      }
      return data;
    } catch {
      /* try the next source */
    }
  }
  return FALLBACK;
}

export default function SpaceBrief() {
  const [brief, setBrief] = useState(null);
  useEffect(() => {
    let alive = true;
    fetchBrief().then((b) => alive && setBrief(b));
    return () => {
      alive = false;
    };
  }, []);

  if (!brief) return <p className={styles.muted}>Tuning the antenna…</p>;

  return (
    <article className={styles.brief}>
      {brief.image && <img src={brief.image} alt="" className={styles.briefImg} loading="lazy" />}
      <div className={styles.briefText}>
        <p className="eyebrow">
          {brief.source}
          {brief.date && ` · ${new Date(brief.date).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`}
        </p>
        <h3 className={styles.briefTitle}>{brief.title}</h3>
        <p className={styles.briefSummary}>{brief.summary}</p>
        {brief.url && (
          <a className="btn ghost" href={brief.url} target="_blank" rel="noreferrer">
            Read the article <ExternalLink size={12} strokeWidth={1.5} />
          </a>
        )}
      </div>
    </article>
  );
}
