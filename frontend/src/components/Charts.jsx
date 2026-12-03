import React from 'react';

export function StatCard({ title, value, icon: Icon, color = 'violet', subtitle, trend }) {
  const colorMap = {
    violet: { border: 'var(--p)', bg: 'var(--p-light)', text: 'var(--p)' },
    green: { border: 'var(--g)', bg: 'var(--g-light)', text: 'var(--g)' },
    orange: { border: 'var(--o)', bg: 'var(--o-light)', text: 'var(--o)' },
    blue: { border: 'var(--blue)', bg: 'var(--blue-light)', text: 'var(--blue)' },
    red: { border: 'var(--r)', bg: 'var(--r-light)', text: 'var(--r)' },
  };

  const c = colorMap[color] || colorMap.violet;

  return (
    <div className={`card stat stat-${color}`}>
      <div className="stat-header">
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--t-muted)' }}>{title}</span>
        {Icon && (
          <div className="stat-icon" style={{ background: c.bg, color: c.text }}>
            <Icon size={18} />
          </div>
        )}
      </div>
      <b>{value ?? 0}</b>
      <div className="row" style={{ marginTop: 6, justifyContent: 'space-between', fontSize: 12 }}>
        {subtitle && <span className="muted">{subtitle}</span>}
        {trend && (
          <span style={{ color: trend > 0 ? 'var(--g)' : 'var(--r)', fontWeight: 600 }}>
            {trend > 0 ? '↑' : '↓'} {Math.abs(trend)}%
          </span>
        )}
      </div>
    </div>
  );
}

export function MetricBarChart({ title, data = [], height = 180, valFormatter = (v) => v }) {
  if (!data || !data.length) {
    return (
      <div className="chart-container">
        <div className="chart-header">
          <h4 className="chart-title">{title}</h4>
        </div>
        <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t-muted)', fontSize: 13 }}>
          No data recorded for this period
        </div>
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value || 0), 1);

  return (
    <div className="chart-container">
      <div className="chart-header">
        <h4 className="chart-title">{title}</h4>
        <span style={{ fontSize: 12, color: 'var(--t-muted)' }}>Peak: {valFormatter(maxVal)}</span>
      </div>
      <div style={{ height, display: 'flex', alignItems: 'flex-end', gap: 12, paddingBottom: 24, position: 'relative' }}>
        {/* Horizontal grid guide */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: '25%', borderTop: '1px dashed #E2E8F0', zIndex: 0 }} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', borderTop: '1px dashed #E2E8F0', zIndex: 0 }} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: '75%', borderTop: '1px dashed #E2E8F0', zIndex: 0 }} />

        {data.map((item, i) => {
          const pct = Math.max(6, Math.min(100, ((item.value || 0) / maxVal) * 100));
          return (
            <div
              key={i}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                height: '100%',
                justifyContent: 'flex-end',
                zIndex: 1,
              }}
            >
              <div
                title={`${item.label}: ${valFormatter(item.value)}`}
                style={{
                  width: '100%',
                  maxWidth: 38,
                  height: `${pct}%`,
                  background: item.color || 'linear-gradient(180deg, #7C3AED 0%, #A78BFA 100%)',
                  borderRadius: '6px 6px 2px 2px',
                  transition: 'height 0.4s ease',
                  cursor: 'pointer',
                  position: 'relative',
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  bottom: 2,
                  fontSize: 11,
                  color: 'var(--t-muted)',
                  whiteSpace: 'nowrap',
                  fontWeight: 500,
                }}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DonutBreakdown({ title, items = [] }) {
  const total = items.reduce((acc, it) => acc + (it.value || 0), 0);

  return (
    <div className="chart-container">
      <div className="chart-header">
        <h4 className="chart-title">{title}</h4>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--p)' }}>Total: {total}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
        {items.map((it, idx) => {
          const pct = total > 0 ? Math.round(((it.value || 0) / total) * 100) : 0;
          return (
            <div key={idx}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: it.color || 'var(--p)' }} />
                  {it.label}
                </span>
                <span style={{ fontWeight: 600 }}>{it.value || 0} ({pct}%)</span>
              </div>
              <div className="bar">
                <i style={{ width: `${pct}%`, background: it.color || 'var(--p)' }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
