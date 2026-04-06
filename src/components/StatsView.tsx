import { useEffect, useMemo, useState } from "react";

import type { CountStat, HistoryQuery, StatsResponse, TimelineStat } from "../../shared/types";
import { api } from "../lib/api";
import { formatDuration, formatLabel } from "../lib/format";

type StatsViewProps = {
  defaultFormat: "json" | "csv";
};

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function BarList({ title, items }: { title: string; items: CountStat[] }) {
  const maxValue = Math.max(...items.map((item) => item.count), 1);

  return (
    <article className="panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">Breakdown</span>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="bar-list">
        {items.length > 0 ? (
          items.map((item) => (
            <div key={item.label} className="bar-item">
              <div className="bar-meta">
                <span>{formatLabel(item.label)}</span>
                <strong>{item.count}</strong>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(item.count / maxValue) * 100}%` }} />
              </div>
            </div>
          ))
        ) : (
          <p className="muted-copy">No data points available for this chart yet.</p>
        )}
      </div>
    </article>
  );
}

function TimelineList({ title, items }: { title: string; items: TimelineStat[] }) {
  const maxValue = Math.max(...items.map((item) => item.total), 1);

  return (
    <article className="panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">Trend</span>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="bar-list">
        {items.length > 0 ? (
          items.map((item) => (
            <div key={item.period} className="bar-item">
              <div className="bar-meta">
                <span>{item.period}</span>
                <strong>{item.total}</strong>
              </div>
              <div className="bar-track">
                <div className="bar-fill bar-fill-accent" style={{ width: `${(item.total / maxValue) * 100}%` }} />
              </div>
            </div>
          ))
        ) : (
          <p className="muted-copy">No timeline data has been stored yet.</p>
        )}
      </div>
    </article>
  );
}

export function StatsView({ defaultFormat }: StatsViewProps) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const query = useMemo<HistoryQuery>(
    () => ({
      dateFrom,
      dateTo,
    }),
    [dateFrom, dateTo],
  );

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setErrorMessage("");

    api
      .getStats(query)
      .then((payload) => {
        if (!ignore) {
          setStats(payload);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setErrorMessage(error instanceof Error ? error.message : "Failed to load stats.");
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [query]);

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Stats</span>
            <h2>Operational view of stored test history</h2>
          </div>
          <a className="secondary-button text-link-button" href={api.exportHistoryUrl({ ...query, format: defaultFormat })}>
            Export filtered history
          </a>
        </div>

        <div className="filter-grid">
          <label className="field">
            <span>Date from</span>
            <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
          </label>
          <label className="field">
            <span>Date to</span>
            <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
          </label>
        </div>
      </section>

      {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}
      {loading && !stats ? <p className="callout">Loading stats...</p> : null}

      {stats ? (
        <>
          <section className="metric-grid stagger-grid">
            <MetricCard label="Total runs" value={stats.totalRuns} />
            <MetricCard label="Success count" value={stats.successCount} />
            <MetricCard label="Failure count" value={stats.failureCount} />
            <MetricCard label="Success with matches" value={stats.successWithExactMatchCount} />
            <MetricCard label="Success with no matches" value={stats.successWithNoMatchCount} />
            <MetricCard label="Average latency" value={formatDuration(stats.averageLatencyMs)} />
            <MetricCard label="P95 latency" value={formatDuration(stats.p95LatencyMs)} />
          </section>

          <section className="stagger-grid two-column-grid">
            <BarList title="Response codes" items={stats.byResponseCode} />
            <BarList title="File extensions" items={stats.byFileExtension} />
            <BarList title="Environments" items={stats.byEnvironment} />
            <BarList title="Top exact matches" items={stats.topExactMatches} />
            <BarList title="Top probable matches" items={stats.topProbableMatches} />
            <BarList title="Predicted document types" items={stats.topPredictedDocumentTypes} />
            <TimelineList title="Daily volume" items={stats.dailyVolume} />
            <TimelineList title="Weekly volume" items={stats.weeklyVolume} />
            <TimelineList title="Failure trend" items={stats.failureTrend} />
          </section>
        </>
      ) : null}
    </div>
  );
}
