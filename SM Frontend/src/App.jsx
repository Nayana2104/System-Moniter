import { useEffect, useState, useCallback } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────
const API = "http://localhost:8080";

const PERIOD_OPTIONS = [
  { label: "Seconds", value: "seconds" },
  { label: "Minutes", value: "minutes" },
  { label: "Hours",   value: "hours"   },
  { label: "Days",    value: "days"    },
  { label: "Months",  value: "months"  },
];

const RANGE_BY_PERIOD = {
  seconds: { min: 10,  max: 300, default: 60  },
  minutes: { min: 1,   max: 60,  default: 5   },
  hours:   { min: 1,   max: 24,  default: 1   },
  days:    { min: 1,   max: 30,  default: 1   },
  months:  { min: 1,   max: 3,   default: 1   },
};

// step for the value dropdown so seconds doesn't have 300 options
const STEP_BY_PERIOD = {
  seconds: 10,
  minutes: 1,
  hours:   1,
  days:    1,
  months:  1,
};

// human-readable suffix shown in the status bar
const PERIOD_LABEL = {
  seconds: "Second(s)",
  minutes: "Minute(s)",
  hours:   "Hour(s)",
  days:    "Day(s)",
  months:  "Month(s)",
};

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────
const formatUptime = (seconds) => {
  if (!seconds) return "N/A";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
};

const round2 = (n) => Number(Number(n).toFixed(2));

const statusFromCPU = (cpu) => {
  if (cpu > 85) return { label: "CRITICAL", color: "#ef4444" };
  if (cpu > 70) return { label: "WARNING",  color: "#f97316" };
  return             { label: "GOOD",     color: "#22c55e" };
};

// ─────────────────────────────────────────────
// Shared chart colours
// ─────────────────────────────────────────────
const CHART_COLORS = {
  cpu:    "#6366f1",
  memory: "#22d3ee",
  disk:   "#f59e0b",
};

// ─────────────────────────────────────────────
// Shared styles
// ─────────────────────────────────────────────
const selectStyle = {
  padding:      "7px 12px",
  borderRadius: "6px",
  border:       "1px solid #3f3f5a",
  background:   "#1e1e2e",
  color:        "#ffffff",
  fontSize:     "13px",
  cursor:       "pointer",
  outline:      "none",
};

const cardStyle = {
  background:   "#2a2a3a",
  padding:      "14px 16px",
  borderRadius: "8px",
  border:       "1px solid #3f3f5a",
};

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────
function InfoCard({ title, value, color = "#ffffff" }) {
  return (
    <div style={cardStyle}>
      <div
        style={{
          fontSize:      "11px",
          color:         "#9ca3af",
          letterSpacing: "0.05em",
          textTransform: "uppercase",
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop:  "6px",
          fontSize:   "17px",
          fontWeight: 700,
          color,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function TabButton({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding:      "8px 28px",
        borderRadius: "6px",
        border:       "none",
        cursor:       "pointer",
        fontWeight:   600,
        fontSize:     "14px",
        transition:   "all 0.2s",
        background:   active ? "#6366f1" : "#2a2a3a",
        color:        active ? "#ffffff" : "#9ca3af",
        boxShadow:    active ? "0 0 0 2px #6366f150" : "none",
      }}
    >
      {label}
    </button>
  );
}

function MetricChart({
  data,
  title,
  dataKey,
  color,
  yDomain = [0, 100],
  unit = "%",
}) {
  return (
    <div style={{ marginBottom: "20px" }}>
      <p
        style={{
          margin:        "0 0 6px 0",
          color:         "#9ca3af",
          fontSize:      "12px",
          textTransform: "uppercase",
        }}
      >
        {title}
      </p>
      <div style={{ height: "160px" }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={color} stopOpacity={0.25} />
                <stop offset="95%" stopColor={color} stopOpacity={0}    />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#2e2e4a" strokeDasharray="3 3" />
            <XAxis
              dataKey="time"
              tick={{ fill: "#6b7280", fontSize: 10 }}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={yDomain}
              tick={{ fill: "#6b7280", fontSize: 10 }}
              unit={unit}
            />
            <Tooltip
              contentStyle={{
                background:   "#1e1e2e",
                border:       "1px solid #3f3f5a",
                color:        "#fff",
                borderRadius: "6px",
              }}
              formatter={(v) => [`${round2(v)}${unit}`, title]}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2}
              fill={`url(#grad-${dataKey})`}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Layout helpers
// ─────────────────────────────────────────────
function SectionLabel({ children }) {
  return (
    <p
      style={{
        margin:        "16px 0 8px 0",
        color:         "#6b7280",
        fontSize:      "11px",
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        fontWeight:    600,
      }}
    >
      {children}
    </p>
  );
}

function CardGrid({ children }) {
  return (
    <div
      style={{
        display:             "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        gap:                 "10px",
        marginBottom:        "8px",
      }}
    >
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────
// Period / Value selector  (reused in HistoryTab)
// ─────────────────────────────────────────────
function PeriodSelector({ period, rangeValue, onPeriodChange, onValueChange, onRefresh, loading, error, dataLength }) {

  // Build value options with the correct step for the current period
  const { min, max } = RANGE_BY_PERIOD[period];
  const step         = STEP_BY_PERIOD[period];
  const valueOptions = [];

  for (let i = min; i <= max; i += step) {
    valueOptions.push(i);
  }

  // Make sure the current rangeValue is always in the list
  if (!valueOptions.includes(rangeValue)) {
    valueOptions.unshift(rangeValue);
    valueOptions.sort((a, b) => a - b);
  }

  const statusText = loading
    ? "Loading…"
    : error
    ? `Error: ${error}`
    : `${dataLength} data point(s) — Last ${rangeValue} ${PERIOD_LABEL[period]}`;

  return (
    <div
      style={{
        display:      "flex",
        alignItems:   "center",
        gap:          "12px",
        marginBottom: "20px",
        flexWrap:     "wrap",
        background:   "#2a2a3a",
        padding:      "14px 16px",
        borderRadius: "8px",
        border:       "1px solid #3f3f5a",
      }}
    >
      {/* ── Label ── */}
      <span style={{ color: "#9ca3af", fontSize: "13px" }}>View last</span>

      {/* ── Value dropdown ── */}
      <select
        value={rangeValue}
        onChange={(e) => onValueChange(Number(e.target.value))}
        style={selectStyle}
      >
        {valueOptions.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>

      {/* ── Period dropdown ── */}
      <select
        value={period}
        onChange={(e) => onPeriodChange(e.target.value)}
        style={selectStyle}
      >
        {PERIOD_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* ── Refresh button ── */}
      <button
        onClick={onRefresh}
        disabled={loading}
        style={{
          padding:      "8px 18px",
          borderRadius: "6px",
          border:       "none",
          background:   loading ? "#4b4b6a" : "#6366f1",
          color:        "#fff",
          fontWeight:   600,
          cursor:       loading ? "not-allowed" : "pointer",
          fontSize:     "13px",
          transition:   "background 0.2s",
        }}
      >
        {loading ? "Loading…" : "Refresh"}
      </button>

      {/* ── Status text ── */}
      <span
        style={{
          color:      error ? "#ef4444" : "#6b7280",
          fontSize:   "12px",
          marginLeft: "auto",
        }}
      >
        {statusText}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────
// Live Tab
// ─────────────────────────────────────────────
function LiveTab({ staticInfo }) {
  const [data,   setData]   = useState([]);
  const [buffer, setBuffer] = useState([]);

  const loadLiveData = useCallback(async () => {
    try {
      const res  = await fetch(`${API}/dynamic-history`);
      const json = await res.json();
      const history = Array.isArray(json) ? json : [];
      const formatted = history.map((item) => ({
        time:   item.time,
        cpu:    round2(item.cpu_usage_percent),
        memory: round2(item.memory_used_percent),
        disk:   round2(item.disk_used_percent),
        uptime: item.uptime_seconds,
      }));
      setBuffer((prev) => [...prev, ...formatted]);
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Poll backend every 9 s
  useEffect(() => {
    loadLiveData();
    const id = setInterval(loadLiveData, 9000);
    return () => clearInterval(id);
  }, [loadLiveData]);

  // Drain buffer at 900 ms cadence → smooth chart update
  useEffect(() => {
    const id = setInterval(() => {
      setBuffer((prevBuf) => {
        if (prevBuf.length === 0) return prevBuf;
        const next = prevBuf[0];
        setData((prevData) => {
          const updated = [...prevData, next];
          if (updated.length > 10) updated.shift();
          return [...updated];
        });
        return prevBuf.slice(1);
      });
    }, 900);
    return () => clearInterval(id);
  }, []);

  const last           = data[data.length - 1];
  const current        = last?.cpu    ?? 0;
  const currentMem     = last?.memory ?? 0;
  const currentDisk    = last?.disk   ?? 0;
  const currentUptime  = last?.uptime ?? 0;
  const avg  = data.length ? Math.round(data.reduce((s, d) => s + d.cpu, 0) / data.length) : 0;
  const peak = data.length ? Math.max(...data.map((d) => d.cpu)) : 0;
  const { label: statusLabel, color: statusColor } = statusFromCPU(current);

  return (
    <div>
      {/* ── Static system info ── */}
      {staticInfo && (
        <>
          <SectionLabel>System Info</SectionLabel>
          <CardGrid>
            <InfoCard title="Hostname"     value={staticInfo.hostname}                />
            <InfoCard title="OS"           value={staticInfo.os}                      />
            <InfoCard title="Platform"     value={staticInfo.platform}                />
            <InfoCard title="Total Memory" value={`${staticInfo.memory_total_gb} GB`} />
            <InfoCard title="Total Disk"   value={`${staticInfo.disk_total_gb} GB`}   />
          </CardGrid>
        </>
      )}

      {/* ── Live charts ── */}
      <SectionLabel>Live Charts</SectionLabel>
      <MetricChart data={data} title="CPU Usage"    dataKey="cpu"    color={CHART_COLORS.cpu}    />
      <MetricChart data={data} title="Memory Usage" dataKey="memory" color={CHART_COLORS.memory} />
      <MetricChart data={data} title="Disk Usage"   dataKey="disk"   color={CHART_COLORS.disk}   />

      {/* ── CPU stats ── */}
      <SectionLabel>CPU Stats</SectionLabel>
      <CardGrid>
        <InfoCard title="Current CPU" value={`${current}%`}    />
        <InfoCard title="Average CPU" value={`${avg}%`}        />
        <InfoCard title="Peak CPU"    value={`${peak}%`}       />
        <InfoCard title="Status"      value={statusLabel} color={statusColor} />
      </CardGrid>

      {/* ── System stats ── */}
      <SectionLabel>System Stats</SectionLabel>
      <CardGrid>
        <InfoCard title="Memory Used" value={`${currentMem}%`}            />
        <InfoCard title="Disk Used"   value={`${currentDisk}%`}           />
        <InfoCard title="Uptime"      value={formatUptime(currentUptime)} />
      </CardGrid>
    </div>
  );
}

// ─────────────────────────────────────────────
// History Tab
// ─────────────────────────────────────────────
function HistoryTab() {
  const [period,      setPeriod]      = useState("minutes");
  const [rangeValue,  setRangeValue]  = useState(RANGE_BY_PERIOD["minutes"].default);
  const [historyData, setHistoryData] = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState(null);

  // When period changes reset value to that period's default
  const handlePeriodChange = (newPeriod) => {
    setPeriod(newPeriod);
    setRangeValue(RANGE_BY_PERIOD[newPeriod].default);
  };

  const fetchHistory = useCallback(async (p, v) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API}/historical-data?period=${p}&value=${v}`);
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const json      = await res.json();
      const formatted = (Array.isArray(json) ? json : []).map((item) => ({
        time:   item.time,
        cpu:    round2(item.cpu_usage_percent),
        memory: round2(item.memory_used_percent),
        disk:   round2(item.disk_used_percent),
        uptime: item.uptime_seconds,
      }));
      setHistoryData(formatted);
    } catch (e) {
      setError(e.message);
      setHistoryData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-fetch on period / value change
  useEffect(() => {
    fetchHistory(period, rangeValue);
  }, [period, rangeValue, fetchHistory]);

  // Summary stats
  const avgCPU  = historyData.length ? round2(historyData.reduce((s, d) => s + d.cpu,    0) / historyData.length) : 0;
  const peakCPU = historyData.length ? Math.max(...historyData.map((d) => d.cpu))                                  : 0;
  const avgMem  = historyData.length ? round2(historyData.reduce((s, d) => s + d.memory, 0) / historyData.length) : 0;
  const avgDisk = historyData.length ? round2(historyData.reduce((s, d) => s + d.disk,   0) / historyData.length) : 0;

  return (
    <div>
      {/* ── Controls ── */}
      <PeriodSelector
        period={period}
        rangeValue={rangeValue}
        onPeriodChange={handlePeriodChange}
        onValueChange={setRangeValue}
        onRefresh={() => fetchHistory(period, rangeValue)}
        loading={loading}
        error={error}
        dataLength={historyData.length}
      />

      {/* ── Empty state ── */}
      {!loading && historyData.length === 0 && (
        <div
          style={{
            textAlign:    "center",
            padding:      "48px",
            color:        "#6b7280",
            background:   "#2a2a3a",
            borderRadius: "8px",
            border:       "1px solid #3f3f5a",
            marginBottom: "20px",
          }}
        >
          <div style={{ fontSize: "40px", marginBottom: "12px" }}>📭</div>
          <div style={{ fontSize: "16px" }}>No historical data available for this range.</div>
          <div style={{ fontSize: "13px", marginTop: "6px" }}>
            Data is collected every 10 seconds. Check back after some time.
          </div>
        </div>
      )}

      {/* ── Charts ── */}
      {historyData.length > 0 && (
        <>
          <MetricChart data={historyData} title="CPU Usage"    dataKey="cpu"    color={CHART_COLORS.cpu}    />
          <MetricChart data={historyData} title="Memory Usage" dataKey="memory" color={CHART_COLORS.memory} />
          <MetricChart data={historyData} title="Disk Usage"   dataKey="disk"   color={CHART_COLORS.disk}   />

          {/* ── Summary ── */}
          <SectionLabel>Historical Summary</SectionLabel>
          <CardGrid>
            <InfoCard title="Avg CPU"    value={`${avgCPU}%`}  color={CHART_COLORS.cpu}    />
            <InfoCard title="Peak CPU"   value={`${peakCPU}%`} color={CHART_COLORS.cpu}    />
            <InfoCard title="Avg Memory" value={`${avgMem}%`}  color={CHART_COLORS.memory} />
            <InfoCard title="Avg Disk"   value={`${avgDisk}%`} color={CHART_COLORS.disk}   />
          </CardGrid>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Root App
// ─────────────────────────────────────────────
const App = () => {
  const [activeTab,  setActiveTab]  = useState("live");
  const [staticInfo, setStaticInfo] = useState(null);

  useEffect(() => {
    fetch(`${API}/static-info`)
      .then((r) => r.json())
      .then(setStaticInfo)
      .catch(console.error);
  }, []);

  return (
    <div
      style={{
        minHeight:   "100vh",
        background:  "#0f0f1a",
        color:       "#ffffff",
        fontFamily:  "'Inter', 'Segoe UI', Arial, sans-serif",
        padding:     "20px",
        boxSizing:   "border-box",
      }}
    >
      <div style={{ maxWidth: "960px", margin: "0 auto" }}>
        {/* ── Header ── */}
        <div
          style={{
            display:        "flex",
            alignItems:     "center",
            justifyContent: "space-between",
            marginBottom:   "20px",
            flexWrap:       "wrap",
            gap:            "12px",
          }}
        >
          <div>
            <h1
              style={{
                margin:     0,
                fontSize:   "22px",
                fontWeight: 700,
                color:      "#e2e8f0",
              }}
            >
               System Performance Monitor
            </h1>
            <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "#6b7280" }}>
              {staticInfo
                ? `${staticInfo.hostname} · ${staticInfo.platform}`
                : "Connecting…"}
            </p>
          </div>

          {/* ── Tabs ── */}
          <div style={{ display: "flex", gap: "8px" }}>
            <TabButton
              label="Live"
              active={activeTab === "live"}
              onClick={() => setActiveTab("live")}
            />
            <TabButton
              label="History"
              active={activeTab === "history"}
              onClick={() => setActiveTab("history")}
            />
          </div>
        </div>

        {/* ── Tab content ── */}
        {activeTab === "live" ? (
          <LiveTab staticInfo={staticInfo} />
        ) : (
          <HistoryTab />
        )}
      </div>
    </div>
  );
};

export default App;