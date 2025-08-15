"use client";

import React, { useMemo, useState, useEffect } from "react";

// === Cybertify Growth Budget Grid — LinkedIn, Search, Display, Events ===
// Plan spend -> leads -> SQLs -> Opps -> Pipeline -> Weighted Pipeline -> Revenue with a realistic monthly total (default $35k).
// Channels: LinkedIn, Search, Targeted Display (retarget/prospecting), Events. Sectors: Legal, AFSL/Finance, Payments/Fintech. AUD.

const currency = (n: number) =>
  n.toLocaleString("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });

const percentStr = (n: number) => `${(n * 100).toFixed(0)}%`;

type Period = "monthly" | "quarterly";

type PresetKey = "target" | "conservative" | "stretch";

type SectorKey = "legal" | "finance" | "payments";

type ChannelKey = "linkedin" | "search" | "display" | "events";

// === Defaults ===
// 1) All-in monthly budget default = $35k (≈ $420k p.a.)
const DEFAULT_TOTAL_BUDGET = 35_000;

// 2) Channel split (sum to 100%). We'll edit three sliders; Events is the remainder.
const DEFAULT_CHANNEL_SPLIT = {
  linkedin: 40, // %
  search: 35,   // %
  display: 15,  // %
  // events = 10% (computed)
};

// 3) Sector allocation (sum to 100%). We'll edit two sliders; Payments is remainder.
const DEFAULT_SECTOR_SPLIT = {
  legal: 35,    // %
  finance: 40,  // %
  // payments = 25% (computed)
};

// 4) Sector ACVs (editable)
const DEFAULT_SECTORS = [
  { key: "legal" as SectorKey,   name: "Legal (Law Firms)",         acv: 125_000 },
  { key: "finance" as SectorKey, name: "Financial Services (AFSL)", acv: 265_000 },
  { key: "payments" as SectorKey, name: "Payments / Fintech",       acv: 180_000 },
];

// 5) CPL assumptions per channel & sector (editable)
const DEFAULT_CPL: Record<SectorKey, Record<ChannelKey, number>> = {
  legal:   { linkedin: 300, search: 400, display: 350, events: 500 },
  finance: { linkedin: 300, search: 450, display: 380, events: 550 },
  payments:{ linkedin: 300, search: 420, display: 340, events: 500 },
};

export default function BudgetGrid() {
  // View period
  const [period, setPeriod] = useState<Period>("monthly");
  const factor = period === "quarterly" ? 3 : 1; // linear scaling for Q
  const scale = (n: number) => n * factor;

  // All-in monthly budget
  const [totalBudget, setTotalBudget] = useState(DEFAULT_TOTAL_BUDGET);

  // Channel shares (events is computed remainder)
  const [chShare, setChShare] = useState(DEFAULT_CHANNEL_SPLIT);
  const chShareEvents = Math.max(0, 100 - (chShare.linkedin + chShare.search + chShare.display));

  // Sector shares (payments is computed remainder)
  const [secShare, setSecShare] = useState(DEFAULT_SECTOR_SPLIT);
  const secSharePayments = Math.max(0, 100 - (secShare.legal + secShare.finance));

  // Sector ACVs
  const [sectors, setSectors] = useState(DEFAULT_SECTORS);

  // CPLs per sector & channel
  const [cpl, setCpl] = useState<Record<SectorKey, Record<ChannelKey, number>>>(DEFAULT_CPL);

  // Conversion sliders (MQL->SQL by channel)
  const [mqlToSql, setMqlToSql] = useState<Record<ChannelKey, number>>({
    linkedin: 0.20,
    search: 0.15,
    display: 0.15,
    events: 0.30,
  });
  // Stage sliders (global)
  const [sqlToOpp, setSqlToOpp] = useState(0.40);
  const [oppToWin, setOppToWin] = useState(0.20);

  // Preset selection (default to Conservative)
  const [preset, setPreset] = useState<PresetKey>("conservative");
  useEffect(() => { applyPreset("conservative"); }, []);

  // Derived channel totals (monthly)
  const chTotals = useMemo(() => {
    const totals = {
      linkedin: (totalBudget * (chShare.linkedin / 100)) || 0,
      search:   (totalBudget * (chShare.search   / 100)) || 0,
      display:  (totalBudget * (chShare.display  / 100)) || 0,
      events:   (totalBudget * (chShareEvents    / 100)) || 0,
    } as Record<ChannelKey, number>;
    return totals;
  }, [totalBudget, chShare, chShareEvents]);

  // Derived sector weights (monthly allocation %)
  const sectorWeights = useMemo(() => ({
    legal: (secShare.legal/100) || 0,
    finance: (secShare.finance/100) || 0,
    payments: (secSharePayments/100) || 0,
  }), [secShare, secSharePayments]);

  // Helper setters that clamp to keep sums <= 100
  const updateChannelShare = (key: keyof typeof chShare, valPct: number) => {
    const safe = Math.max(0, Math.min(100, Math.round(valPct)));
    const otherSum = (key === 'linkedin' ? chShare.search + chShare.display : key === 'search' ? chShare.linkedin + chShare.display : chShare.linkedin + chShare.search);
    const maxAllowed = 100 - otherSum;
    setChShare(prev => ({ ...prev, [key]: Math.min(safe, maxAllowed) }));
  };

  const updateSectorShare = (key: keyof typeof secShare, valPct: number) => {
    const safe = Math.max(0, Math.min(100, Math.round(valPct)));
    const other = key === 'legal' ? secShare.finance : secShare.legal;
    const maxAllowed = 100 - other;
    setSecShare(prev => ({ ...prev, [key]: Math.min(safe, maxAllowed) }));
  };

  const updateACV = (key: SectorKey, val: number) => {
    setSectors(prev => prev.map(s => s.key === key ? { ...s, acv: val } : s));
  };

  const updateCPL = (skey: SectorKey, ch: ChannelKey, val: number) => {
    setCpl(prev => ({ ...prev, [skey]: { ...prev[skey], [ch]: Math.max(1, val) } }));
  };

  // Core calc
  const calc = useMemo(() => {
    type Row = {
      key: SectorKey; name: string; acv: number;
      spend: Record<ChannelKey, number>;
      leads: Record<ChannelKey, number>;
      sqls: Record<ChannelKey, number>;
      opps: Record<ChannelKey, number>;
      wins: Record<ChannelKey, number>;
      pipeline: Record<ChannelKey, number>;
      weighted: Record<ChannelKey, number>; // weighted pipeline (opps * ACV * win%)
      revenue: Record<ChannelKey, number>;
      totals: { spend:number; leads:number; sql:number; opp:number; wins:number; pipeline:number; weighted:number; revenue:number; costPerSQL:number; costPerOpp:number; costPerWin:number; roas:number };
    };

    const rows: Row[] = sectors.map(s => {
      const w = sectorWeights[s.key];
      // Allocate channel spends to this sector
      const spend: Record<ChannelKey, number> = {
        linkedin: chTotals.linkedin * w,
        search:   chTotals.search   * w,
        display:  chTotals.display  * w,
        events:   chTotals.events   * w,
      };

      const leads = {
        linkedin: spend.linkedin / (cpl[s.key].linkedin || 1),
        search:   spend.search   / (cpl[s.key].search   || 1),
        display:  spend.display  / (cpl[s.key].display  || 1),
        events:   spend.events   / (cpl[s.key].events   || 1),
      } as Record<ChannelKey, number>;

      const sqls = {
        linkedin: leads.linkedin * mqlToSql.linkedin,
        search:   leads.search   * mqlToSql.search,
        display:  leads.display  * mqlToSql.display,
        events:   leads.events   * mqlToSql.events,
      } as Record<ChannelKey, number>;

      const opps = {
        linkedin: sqls.linkedin * sqlToOpp,
        search:   sqls.search   * sqlToOpp,
        display:  sqls.display  * sqlToOpp,
        events:   sqls.events   * sqlToOpp,
      } as Record<ChannelKey, number>;

      const wins = {
        linkedin: opps.linkedin * oppToWin,
        search:   opps.search   * oppToWin,
        display:  opps.display  * oppToWin,
        events:   opps.events   * oppToWin,
      } as Record<ChannelKey, number>;

      const pipeline = {
        linkedin: opps.linkedin * s.acv,
        search:   opps.search   * s.acv,
        display:  opps.display  * s.acv,
        events:   opps.events   * s.acv,
      } as Record<ChannelKey, number>;

      const weighted = {
        linkedin: pipeline.linkedin * oppToWin,
        search:   pipeline.search   * oppToWin,
        display:  pipeline.display  * oppToWin,
        events:   pipeline.events   * oppToWin,
      } as Record<ChannelKey, number>;

      const revenue = {
        linkedin: wins.linkedin * s.acv,
        search:   wins.search   * s.acv,
        display:  wins.display  * s.acv,
        events:   wins.events   * s.acv,
      } as Record<ChannelKey, number>;

      const spendAll = spend.linkedin + spend.search + spend.display + spend.events;
      const leadsAll = leads.linkedin + leads.search + leads.display + leads.events;
      const sqlAll   = sqls.linkedin   + sqls.search   + sqls.display   + sqls.events;
      const oppAll   = opps.linkedin   + opps.search   + opps.display   + opps.events;
      const winsAll  = wins.linkedin   + wins.search   + wins.display   + wins.events;
      const pipeAll  = pipeline.linkedin + pipeline.search + pipeline.display + pipeline.events;
      const weightedAll = weighted.linkedin + weighted.search + weighted.display + weighted.events;
      const revAll   = revenue.linkedin + revenue.search + revenue.display + revenue.events;

      const costPerSQL = sqlAll > 0 ? spendAll / sqlAll : 0;
      const costPerOpp = oppAll > 0 ? spendAll / oppAll : 0;
      const costPerWin = winsAll > 0 ? spendAll / winsAll : 0;
      const roas = spendAll > 0 ? revAll / spendAll : 0;

      return { key: s.key, name: s.name, acv: s.acv, spend, leads, sqls, opps, wins, pipeline, weighted, revenue,
        totals: { spend: spendAll, leads: leadsAll, sql: sqlAll, opp: oppAll, wins: winsAll, pipeline: pipeAll, weighted: weightedAll, revenue: revAll, costPerSQL, costPerOpp, costPerWin, roas } };
    });

    const overall = rows.reduce((acc, r) => {
      acc.spend    += r.totals.spend;
      acc.leads    += r.totals.leads;
      acc.sql      += r.totals.sql;
      acc.opp      += r.totals.opp;
      acc.wins     += r.totals.wins;
      acc.pipeline += r.totals.pipeline;
      acc.weighted += r.totals.weighted;
      acc.revenue  += r.totals.revenue;
      return acc;
    }, { spend:0, leads:0, sql:0, opp:0, wins:0, pipeline:0, weighted:0, revenue:0 });

    const rate = {
      costPerSQL: overall.sql > 0 ? overall.spend / overall.sql : 0,
      costPerOpp: overall.opp > 0 ? overall.spend / overall.opp : 0,
      costPerWin: overall.wins> 0 ? overall.spend / overall.wins: 0,
      roas: overall.spend > 0 ? overall.revenue / overall.spend : 0,
    };

    return { rows, overall, rate };
  }, [sectors, sectorWeights, chTotals, cpl, mqlToSql, sqlToOpp, oppToWin]);

  // Reset to safe defaults
  const resetDefaults = () => {
    setTotalBudget(DEFAULT_TOTAL_BUDGET);
    setChShare(DEFAULT_CHANNEL_SPLIT);
    setSecShare(DEFAULT_SECTOR_SPLIT);
    setSectors(DEFAULT_SECTORS);
    setCpl(DEFAULT_CPL);
    setMqlToSql({ linkedin: 0.20, search: 0.15, display: 0.15, events: 0.30 });
    setSqlToOpp(0.40);
    setOppToWin(0.20);
    setPeriod("monthly");
  };

  // === Presets ===
  // Preset key type defined above
  const applyPreset = (p: PresetKey) => {
    if (p === 'conservative') {
      // Target (conservative) — use today's careful baseline
      resetDefaults();
      return;
    }
    if (p === 'target') {
      // Reach (moderate)
      setMqlToSql({ linkedin: 0.22, search: 0.18, display: 0.16, events: 0.30 });
      setSqlToOpp(0.42);
      setOppToWin(0.22);
      setCpl(prev => ({
        legal:   { ...prev.legal,   linkedin: Math.min(prev.legal.linkedin, 280) },
        finance: { ...prev.finance, linkedin: Math.min(prev.finance.linkedin, 280) },
        payments:{ ...prev.payments,linkedin: Math.min(prev.payments.linkedin, 280) },
      }));
      return;
    }
    if (p === 'stretch') {
      // Stretch (optimistic but proportionate)
      setMqlToSql({ linkedin: 0.25, search: 0.20, display: 0.18, events: 0.32 });
      setSqlToOpp(0.45);
      setOppToWin(0.25);
      setCpl(prev => ({
        legal:   { ...prev.legal,   linkedin: 260 },
        finance: { ...prev.finance, linkedin: 260 },
        payments:{ ...prev.payments,linkedin: 260 },
      }));
      return;
    }
  };
  const presetLabel = useMemo(() => (preset === "target" ? "Reach" : preset === "conservative" ? "Target" : "Stretch"), [preset]);

  return (
    <div className="mx-auto max-w-7xl p-6 space-y-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h1 className="text-2xl font-semibold">Cybertify Growth Budget Grid</h1>
          {/* View & Presets */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-gray-600">View:</span>
              <div className="inline-flex rounded-xl border overflow-hidden">
                <button className={period==='monthly'?"px-3 py-1 bg-gray-900 text-white":"px-3 py-1 bg-white text-gray-700"} onClick={()=>setPeriod('monthly')}>Monthly</button>
                <button className={period==='quarterly'?"px-3 py-1 bg-gray-900 text-white":"px-3 py-1 bg-white text-gray-700"} onClick={()=>setPeriod('quarterly')}>Quarterly</button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-600">Preset:</span>
              <select className="border rounded-lg px-2 py-1" onChange={(e)=>{ const val = e.target.value as PresetKey; setPreset(val); applyPreset(val); }} defaultValue="conservative">
                <option value="conservative">Target</option>
                <option value="target">Reach</option>
                <option value="stretch">Stretch</option>
              </select>
              <span className="rounded-full border px-2 py-0.5 text-xs bg-gray-50">{(preset === 'target' ? 'Reach' : preset === 'conservative' ? 'Target' : 'Stretch')} • CAC {calc.rate.costPerWin ? currency(calc.rate.costPerWin) : '–'} • ROAS {calc.rate.roas ? calc.rate.roas.toFixed(1) + 'x' : '–'}</span>
            </div>
          </div>
        </div>
        <p className="text-sm text-gray-600">
          Default all-in monthly spend = <strong>{currency(DEFAULT_TOTAL_BUDGET)}</strong>. Adjust the <strong>total</strong>, the <strong>channel split</strong> (LinkedIn/Search/Display/Events), and the <strong>sector allocation</strong> (Legal/AFSL/Payments). Outputs: Leads → SQLs → Opps → Pipeline → <strong>Weighted Pipeline</strong> → Revenue, with CAC/ROAS.
        </p>
      </header>

      {/* Preset overview */}
      <section className="rounded-2xl border p-4 shadow-sm">
        <h3 className="font-medium mb-3">Scenario presets (for framing expectations)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl border p-3">
            <div className="font-semibold mb-1">Target (conservative)</div>
            <div>LI CPL ≈ A$300</div>
            <div>MQL→SQL 20/15/15/30</div>
            <div>SQL→Opp 40% · Opp→Won 20%</div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="font-semibold mb-1">Reach (moderate)</div>
            <div>LI CPL ≈ A$280</div>
            <div>MQL→SQL 22/18/16/30</div>
            <div>SQL→Opp 42% · Opp→Won 22%</div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="font-semibold mb-1">Stretch (optimistic)</div>
            <div>LI CPL ≈ A$260</div>
            <div>MQL→SQL 25/20/18/32</div>
            <div>SQL→Opp 45% · Opp→Won 25%</div>
          </div>
        </div>
      </section>

      {/* All-in budget + channel split */}
      <section className="rounded-2xl border p-4 shadow-sm space-y-4">
        <h3 className="font-medium">All-in monthly budget & channel split</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <div className="text-sm text-gray-600 mb-1">All-in monthly spend</div>
            <input type="range" min={5000} max={100000} step={1000} value={totalBudget}
              onChange={e=>setTotalBudget(Number(e.target.value))} className="w-full"/>
            <div className="text-lg font-semibold">{currency(totalBudget)}</div>
            <div className="text-xs text-gray-500">Tip: start at $35k and tune with live CPLs.</div>
          </div>
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Channel sliders (events remainder) */}
            <div>
              <div className="flex justify-between text-sm"><span>LinkedIn</span><span>{chShare.linkedin}% · {currency(totalBudget * chShare.linkedin/100)}</span></div>
              <input type="range" min={0} max={100} step={1} value={chShare.linkedin}
                onChange={e=>updateChannelShare('linkedin', Number(e.target.value))} className="w-full"/>
            </div>
            <div>
              <div className="flex justify-between text-sm"><span>Search</span><span>{chShare.search}% · {currency(totalBudget * chShare.search/100)}</span></div>
              <input type="range" min={0} max={100} step={1} value={chShare.search}
                onChange={e=>updateChannelShare('search', Number(e.target.value))} className="w-full"/>
            </div>
            <div>
              <div className="flex justify-between text-sm"><span>Display</span><span>{chShare.display}% · {currency(totalBudget * chShare.display/100)}</span></div>
              <input type="range" min={0} max={100} step={1} value={chShare.display}
                onChange={e=>updateChannelShare('display', Number(e.target.value))} className="w-full"/>
            </div>
            <div>
              <div className="flex justify-between text-sm"><span>Events (remainder)</span><span>{chShareEvents}% · {currency(totalBudget * chShareEvents/100)}</span></div>
              <input type="range" min={0} max={0} step={1} value={chShareEvents} readOnly className="w-full opacity-50"/>
            </div>
          </div>
        </div>
      </section>

      {/* Sector allocation */}
      <section className="rounded-2xl border p-4 shadow-sm space-y-3">
        <h3 className="font-medium">Sector allocation (how channel budgets are split across industries)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex justify-between text-sm"><span>Legal (Law Firms)</span><span>{secShare.legal}%</span></div>
            <input type="range" min={0} max={100} step={1} value={secShare.legal} onChange={e=>updateSectorShare('legal', Number(e.target.value))} className="w-full"/>
          </div>
          <div>
            <div className="flex justify-between text-sm"><span>Financial Services (AFSL)</span><span>{secShare.finance}%</span></div>
            <input type="range" min={0} max={100} step={1} value={secShare.finance} onChange={e=>updateSectorShare('finance', Number(e.target.value))} className="w-full"/>
          </div>
          <div>
            <div className="flex justify-between text-sm"><span>Payments / Fintech (remainder)</span><span>{Math.round(secSharePayments)}%</span></div>
            <input type="range" min={0} max={0} step={1} value={secSharePayments} readOnly className="w-full opacity-50"/>
          </div>
        </div>
      </section>

      {/* Per-sector CPL + ACV inputs */}
      <section className="rounded-2xl border p-4 shadow-sm">
        <h3 className="font-medium mb-3">Inputs per sector (ACV & CPLs)</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600">
                <th className="p-2">Sector</th>
                <th className="p-2">ACV (Opp size)</th>
                <th className="p-2">CPL — LinkedIn</th>
                <th className="p-2">CPL — Search</th>
                <th className="p-2">CPL — Display</th>
                <th className="p-2">CPL — Events</th>
              </tr>
            </thead>
            <tbody>
              {sectors.map(s => (
                <tr key={s.key} className="border-t">
                  <td className="p-2 font-medium">{s.name}</td>
                  <td className="p-2"><input type="number" className="w-32 rounded border p-1" value={s.acv} onChange={e=>updateACV(s.key, Number(e.target.value))}/></td>
                  <td className="p-2"><input type="number" className="w-28 rounded border p-1" value={cpl[s.key].linkedin} onChange={e=>updateCPL(s.key, 'linkedin', Number(e.target.value))}/></td>
                  <td className="p-2"><input type="number" className="w-28 rounded border p-1" value={cpl[s.key].search} onChange={e=>updateCPL(s.key, 'search', Number(e.target.value))}/></td>
                  <td className="p-2"><input type="number" className="w-28 rounded border p-1" value={cpl[s.key].display} onChange={e=>updateCPL(s.key, 'display', Number(e.target.value))}/></td>
                  <td className="p-2"><input type="number" className="w-28 rounded border p-1" value={cpl[s.key].events} onChange={e=>updateCPL(s.key, 'events', Number(e.target.value))}/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* MQL->SQL by channel + Stage sliders */}
      <section className="rounded-2xl border p-4 shadow-sm">
        <h3 className="font-medium mb-3">Lifecycle Conversion Rates</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {/* MQL -> SQL by channel */}
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">MQL → SQL (LI)</div>
            <input type="range" min={0} max={1} step={0.01}
              value={mqlToSql.linkedin}
              onChange={(e)=>setMqlToSql(prev=>({...prev, linkedin: Number(e.target.value)}))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(mqlToSql.linkedin)}</div>
          </div>
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">MQL → SQL (Search)</div>
            <input type="range" min={0} max={1} step={0.01}
              value={mqlToSql.search}
              onChange={(e)=>setMqlToSql(prev=>({...prev, search: Number(e.target.value)}))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(mqlToSql.search)}</div>
          </div>
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">MQL → SQL (Display)</div>
            <input type="range" min={0} max={1} step={0.01}
              value={mqlToSql.display}
              onChange={(e)=>setMqlToSql(prev=>({...prev, display: Number(e.target.value)}))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(mqlToSql.display)}</div>
          </div>
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">MQL → SQL (Events)</div>
            <input type="range" min={0} max={1} step={0.01}
              value={mqlToSql.events}
              onChange={(e)=>setMqlToSql(prev=>({...prev, events: Number(e.target.value)}))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(mqlToSql.events)}</div>
          </div>

          {/* Stage rates */}
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">SQL → Opportunity</div>
            <input type="range" min={0} max={1} step={0.01}
              value={sqlToOpp}
              onChange={(e)=>setSqlToOpp(Number(e.target.value))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(sqlToOpp)}</div>
          </div>
          <div className="rounded-xl border p-3 shadow-sm">
            <div className="text-sm font-medium mb-2">Opportunity → Won</div>
            <input type="range" min={0} max={1} step={0.01}
              value={oppToWin}
              onChange={(e)=>setOppToWin(Number(e.target.value))}
              className="w-full"/>
            <div className="text-xs text-gray-600 mt-1">{percentStr(oppToWin)}</div>
          </div>
        </div>
      </section>

      {/* Derived budgets by sector & channel */}
      <section className="rounded-2xl border p-4 shadow-sm">
        <h3 className="font-medium mb-3">Derived budgets by sector & channel (from sliders)</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600">
                <th className="p-2">Sector</th>
                <th className="p-2">LinkedIn</th>
                <th className="p-2">Search</th>
                <th className="p-2">Display</th>
                <th className="p-2">Events</th>
                <th className="p-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {sectors.map(s=>{
                const w = sectorWeights[s.key];
                const li = chTotals.linkedin*w, se = chTotals.search*w, di = chTotals.display*w, ev = chTotals.events*w;
                return (
                  <tr key={s.key} className="border-t">
                    <td className="p-2 font-medium">{s.name}</td>
                    <td className="p-2">{currency(li)}</td>
                    <td className="p-2">{currency(se)}</td>
                    <td className="p-2">{currency(di)}</td>
                    <td className="p-2">{currency(ev)}</td>
                    <td className="p-2">{currency(li+se+di+ev)}</td>
                  </tr>
                );
              })}
              <tr className="border-t bg-gray-50 font-medium">
                <td className="p-2">TOTAL (monthly)</td>
                <td className="p-2">{currency(chTotals.linkedin)}</td>
                <td className="p-2">{currency(chTotals.search)}</td>
                <td className="p-2">{currency(chTotals.display)}</td>
                <td className="p-2">{currency(chTotals.events)}</td>
                <td className="p-2">{currency(totalBudget)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Results grid */}
      <section className="rounded-2xl border p-4 shadow-sm">
        <h3 className="font-medium mb-3">Outputs ({period})</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600">
                <th className="p-2">Sector</th>
                <th className="p-2">LI Spend</th>
                <th className="p-2">SE Spend</th>
                <th className="p-2">DI Spend</th>
                <th className="p-2">EV Spend</th>
                <th className="p-2">Total Spend</th>
                <th className="p-2">Leads</th>
                <th className="p-2">SQLs</th>
                <th className="p-2">Opps</th>
                <th className="p-2">Wins</th>
                <th className="p-2">Pipeline</th>
                <th className="p-2">Weighted Pipeline</th>
                <th className="p-2">Cost/SQL</th>
                <th className="p-2">Cost/Opp</th>
                <th className="p-2">Cost/Won</th>
                <th className="p-2">ROAS</th>
              </tr>
            </thead>
            <tbody>
              {calc.rows.map(r => (
                <tr key={r.key} className="border-t">
                  <td className="p-2 font-medium">{r.name}</td>
                  <td className="p-2">{currency(scale(r.spend.linkedin))}</td>
                  <td className="p-2">{currency(scale(r.spend.search))}</td>
                  <td className="p-2">{currency(scale(r.spend.display))}</td>
                  <td className="p-2">{currency(scale(r.spend.events))}</td>
                  <td className="p-2">{currency(scale(r.totals.spend))}</td>
                  <td className="p-2">{(scale(r.totals.leads)).toFixed(1)}</td>
                  <td className="p-2">{(scale(r.totals.sql)).toFixed(1)}</td>
                  <td className="p-2">{(scale(r.totals.opp)).toFixed(1)}</td>
                  <td className="p-2">{(scale(r.totals.wins)).toFixed(2)}</td>
                  <td className="p-2">{currency(scale(r.totals.pipeline))}</td>
                  <td className="p-2">{currency(scale(r.totals.weighted))}</td>
                  <td className="p-2">{r.totals.costPerSQL ? currency(r.totals.costPerSQL) : '–'}</td>
                  <td className="p-2">{r.totals.costPerOpp ? currency(r.totals.costPerOpp) : '–'}</td>
                  <td className="p-2">{r.totals.costPerWin ? currency(r.totals.costPerWin) : '–'}</td>
                  <td className="p-2">{r.totals.roas ? r.totals.roas.toFixed(2)+"x" : '–'}</td>
                </tr>
              ))}
              <tr className="border-t bg-gray-50 font-medium">
                <td className="p-2">TOTAL</td>
                <td className="p-2">{currency(scale(chTotals.linkedin))}</td>
                <td className="p-2">{currency(scale(chTotals.search))}</td>
                <td className="p-2">{currency(scale(chTotals.display))}</td>
                <td className="p-2">{currency(scale(chTotals.events))}</td>
                <td className="p-2">{currency(scale(calc.overall.spend))}</td>
                <td className="p-2">{(scale(calc.overall.leads)).toFixed(1)}</td>
                <td className="p-2">{(scale(calc.overall.sql)).toFixed(1)}</td>
                <td className="p-2">{(scale(calc.overall.opp)).toFixed(1)}</td>
                <td className="p-2">{(scale(calc.overall.wins)).toFixed(2)}</td>
                <td className="p-2">{currency(scale(calc.overall.pipeline))}</td>
                <td className="p-2">{currency(scale(calc.overall.weighted))}</td>
                <td className="p-2">{calc.rate.costPerSQL ? currency(calc.rate.costPerSQL) : '–'}</td>
                <td className="p-2">{calc.rate.costPerOpp ? currency(calc.rate.costPerOpp) : '–'}</td>
                <td className="p-2">{calc.rate.costPerWin ? currency(calc.rate.costPerWin) : '–'}</td>
                <td className="p-2">{calc.rate.roas ? calc.rate.roas.toFixed(2)+"x" : '–'}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500 mt-2"><strong>Weighted Pipeline</strong> = Opportunities × ACV × Win%. It is mathematically equal to expected revenue given current stage probabilities.</p>
      </section>

      {/* Helper tips + actions */}
      <section className="flex flex-col md:flex-row items-start gap-4">
        <div className="rounded-2xl border p-4 shadow-sm flex-1">
          <h3 className="font-medium mb-2">Assumptions & tips</h3>
          <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
            <li><strong>Default split:</strong> LinkedIn 40%, Search 35%, Display 15%, Events 10% (remainder).</li>
            <li><strong>Sector split:</strong> Finance 40%, Legal 35%, Payments 25% (remainder).</li>
            <li><strong>CPLs:</strong> Display is retarget/prospecting; Events reflects cost per registrant/lead. Adjust per campaign.</li>
            <li><strong>Pipeline:</strong> calculated at Opportunity stage = Opp count × ACV. <strong>Weighted Pipeline</strong> = Pipeline × Win%.</li>
            <li><strong>Target (conservative):</strong> LI CPL ≈ A$300; MQL→SQL 20/15/15/30; SQL→Opp 40%; Opp→Won 20%; typical media CAC ≈ A$20–25k; media ROAS ≈ 6–9×.</li>
            <li><strong>Reach (moderate):</strong> LI CPL ≈ A$280; MQL→SQL 22/18/16/30; SQL→Opp 42%; Opp→Won 22%; media CAC ≈ A$18–22k; ROAS ≈ 8–12×.</li>
            <li><strong>Stretch (optimistic):</strong> LI CPL ≈ A$260; MQL→SQL 25/20/18/32; SQL→Opp 45%; Opp→Won 25%; media CAC ≈ A$15–20k; ROAS ≈ 10–15×.</li>
          </ul>
        </div>
        <div className="rounded-2xl border p-4 shadow-sm w-full md:w-64">
          <h3 className="font-medium mb-2">Quick actions</h3>
          <button onClick={resetDefaults} className="w-full rounded-xl border px-3 py-2 hover:bg-gray-50">Reset to defaults</button>
          <p className="text-xs text-gray-500 mt-2">Inputs are monthly; the view toggle shows quarterly totals instantly.</p>
        </div>
      </section>

      <footer className="text-xs text-gray-500 space-y-1">
        <div><strong>Disclaimer:</strong> CAC and ROAS shown here are <em>media-only</em> (paid media spend only). They exclude labour, contractor fees, Martech/SaaS costs and overheads. A fully‑loaded CAC typically runs <strong>~1.6–2.2×</strong> media CAC depending on team mix and tooling.</div>
        <div><strong>Notes:</strong> Weighted Pipeline = Opportunities × ACV × Win% (i.e., expected revenue under current probabilities). This tool is directional for planning, not a financial forecast.</div>
        <div>Made for Cybertify (AU). Tune with live CPLs & stage rates in HubSpot; optimise delivery in LinkedIn/Search/Display.</div>
      </footer>
    </div>
  );
}

