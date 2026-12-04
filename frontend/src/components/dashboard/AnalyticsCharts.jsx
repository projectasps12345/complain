import React from 'react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

const CATEGORY_COLORS = [
  '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6', '#f97316'
];

const PRIORITY_COLOR_MAP = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#10b981'
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: 'rgba(15, 23, 42, 0.95)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '8px',
        padding: '10px 14px',
        color: '#fff',
        boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
        fontSize: '0.825rem'
      }}>
        <div style={{ fontWeight: 700, marginBottom: '4px' }}>{label || payload[0].name}</div>
        <div style={{ color: 'var(--accent-cyan)' }}>
          Complaints: <strong>{payload[0].value}</strong>
        </div>
      </div>
    );
  }
  return null;
};

export default function AnalyticsCharts({ breakdownData, departmentData }) {
  const categoryData = breakdownData?.categoryData || [];
  const priorityData = breakdownData?.priorityData || [];
  const wardData = (breakdownData?.wardData || []).slice(0, 6);
  const departments = (departmentData || []).slice(0, 6);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="grid-cols-2">
        {/* Category Breakdown (Donut) */}
        <div className="glass-card analytics-chart-card" style={{ padding: 'clamp(14px, 3vw, 20px)' }}>
          <h3 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
            Complaints by Civic Category
          </h3>
          {categoryData.length > 0 ? (
            <div className="analytics-donut-layout">
              <div className="analytics-donut-canvas">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="analytics-donut-legend">
                {categoryData.map((entry, index) => (
                  <div key={`legend-${entry.name}-${index}`} className="analytics-legend-item">
                    <span
                      className="analytics-legend-swatch"
                      style={{ background: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }}
                    />
                    <span className="analytics-legend-label" title={entry.name}>
                      {entry.name}
                    </span>
                    <span className="analytics-legend-value">{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '220px', color: 'var(--text-muted)' }}>
              No category data available
            </div>
          )}
        </div>

        {/* Priority Distribution (Bar) */}
        <div className="glass-card analytics-chart-card" style={{ padding: 'clamp(14px, 3vw, 20px)' }}>
          <h3 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '12px' }}>
            ML Priority Distribution &amp; Risk Levels
          </h3>
          <div style={{ height: '240px', width: '100%' }}>
            {priorityData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 10, right: 20, left: -10, bottom: 20 }}>
                  <XAxis 
                    dataKey="name" 
                    stroke="var(--text-muted)" 
                    fontSize={12} 
                  />
                  <YAxis stroke="var(--text-muted)" fontSize={12} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {priorityData.map((entry, index) => (
                      <Cell key={`prio-${index}`} fill={PRIORITY_COLOR_MAP[entry.name] || '#3b82f6'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
                No priority data available
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Department Resolution Leaderboard */}
      <div className="glass-card" style={{ padding: 'clamp(14px, 3vw, 20px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', margin: 0 }}>
            Department Workload & Resolution Performance
          </h3>
          <span style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            ↔ Scroll horizontally
          </span>
        </div>
        <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
          <table style={{ minWidth: '820px', width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Department</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Department Head</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Total Assigned</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Resolved</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Resolution Rate</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>SLA Breaches</th>
                <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Satisfaction</th>
              </tr>
            </thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                    {d.name} <span style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)' }}>({d.code})</span>
                  </td>
                  <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{d.head_name || 'N/A'}</td>
                  <td style={{ padding: '12px 14px', fontWeight: 700, whiteSpace: 'nowrap' }}>{d.totalAssigned}</td>
                  <td style={{ padding: '12px 14px', color: 'var(--accent-emerald)', fontWeight: 700, whiteSpace: 'nowrap' }}>{d.resolved}</td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '60px', height: '6px', background: 'var(--bg-surface-elevated)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${d.resolutionRate}%`, height: '100%', background: '#10b981' }}></div>
                      </div>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{d.resolutionRate}%</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                    {d.slaBreaches > 0 ? (
                      <span className="badge badge-critical" style={{ fontSize: '0.7rem', whiteSpace: 'nowrap' }}>{d.slaBreaches} Breaches</span>
                    ) : (
                      <span style={{ color: 'var(--accent-emerald)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>0 (100% On-time)</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#fbbf24', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    ★ {d.satisfactionRating} / 5.0
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
