import React from 'react';

export interface ModuleMetric {
  label: string;
  value: string | number;
  detail?: string;
}

export const ModuleMetrics: React.FC<{ items: ModuleMetric[] }> = ({ items }) => (
  <section className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Module summary">
    {items.map((item) => (
      <article key={item.label} className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 shadow-[0_5px_18px_rgba(50,16,30,.04)] sm:p-5">
        <p className="truncate text-[10px] font-bold uppercase tracking-[.14em] text-[#96847a]">{item.label}</p>
        <p className="mt-2 truncate font-serif text-2xl tabular-nums text-[#32101E]" title={String(item.value)}>{item.value}</p>
        {item.detail && <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-[#8b7a71]">{item.detail}</p>}
      </article>
    ))}
  </section>
);

export const ModuleDistribution: React.FC<{ title: string; items: Array<{ label: string; value: number; color?: string }>; unit?: string; }> = ({ title, items, unit = 'records' }) => {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <section className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 shadow-[0_5px_18px_rgba(50,16,30,.04)] sm:p-5">
      <div className="flex items-center justify-between gap-3"><h3 className="font-serif text-lg text-[#32101E]">{title}</h3><span className="text-[10px] font-semibold text-[#8b7a71]">{unit === '₹' ? `₹${Math.round(total).toLocaleString('en-IN')}` : `${total.toLocaleString('en-IN')} ${unit}`}</span></div>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between gap-3 text-[11px]"><span className="truncate text-[#624e46]">{item.label}</span><span className="font-semibold tabular-nums text-[#32101E]">{unit === '₹' ? `₹${Math.round(item.value).toLocaleString('en-IN')}` : item.value.toLocaleString('en-IN')} <span className="font-normal text-[#96847a]">({total ? Math.round(item.value / total * 100) : 0}%)</span></span></div>
            <div className="h-2 overflow-hidden rounded-full bg-[#f3e7eb]"><div className={`h-full rounded-full ${item.color || 'bg-[#742D49]'}`} style={{ width: `${item.value ? Math.max(2, item.value / max * 100) : 0}%` }} /></div>
          </div>
        ))}
        {items.length === 0 && <p className="rounded-xl bg-[#fbf8f5] p-4 text-center text-xs text-[#897970]">No records are available for this chart.</p>}
      </div>
    </section>
  );
};
