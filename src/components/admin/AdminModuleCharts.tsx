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
  const percentages = items.map((item) => total ? (Math.max(0, item.value) / total) * 100 : 0);
  if (total > 0) {
    const wholePercentages = percentages.map(Math.floor);
    const unassignedPercentage = 100 - wholePercentages.reduce((sum, value) => sum + value, 0);
    const remainderOrder = percentages
      .map((value, index) => ({ index, fraction: value - wholePercentages[index] }))
      .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
    for (let index = 0; index < unassignedPercentage && index < remainderOrder.length; index += 1) {
      wholePercentages[remainderOrder[index].index] += 1;
    }
    percentages.splice(0, percentages.length, ...wholePercentages);
  }
  const palette = ['#5B112B', '#C5A46D', '#8B5365', '#A97982', '#D8C2B7', '#742D49', '#B28B58'];
  const colorFor = (item: typeof items[number], index: number) => {
    if (item.color?.includes('emerald') || item.color?.includes('green')) return '#758C78';
    if (item.color?.includes('rose')) return '#A97982';
    if (item.color?.includes('amber') || item.color?.includes('yellow')) return '#C5A46D';
    if (item.color?.includes('sky') || item.color?.includes('blue')) return '#8B5365';
    if (item.color?.includes('slate')) return '#A99A90';
    if (item.color?.includes('violet')) return '#742D49';
    return palette[index % palette.length];
  };
  let cursor = 0;
  const segments = items.map((item, index) => {
    const start = cursor;
    cursor += total ? Math.max(0, item.value) / total * 100 : 0;
    return `${colorFor(item, index)} ${start}% ${cursor}%`;
  });
  return (
    <section className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 shadow-[0_5px_18px_rgba(50,16,30,.04)] sm:p-5">
      <div className="flex items-center justify-between gap-3"><h3 className="font-serif text-lg text-[#32101E]">{title}</h3><span className="text-[10px] font-semibold text-[#8b7a71]">{unit === '₹' ? `₹${Math.round(total).toLocaleString('en-IN')}` : `${total.toLocaleString('en-IN')} ${unit}`}</span></div>
      {items.length ? <div className="mt-5 grid min-w-0 items-center gap-5 sm:grid-cols-[minmax(128px,auto)_minmax(0,1fr)]">
        <div className="mx-auto grid h-36 w-36 shrink-0 place-items-center rounded-full" style={{ background: total ? `conic-gradient(${segments.join(', ')})` : '#eee6df' }} role="img" aria-label={`${title}: ${total.toLocaleString('en-IN')} ${unit}`}>
          <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center shadow-inner"><strong className="font-serif text-2xl tabular-nums text-[#32101E]">{total.toLocaleString('en-IN')}</strong><span className="text-[10px] uppercase tracking-[.14em] text-[#897970]">{unit}</span></div>
        </div>
        <ul className="grid min-w-0 gap-2 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-1">
          {items.map((item, index) => (
            <li key={item.label} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-[#FBF8F5] px-3 py-2 text-[11px]">
              <span className="flex min-w-0 items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorFor(item, index) }}/><span className="truncate capitalize text-[#624e46]">{item.label}</span></span>
              <span className="shrink-0 text-right"><b className="tabular-nums text-[#32101E]">{unit === '₹' ? `₹${Math.round(item.value).toLocaleString('en-IN')}` : item.value.toLocaleString('en-IN')}</b><span className="ml-1 text-[#96847a]">{percentages[index]}%</span></span>
            </li>
          ))}
        </ul>
      </div> : <p className="mt-4 rounded-xl bg-[#fbf8f5] p-4 text-center text-xs text-[#897970]">No records are available for this chart.</p>}
    </section>
  );
};
