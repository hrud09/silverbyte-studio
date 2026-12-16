'use client';

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import styles from './store.module.css';

function Sparkline({ values }) {
  if (!values || values.length < 2) return null;
  const w = 100;
  const h = 28;
  const max = Math.max(...values, 1);
  const step = w / (values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 2) - 1).toFixed(1)}`);
  return (
    <svg className={styles.sparkline} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,${h} ${points.join(' ')} ${w},${h}`} className={styles.sparkFill} />
      <polyline points={points.join(' ')} className={styles.sparkLine} />
    </svg>
  );
}

/** change: number (percent) | null when there is nothing to compare with. */
export default function KpiCard({ title, value, change, caption, series, icon: Icon }) {
  let tone = styles.flat;
  let TrendIcon = Minus;
  if (change > 0) { tone = styles.up; TrendIcon = ArrowUpRight; }
  if (change < 0) { tone = styles.down; TrendIcon = ArrowDownRight; }

  return (
    <div className={styles.kpi}>
      <div className={styles.kpiHead}>
        <span className={styles.kpiTitle}>{title}</span>
        {Icon && <Icon size={16} aria-hidden="true" className={styles.kpiIcon} />}
      </div>
      <div className={styles.kpiValue}>{value}</div>
      <div className={styles.kpiFoot}>
        {change !== undefined && (
          <span className={`${styles.delta} ${tone}`}>
            <TrendIcon size={12} aria-hidden="true" />
            {change === null ? 'new' : `${change > 0 ? '+' : ''}${change}%`}
          </span>
        )}
        <span className={styles.kpiCaption}>{caption}</span>
      </div>
      <Sparkline values={series} />
    </div>
  );
}
