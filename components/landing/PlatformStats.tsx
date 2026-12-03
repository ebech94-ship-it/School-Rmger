
"use client";

import { useEffect, useState } from "react";

type PlatformStatsData = {
  schools: number;
  teachers: number;
  students: number;
  visits: number;
  online: number;
};

const metrics: { key: keyof PlatformStatsData; label: string }[] = [
  { key: "schools", label: "Schools" },
  { key: "teachers", label: "Teachers" },
  { key: "students", label: "Students" },
  { key: "visits", label: "Website visits" },
  { key: "online", label: "Online now" },
];

export default function PlatformStats() {
  const [stats, setStats] = useState<PlatformStatsData | null>(null);

  useEffect(() => {
    let visitorId = sessionStorage.getItem("gs-scholar-visitor");

    if (!visitorId) {
      visitorId = crypto.randomUUID();
      sessionStorage.setItem("gs-scholar-visitor", visitorId);
    }

    const track = async (event: "visit" | "heartbeat") => {
      try {
        await fetch("/api/public/platform-stats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId, event }),
        });
      } catch {
        // Tracking failure should not affect the homepage.
      }
    };

    const loadStats = async () => {
      try {
        const result = await fetch("/api/public/platform-stats", {
          cache: "no-store",
        });

        if (!result.ok) return;

        const data = await result.json();
        setStats(data);
      } catch {
        // Keep the statistics hidden if unavailable.
      }
    };

    void track("visit").then(loadStats);

    const heartbeat = window.setInterval(() => {
      void track("heartbeat");
      void loadStats();
    }, 30_000);

    return () => window.clearInterval(heartbeat);
  }, []);

  if (!stats) return null;

  return (
    <section className="border-b border-[#d6c39d] bg-[#111e30] px-5 py-4 text-white sm:px-8">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2 sm:grid-cols-5">
        {metrics.map((metric) => (
          <div
            key={metric.key}
            className="flex min-h-[66px] flex-col items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-center"
          >
            <p className="text-xl font-black tracking-tight text-[#e5c47e] sm:text-2xl">
              {stats[metric.key].toLocaleString()}
              {metric.key !== "online" ? "+" : ""}
            </p>
            <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[1px] text-slate-300 sm:text-[10px]">
              {metric.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
