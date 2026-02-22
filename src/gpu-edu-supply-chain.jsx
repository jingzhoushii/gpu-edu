import { useState, useEffect, useCallback } from "react";

const G = {
  CoWoS: { en: "Chip on Wafer on Substrate", desc: "台积电2.5D先进封装技术，将GPU Die和HBM通过硅中介层(Interposer)集成。CoWoS-S用硅中介层，CoWoS-L用有机RDL+局部硅桥，是H100/B200等AI芯片的关键产能瓶颈。" },
  HBM: { en: "High Bandwidth Memory", desc: "高带宽内存：通过TSV硅通孔将多层DRAM垂直堆叠，单颗带宽可达1.2TB/s(HBM3E)。每颗B200需要8颗HBM3E，SK hynix占50%+市场份额。" },
  TSV: { en: "Through-Silicon Via", desc: "硅通孔技术：在硅片上打垂直通道连接多层芯片。是HBM堆叠的核心工艺，HBM3E每颗约10万个TSV。" },
  EUV: { en: "Extreme Ultraviolet Lithography", desc: "极紫外光刻：波长13.5nm，5nm及以下制程的必需技术。全球唯一供应商ASML，一台1.5-2亿美元，High-NA版3.5亿美元。" },
  Interposer: { en: "Silicon Interposer", desc: "硅中介层：一块大面积硅片，布满微细线路，连接GPU Die和HBM Die。CoWoS-S的中介层面积约2500mm²，是封装成本和产能的关键。" },
  Die: { en: "Bare Die", desc: "裸芯片：从晶圆上切割下来的单个芯片。H100的Die面积814mm²，面积越大每片晶圆产出越少。" },
  Wafer: { en: "Silicon Wafer", desc: "晶圆：300mm(12英寸)直径的圆形硅片基板。先进制程(N3E)每片晶圆成本约$16,000-20,000。" },
  Fab: { en: "Fabrication Plant", desc: "晶圆制造工厂。台积电Fab 18(竹科)是全球最大的先进制程工厂。一座先进Fab建设成本超$200亿。" },
  OSAT: { en: "Outsourced Assembly & Test", desc: "封装测试外包厂商：ASE日月光(全球最大)、Amkor等。负责封装测试，但最先进的CoWoS由台积电自己做。" },
  "良率": { en: "Yield Rate", desc: "晶圆上可用芯片占总数的比例。先进制程初期仅40-60%，成熟后80%+。良率每提升1%意味着数千万美元的成本差异。" },
  SoIC: { en: "System on Integrated Chips", desc: "台积电3D封装技术：通过混合键合(Hybrid Bonding)将Die面对面堆叠，互联密度10倍于CoWoS。下一代AI芯片方向。" },
  InFO: { en: "Integrated Fan-Out", desc: "台积电扇出型封装：不需要中介层，成本最低的先进封装。主要用于Apple A/M系列芯片。" },
  "ABF基板": { en: "ABF Substrate", desc: "AI芯片封装的关键材料，需更多层数和更大面积。主要由日本Ibiden、新光电气供应，是潜在瓶颈。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(245,158,11,0.5)", color: "#fcd34d", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(245,158,11,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#f59e0b", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. MANUFACTURING PROCESS
// ============================================================================
function MfgProcess() {
  const [act, setAct] = useState(0);
  const steps = [
    { ph: "01", t: "芯片设计", i: "✏️", dur: "12-24个月", who: "NVIDIA, AMD, Google, Apple", d: "使用EDA工具(Synopsys/Cadence)完成RTL设计、验证、物理设计，输出GDSII交付代工厂。设计团队数百至数千人。", flow: "架构定义 → RTL → 验证 → 综合 → 布局布线 → Tape-out", cost: "$3-5亿(3nm级)" },
    { ph: "02", t: "晶圆制造", i: "🏭", dur: "3-4个月", who: "TSMC, Samsung, Intel", d: "在300mm硅晶圆上通过光刻、蚀刻、沉积等数百道工序制造芯片。台积电占先进制程90%+产能。", flow: "氧化 → 光刻(EUV) → 蚀刻 → 离子注入 → 金属沉积 → 重复50-80层", cost: "$16K-20K/片(N3E)" },
    { ph: "03", t: "HBM制造", i: "🧱", dur: "2-3个月", who: "SK hynix, Samsung, Micron", d: "将8-12层DRAM Die通过TSV硅通孔垂直堆叠，再与逻辑基础Die键合。HBM3E单颗带宽达1.2TB/s。", flow: "DRAM制造 → 减薄 → TSV钻孔 → Die堆叠键合 → 测试", cost: "HBM3E: $100-150/颗" },
    { ph: "04", t: "先进封装", i: "📦", dur: "1-2个月", who: "TSMC(CoWoS), ASE, Amkor", d: "将GPU Die和HBM Die通过硅中介层集成。CoWoS是当前AI芯片最大产能瓶颈，台积电正急剧扩产。", flow: "Interposer制造 → Die贴装 → 回流焊 → 基板封装 → 测试", cost: "CoWoS: $1K-3K/颗" },
    { ph: "05", t: "测试分级", i: "🔬", dur: "2-4周", who: "TSMC, OSAT厂商", d: "对芯片进行功能测试、性能分级(Binning)、老化筛选。通过的芯片才能出货给系统厂商。", flow: "晶圆级测试(CP) → 封装后测试(FT) → Binning → 出货", cost: "占总成本5-10%" },
    { ph: "06", t: "系统集成", i: "🖥️", dur: "1-2个月", who: "NVIDIA(DGX), 超微, 鸿海, 广达", d: "芯片焊接到PCB，组装成GPU加速卡或AI服务器(DGX B200、HGX)，集成散热/供电/网络。", flow: "SMT贴装 → PCB组装 → 散热 → 系统集成 → 整机测试", cost: "DGX B200: ~$300K+" },
  ];
  const s = steps[act];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 4 }}>
        {steps.map((_, i) => <button key={i} onClick={() => setAct(i)} style={{ flex: 1, height: 5, borderRadius: 3, border: "none", cursor: "pointer", background: i <= act ? "#f59e0b" : "rgba(245,158,11,0.15)", transition: "all 0.3s" }} />)}
      </div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
        {steps.map((st, i) => (
          <button key={i} onClick={() => setAct(i)} style={{ flex: "0 0 auto", minWidth: 105, padding: "8px 12px", borderRadius: 8, border: i === act ? "1.5px solid #f59e0b" : "1px solid rgba(51,65,85,0.4)", background: i === act ? "rgba(245,158,11,0.08)" : "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "left" }}>
            <div style={{ fontSize: 16, marginBottom: 2 }}>{st.i}</div>
            <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 700 }}>{st.ph}</div>
            <div style={{ fontSize: 12, color: i === act ? "#e2e8f0" : "#94a3b8", fontWeight: 600 }}>{st.t}</div>
            <div style={{ fontSize: 10, color: "#64748b" }}>{st.dur}</div>
          </button>
        ))}
      </div>
      <div style={{ ...card, border: "1px solid rgba(245,158,11,0.3)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ fontSize: 28 }}>{s.i}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, letterSpacing: 1 }}>PHASE {s.ph}</div>
            <div style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 700 }}>{s.t}</div>
          </div>
          <span style={{ fontSize: 12, color: "#fcd34d", background: "rgba(245,158,11,0.1)", padding: "4px 10px", borderRadius: 6, fontWeight: 600 }}>⏱ {s.dur}</span>
        </div>
        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: "0 0 12px" }}>{s.d}</p>
        <div style={{ background: "rgba(245,158,11,0.05)", borderLeft: "3px solid #f59e0b", borderRadius: "0 8px 8px 0", padding: "10px 14px", marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 700, marginBottom: 4 }}>关键环节</div>
          <div style={{ fontSize: 12, color: "#94a3b8" }}>{s.flow}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <span style={{ fontSize: 12, color: "#64748b" }}><span style={{ color: "#f59e0b" }}>主要玩家：</span>{s.who}</span>
          <span style={{ fontSize: 12, color: "#fcd34d", fontWeight: 700, background: "rgba(245,158,11,0.08)", padding: "3px 8px", borderRadius: 4 }}>💰 {s.cost}</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. BOTTLENECK ANALYSIS
// ============================================================================
function Bottlenecks() {
  const [sel, setSel] = useState(0);
  const bns = [
    { t: "CoWoS封装产能", sev: 95, c: "#ef4444", i: "🔥", demand: "~40万片/月(2025)", supply: "~20-25万片/月(Q1)", gap: "缺口15-20万片/月", d: "CoWoS是当前AI芯片最核心瓶颈。每颗H100/B200都需要CoWoS封装，扩产周期12-18个月。台积电正大规模扩建CoWoS产线。", out: "台积电计划2025年底月产能提升至30-35万片，2026年继续翻倍。NVIDIA推动CoWoS-L降低对硅中介层的依赖。", imp: "直接决定NVIDIA/AMD等AI芯片的出货量上限" },
    { t: "HBM产能与分配", sev: 85, c: "#f59e0b", i: "⚡", demand: "~180亿GB(全球)", supply: "~120-140亿GB", gap: "供需缺口约30%", d: "SK hynix占HBM市场50%+。HBM3E良率仍是挑战，12层堆叠成品率影响巨大。每颗B200需要8颗HBM3E。", out: "SK hynix清州M15X新厂2025H2量产；HBM4(2026年)将引入混合键合工艺。", imp: "制约AI芯片总产量和内存容量规格" },
    { t: "EUV光刻机供应", sev: 75, c: "#8b5cf6", i: "🔮", demand: "年需~100台+(含High-NA)", supply: "ASML年产约50-60台", gap: "交付周期12-18个月", d: "ASML是全球唯一的EUV光刻机供应商，一台1.5-2亿美元，超10万零部件，供应链遍布全球。", out: "High-NA EUV(0.55NA)已交付Intel首台，预计2026年规模量产。", imp: "限制全球先进制程晶圆产能的扩张速度" },
    { t: "先进制程晶圆产能", sev: 70, c: "#06b6d4", i: "💿", demand: "AI占N3/N4约15-20%", supply: "N3月产~10万片", gap: "AI与手机/PC争产能", d: "3nm/4nm产能被Apple、Qualcomm等争抢。AI芯片Die面积大(H100 814mm²)，每片晶圆产出少。", out: "Fab 18 P7-P8(N3)和亚利桑那Fab 21(N4)2025-2026逐步释放。", imp: "AI芯片需与消费电子争夺有限的先进制程产能" },
    { t: "先进封装基板", sev: 60, c: "#22c55e", i: "🧩", demand: "随CoWoS/Chiplet急增", supply: "Ibiden/新光电气有限", gap: "高层ABF基板紧张", d: "AI芯片的ABF基板需更多层数和更大面积。主要由日本Ibiden和新光电气供应。热膨胀匹配是技术难点。", out: "各大基板厂均在扩产，但建厂到量产需18-24个月。", imp: "可能成为下一个隐性瓶颈" },
  ];
  const b = bns[sel];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "250px 1fr", gap: 16 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {bns.map((bn, i) => (
          <button key={i} onClick={() => setSel(i)} style={{ padding: "12px 14px", borderRadius: 8, border: i === sel ? `1.5px solid ${bn.c}` : "1px solid rgba(51,65,85,0.4)", background: i === sel ? `${bn.c}0D` : "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: i === sel ? "#e2e8f0" : "#94a3b8", fontWeight: 600 }}>{bn.i} {bn.t}</span>
              <span style={{ fontSize: 11, color: bn.c, fontWeight: 800 }}>{bn.sev}%</span>
            </div>
            <div style={{ marginTop: 6, height: 4, background: "#1e293b", borderRadius: 2, overflow: "hidden" }}>
              <div style={{ width: `${bn.sev}%`, height: "100%", borderRadius: 2, background: bn.c, transition: "width 0.5s" }} />
            </div>
          </button>
        ))}
      </div>
      <div style={{ ...card, border: `1px solid ${b.c}33` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <span style={{ fontSize: 28 }}>{b.i}</span>
          <div>
            <div style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 700 }}>{b.t}</div>
            <span style={{ fontSize: 11, color: b.c, fontWeight: 700, background: `${b.c}18`, padding: "2px 8px", borderRadius: 10 }}>紧张程度 {b.sev}%</span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
          {[{ l: "需求侧", v: b.demand, e: "📈" }, { l: "供给侧", v: b.supply, e: "🏭" }, { l: "供需缺口", v: b.gap, e: "⚠️" }].map(x => (
            <div key={x.l} style={{ background: "rgba(245,158,11,0.04)", borderRadius: 8, padding: 10, textAlign: "center" }}>
              <div style={{ fontSize: 16 }}>{x.e}</div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{x.l}</div>
              <div style={{ fontSize: 12, color: "#e2e8f0", fontWeight: 600, marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: "0 0 12px" }}>{b.d}</p>
        <div style={{ background: `${b.c}08`, borderLeft: `3px solid ${b.c}`, borderRadius: "0 8px 8px 0", padding: "10px 14px", marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: b.c, fontWeight: 700, marginBottom: 4 }}>🔭 展望</div>
          <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>{b.out}</div>
        </div>
        <div style={{ fontSize: 12, color: "#fcd34d", fontWeight: 600, background: "rgba(245,158,11,0.06)", padding: "8px 12px", borderRadius: 6 }}>💡 核心影响：{b.imp}</div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. HBM DEEP DIVE
// ============================================================================
function HBMDive() {
  const [sel, setSel] = useState(3);
  const gens = [
    { n: "HBM", y: "2013", l: 4, bw: "128 GB/s", cap: "1 GB", pr: "20nm", tsv: "~5K/die", u: "AMD Fury X" },
    { n: "HBM2", y: "2016", l: 8, bw: "256 GB/s", cap: "8 GB", pr: "14nm", tsv: "~36K/die", u: "V100, A100" },
    { n: "HBM2E", y: "2020", l: 8, bw: "460 GB/s", cap: "16 GB", pr: "10nm+", tsv: "~36K/die", u: "A100 80GB" },
    { n: "HBM3", y: "2022", l: 8, bw: "819 GB/s", cap: "24 GB", pr: "1\u03b1", tsv: "~70K/die", u: "H100" },
    { n: "HBM3E", y: "2024", l: 12, bw: "1.18 TB/s", cap: "36 GB", pr: "1\u03b2", tsv: "~100K/die", u: "H200, B200" },
    { n: "HBM4", y: "2026E", l: 16, bw: "1.5+ TB/s", cap: "48 GB", pr: "1\u03b3", tsv: "Hybrid Bond", u: "R\u7cfb\u5217(\u9884\u671f)" },
  ];
  const g = gens[sel];
  const mkt = [
    { name: "SK hynix", share: 53, color: "#ef4444", note: "HBM市场领导者, NVIDIA主要供应商" },
    { name: "Samsung", share: 38, color: "#3b82f6", note: "积极追赶, 良率快速提升" },
    { name: "Micron", share: 9, color: "#22c55e", note: "HBM3E验证通过, 份额将增长" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={card}>
        <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
          {gens.map((gen, i) => (
            <button key={i} onClick={() => setSel(i)} style={{ flex: 1, padding: "8px 4px", borderRadius: 6, border: i === sel ? "1.5px solid #f59e0b" : "1px solid rgba(51,65,85,0.4)", background: i === sel ? "rgba(245,158,11,0.08)" : "transparent", cursor: "pointer", textAlign: "center" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: i === sel ? "#f59e0b" : "#64748b" }}>{gen.n}</div>
              <div style={{ fontSize: 10, color: "#475569" }}>{gen.y}</div>
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 12 }}>
          {[{ l: "堆叠层数", v: g.l + "层", e: "📚" }, { l: "单颗带宽", v: g.bw, e: "⚡" }, { l: "单颗容量", v: g.cap, e: "💾" }, { l: "DRAM制程", v: g.pr, e: "🔬" }].map(x => (
            <div key={x.l} style={{ background: "rgba(245,158,11,0.04)", borderRadius: 8, padding: 10, textAlign: "center" }}>
              <div style={{ fontSize: 18 }}>{x.e}</div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>{x.l}</div>
              <div style={{ fontSize: 14, color: "#fcd34d", fontWeight: 800, marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={{ background: "rgba(245,158,11,0.03)", borderRadius: 6, padding: "8px 12px" }}>
            <span style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}><Tip t="TSV">TSV</Tip>密度</span>
            <div style={{ fontSize: 13, color: "#e2e8f0", marginTop: 2 }}>{g.tsv}</div>
          </div>
          <div style={{ background: "rgba(245,158,11,0.03)", borderRadius: 6, padding: "8px 12px" }}>
            <span style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}>代表产品</span>
            <div style={{ fontSize: 13, color: "#e2e8f0", marginTop: 2 }}>{g.u}</div>
          </div>
        </div>
      </div>
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>🏗️ <Tip t="HBM">HBM</Tip>堆叠结构示意</h3>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, padding: "16px 0" }}>
          <div style={{ width: 200, height: 14, background: "linear-gradient(90deg, #6b7280, #9ca3af, #6b7280)", borderRadius: "4px 4px 0 0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#1f2937", fontWeight: 700 }}>Heat Spreader</div>
          {Array.from({ length: Math.min(g.l, 12) }).map((_, i) => (
            <div key={i} style={{ width: 180, height: 11, background: `rgba(245,158,11,${0.3 + i * 0.04})`, borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, color: "#020617", fontWeight: 700 }}>DRAM #{i + 1}</div>
          ))}
          <div style={{ width: 190, height: 16, background: "linear-gradient(90deg, #8b5cf6, #a78bfa)", borderRadius: 2, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "white", fontWeight: 700, marginTop: 2 }}>Logic Base Die (PHY + ECC)</div>
          <div style={{ width: 160, height: 6, background: "repeating-linear-gradient(90deg, #d97706 0px, #d97706 4px, transparent 4px, transparent 8px)", borderRadius: 2, marginTop: 2 }} />
          <span style={{ fontSize: 9, color: "#64748b" }}>μ-Bumps</span>
        </div>
      </div>
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 14px" }}>📊 HBM市场份额 (2024-2025)</h3>
        {mkt.map(m => (
          <div key={m.name} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 600 }}>{m.name}</span>
              <span style={{ fontSize: 13, color: m.color, fontWeight: 800 }}>{m.share}%</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: "#1e293b", overflow: "hidden", marginBottom: 3 }}>
              <div style={{ width: `${m.share}%`, height: "100%", borderRadius: 3, background: m.color, transition: "width 0.8s" }} />
            </div>
            <div style={{ fontSize: 11, color: "#64748b" }}>{m.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 4. PACKAGING TECH
// ============================================================================
function PkgTech() {
  const [sel, setSel] = useState(0);
  const pkgs = [
    { n: "CoWoS-S", full: "Silicon Interposer", gen: "2012", ic: "🟡", c: "#f59e0b",
      analogy: "想象一张大桌子(硅中介层)，GPU和HBM像积木一样并排放在桌上，桌子底下密密麻麻的电线把它们连在一起。桌子本身也是硅做的，所以信号传得又快又稳。",
      d: "最经典的AI芯片封装方案。在一块大面积硅片(Interposer)上刻出超细线路，然后把GPU Die和多颗HBM Die像拼图一样放上去，通过硅片里的金属线互联。硅的物理特性让信号传输非常可靠，但硅中介层面积受光罩限制(约2500mm²)，而且制造成本高、产能紧张。",
      pros: ["信号完整性最佳——硅材料电气特性优秀", "TSV密度极高——互联带宽大", "10年+量产经验——工艺最成熟"], cons: ["硅中介层面积受限(~2500mm²)——限制芯片数量", "成本最高——硅中介层本身就是一块大芯片", "产能是当前最大瓶颈——制造工序复杂"], prod: "H100, A100 | MI300X | TPU v5", sz: "~2500 mm²" },
    { n: "CoWoS-L", full: "Local Si + RDL", gen: "2024", ic: "🟢", c: "#22c55e",
      analogy: "把大桌子换成一张更大的塑料桌(有机RDL层)，只在GPU和HBM直接连接的地方垫几块小硅片(硅桥)。桌子可以做得更大、更便宜，但小硅片处的连接质量最好。",
      d: "CoWoS-S的升级版。核心创新是用便宜的有机材料(RDL)替代大面积硅中介层，仅在芯片之间需要高密度互联的关键位置放置小块硅桥(Local Silicon Interconnect, LSI)。这样封装面积可以突破5000mm²，成本降低30-40%，同时保持关键连接的高质量。NVIDIA B200/GB200首次大规模采用。",
      pros: ["封装面积突破5000mm²——容纳更多芯片", "成本降低30-40%——有机材料远比硅便宜", "缓解CoWoS-S产能——扩产更容易"], cons: ["非硅桥区域信号质量略低", "工艺刚量产——仍在优化中", "硅桥设计增加了布局复杂度"], prod: "B200, GB200 | MI350(预期)", sz: "~5000+ mm²" },
    { n: "SoIC", full: "3D Stacking", gen: "2025+", ic: "🟣", c: "#8b5cf6",
      analogy: "不再是积木并排放桌上，而是把积木面对面叠起来粘在一起。就像盖楼房——往上叠比往旁边摊要省地方得多，但楼层之间的散热是个大问题。",
      d: "台积电的下一代3D封装技术。通过混合键合(Hybrid Bonding)将两个Die面对面直接堆叠，不需要传统的锡球焊接，互联间距可小到1μm(CoWoS约10μm)，密度提升10倍以上。芯片之间的距离从数十微米缩短到几微米，信号传输更快、功耗更低。挑战在于散热——上层芯片产生的热量被下层挡住，很难散出去。",
      pros: ["互联密度10倍于CoWoS——性能天花板大幅提升", "功耗更低——极短的信号传输距离", "支持异构集成——不同工艺的Die叠在一起"], cons: ["热管理是最大挑战——散热路径被阻断", "良率仍需提升——两个Die都必须完好", "设计复杂度高——3D热/电/结构协同设计"], prod: "MI400(预期) | 下一代AI芯片", sz: "N/A(直接堆叠)" },
    { n: "InFO", full: "Integrated Fan-Out", gen: "2016", ic: "⚪", c: "#94a3b8",
      analogy: "连桌子都不要了——直接把芯片放在一层薄薄的塑料膜上，用膜里的铜线往外扇形展开连接。像章鱼的触手从中心向外延伸。简单、便宜，但承载不了太多芯片。",
      d: "最简单的先进封装方案。将芯片嵌入环氧树脂模塑料中，用重新布线层(RDL)将芯片引脚从芯片边缘向外扩展(Fan-Out)，直接连接到PCB。不需要硅中介层或基板，成本最低、封装最薄。但由于有机材料的线路密度远低于硅，带宽和互联密度有限，无法集成HBM，主要用于手机SoC。",
      pros: ["成本最低——不需要昂贵的硅中介层", "封装尺寸最薄——适合移动设备", "大规模成熟量产——Apple全系列采用"], cons: ["带宽远低于CoWoS——不适合AI训练芯片", "不支持HBM集成——无法满足AI显存需求", "互联层数有限——扩展性差"], prod: "Apple A/M系列 | 部分推理芯片", sz: "无中介层" },
  ];
  const p = pkgs[sel];

  // SVG cross-section diagram for each packaging type
  const PkgDiagram = ({ type }) => {
    const w = 520, h = 200;
    if (type === "CoWoS-S") return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%" }}>
        <rect width={w} height={h} fill="#020617" rx={6}/>
        <text x={w/2} y={16} textAnchor="middle" fill="#f59e0b" fontSize={9} fontWeight="600">CoWoS-S 横截面示意图 (2.5D封装)</text>
        {/* Substrate */}
        <rect x={40} y={155} width={440} height={28} rx={3} fill="#334155" stroke="#475569" strokeWidth={0.5}/>
        <text x={w/2} y={173} textAnchor="middle" fill="#94a3b8" fontSize={8}>PCB基板 (Substrate)</text>
        {/* Solder balls */}
        {Array.from({length:18}).map((_,i)=><circle key={i} cx={65+i*24} cy={153} r={3} fill="#94a3b8"/>)}
        <text x={w/2} y={148} textAnchor="middle" fill="#64748b" fontSize={7}>C4 锡球</text>
        {/* Silicon Interposer - the key differentiator */}
        <rect x={60} y={105} width={400} height={30} rx={3} fill="#f59e0b18" stroke="#f59e0b" strokeWidth={1} strokeDasharray="none"/>
        <text x={w/2} y={124} textAnchor="middle" fill="#f59e0b" fontSize={9} fontWeight="700">硅中介层 (Silicon Interposer) ← 关键组件</text>
        {/* TSV arrows */}
        {Array.from({length:12}).map((_,i)=><line key={i} x1={100+i*30} y1={135} x2={100+i*30} y2={153} stroke="#f59e0b55" strokeWidth={1}/>)}
        <text x={440} y={142} fill="#f59e0b" fontSize={6}>TSV贯穿</text>
        {/* Micro bumps */}
        {Array.from({length:14}).map((_,i)=><circle key={i} cx={90+i*28} cy={103} r={2} fill="#fcd34d"/>)}
        <text x={w/2} y={99} textAnchor="middle" fill="#64748b" fontSize={6}>微凸块 (μ-bumps)</text>
        {/* GPU Die */}
        <rect x={100} y={50} width={140} height={40} rx={4} fill="#3b82f622" stroke="#3b82f6" strokeWidth={1.5}/>
        <text x={170} y={73} textAnchor="middle" fill="#60a5fa" fontSize={10} fontWeight="700">GPU Die</text>
        <text x={170} y={83} textAnchor="middle" fill="#3b82f6" fontSize={7}>814mm²</text>
        {/* HBM stacks */}
        {[280, 360].map((x,j)=>(
          <g key={j}>
            {Array.from({length:4}).map((_,i)=>(
              <rect key={i} x={x} y={58+i*9} width={50} height={8} rx={1} fill={`rgba(245,158,11,${0.2+i*0.1})`} stroke="#f59e0b55" strokeWidth={0.5}/>
            ))}
            <text x={x+25} y={102} textAnchor="middle" fill="#fcd34d" fontSize={7} fontWeight="600">HBM</text>
          </g>
        ))}
        {/* Connection lines in interposer */}
        <line x1={240} y1={115} x2={280} y2={115} stroke="#f59e0b" strokeWidth={1} strokeDasharray="2,2"/>
        <text x={260} y={112} textAnchor="middle" fill="#f59e0b88" fontSize={6}>高密度互联</text>
        {/* Labels */}
        <text x={30} y={75} fill="#64748b" fontSize={7} transform="rotate(-90,30,75)">2.5D</text>
      </svg>
    );
    if (type === "CoWoS-L") return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%" }}>
        <rect width={w} height={h} fill="#020617" rx={6}/>
        <text x={w/2} y={16} textAnchor="middle" fill="#22c55e" fontSize={9} fontWeight="600">CoWoS-L 横截面示意图 (局部硅桥+有机RDL)</text>
        {/* Substrate */}
        <rect x={30} y={155} width={460} height={28} rx={3} fill="#334155" stroke="#475569" strokeWidth={0.5}/>
        <text x={w/2} y={173} textAnchor="middle" fill="#94a3b8" fontSize={8}>PCB基板</text>
        {/* Solder balls */}
        {Array.from({length:19}).map((_,i)=><circle key={i} cx={55+i*24} cy={153} r={3} fill="#94a3b8"/>)}
        {/* Organic RDL layer - larger than Si interposer */}
        <rect x={40} y={105} width={440} height={30} rx={3} fill="#22c55e0A" stroke="#22c55e" strokeWidth={1} strokeDasharray="4,2"/>
        <text x={130} y={124} textAnchor="middle" fill="#22c55e" fontSize={8}>有机 RDL 层 (面积更大、成本更低)</text>
        {/* Local silicon bridges - small pieces */}
        <rect x={220} y={108} width={40} height={12} rx={2} fill="#f59e0b33" stroke="#f59e0b" strokeWidth={1}/>
        <text x={240} y={116} textAnchor="middle" fill="#f59e0b" fontSize={5} fontWeight="700">硅桥</text>
        <rect x={340} y={108} width={40} height={12} rx={2} fill="#f59e0b33" stroke="#f59e0b" strokeWidth={1}/>
        <text x={360} y={116} textAnchor="middle" fill="#f59e0b" fontSize={5} fontWeight="700">硅桥</text>
        {/* Micro bumps */}
        {Array.from({length:16}).map((_,i)=><circle key={i} cx={75+i*26} cy={103} r={2} fill="#86efac"/>)}
        {/* GPU Die */}
        <rect x={80} y={50} width={140} height={40} rx={4} fill="#3b82f622" stroke="#3b82f6" strokeWidth={1.5}/>
        <text x={150} y={73} textAnchor="middle" fill="#60a5fa" fontSize={10} fontWeight="700">GPU Die</text>
        {/* HBM stacks - more of them */}
        {[250, 320, 400].map((x,j)=>(
          <g key={j}>
            {Array.from({length:4}).map((_,i)=>(
              <rect key={i} x={x} y={58+i*9} width={45} height={8} rx={1} fill={`rgba(34,197,94,${0.15+i*0.08})`} stroke="#22c55e55" strokeWidth={0.5}/>
            ))}
            <text x={x+22} y={102} textAnchor="middle" fill="#86efac" fontSize={7} fontWeight="600">HBM</text>
          </g>
        ))}
        {/* Arrows showing local bridges */}
        <path d="M230,105 L230,95" stroke="#f59e0b" strokeWidth={1} markerEnd="none"/>
        <path d="M250,105 L250,95" stroke="#f59e0b" strokeWidth={1}/>
        <text x={440} y={100} fill="#22c55e" fontSize={7}>面积 5000+ mm²</text>
        <text x={30} y={75} fill="#64748b" fontSize={7} transform="rotate(-90,30,75)">2.5D</text>
      </svg>
    );
    if (type === "SoIC") return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%" }}>
        <rect width={w} height={h} fill="#020617" rx={6}/>
        <text x={w/2} y={16} textAnchor="middle" fill="#8b5cf6" fontSize={9} fontWeight="600">SoIC 横截面示意图 (3D堆叠)</text>
        {/* Substrate */}
        <rect x={100} y={160} width={320} height={24} rx={3} fill="#334155" stroke="#475569" strokeWidth={0.5}/>
        <text x={w/2} y={176} textAnchor="middle" fill="#94a3b8" fontSize={8}>基板</text>
        {/* Bottom die */}
        <rect x={140} y={100} width={240} height={45} rx={4} fill="#3b82f622" stroke="#3b82f6" strokeWidth={1.5}/>
        <text x={w/2} y={123} textAnchor="middle" fill="#60a5fa" fontSize={11} fontWeight="700">Die A (例如GPU)</text>
        <text x={w/2} y={136} textAnchor="middle" fill="#3b82f6" fontSize={7}>朝上的有源面</text>
        {/* Hybrid bonding interface - key innovation */}
        <rect x={150} y={88} width={220} height={12} rx={1} fill="#8b5cf633" stroke="#a78bfa" strokeWidth={1.5}/>
        <text x={w/2} y={97} textAnchor="middle" fill="#c4b5fd" fontSize={7} fontWeight="700">混合键合界面 (Hybrid Bonding) ← 间距可小到 1μm</text>
        {/* Top die - flipped */}
        <rect x={155} y={40} width={210} height={45} rx={4} fill="#a855f722" stroke="#a855f7" strokeWidth={1.5}/>
        <text x={w/2} y={63} textAnchor="middle" fill="#c4b5fd" fontSize={11} fontWeight="700">Die B (例如SRAM)</text>
        <text x={w/2} y={76} textAnchor="middle" fill="#a855f7" fontSize={7}>朝下的有源面 (翻转)</text>
        {/* Face-to-face arrows */}
        <path d="M400,82 L420,82 L420,60 L435,60" stroke="#a855f7" strokeWidth={1} fill="none"/>
        <text x={438} y={57} fill="#a855f7" fontSize={7}>面对面</text>
        <path d="M400,100 L420,100 L420,122 L435,122" stroke="#3b82f6" strokeWidth={1} fill="none"/>
        <text x={438} y={119} fill="#3b82f6" fontSize={7}>Face-to-Face</text>
        {/* Connection to substrate */}
        {Array.from({length:8}).map((_,i)=><line key={i} x1={170+i*28} y1={145} x2={170+i*28} y2={158} stroke="#47556955" strokeWidth={1}/>)}
        {/* Heat challenge callout */}
        <text x={80} y={45} fill="#ef4444" fontSize={7}>⚠ 散热挑战：</text>
        <text x={80} y={55} fill="#ef444499" fontSize={6}>上层热量被下层阻挡</text>
        <text x={30} y={100} fill="#64748b" fontSize={7} transform="rotate(-90,30,100)">3D</text>
      </svg>
    );
    // InFO
    return (
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%" }}>
        <rect width={w} height={h} fill="#020617" rx={6}/>
        <text x={w/2} y={16} textAnchor="middle" fill="#94a3b8" fontSize={9} fontWeight="600">InFO 横截面示意图 (扇出型封装)</text>
        {/* PCB */}
        <rect x={80} y={150} width={360} height={28} rx={3} fill="#334155" stroke="#475569" strokeWidth={0.5}/>
        <text x={w/2} y={168} textAnchor="middle" fill="#94a3b8" fontSize={8}>PCB主板</text>
        {/* Solder balls */}
        {Array.from({length:14}).map((_,i)=><circle key={i} cx={110+i*24} cy={148} r={3} fill="#94a3b8"/>)}
        {/* RDL fan-out layer */}
        <rect x={100} y={110} width={320} height={25} rx={3} fill="#94a3b80A" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3,2"/>
        <text x={w/2} y={127} textAnchor="middle" fill="#94a3b8" fontSize={8}>RDL重新布线层 (有机材料)</text>
        {/* Fan-out lines */}
        {Array.from({length:6}).map((_,i)=><line key={i} x1={200+i*12} y1={110} x2={130+i*28} y2={145} stroke="#94a3b844" strokeWidth={0.8}/>)}
        {Array.from({length:6}).map((_,i)=><line key={i} x1={260+i*12} y1={110} x2={310+i*20} y2={145} stroke="#94a3b844" strokeWidth={0.8}/>)}
        <text x={145} y={140} fill="#64748b" fontSize={6}>扇出展开(Fan-Out)</text>
        {/* Mold compound */}
        <rect x={150} y={65} width={220} height={45} rx={4} fill="#1e293b" stroke="#334155" strokeWidth={1}/>
        <text x={350} y={82} fill="#475569" fontSize={7}>环氧树脂封装体</text>
        {/* Single SoC die - no HBM */}
        <rect x={200} y={72} width={120} height={32} rx={4} fill="#60a5fa22" stroke="#60a5fa" strokeWidth={1.5}/>
        <text x={260} y={92} textAnchor="middle" fill="#60a5fa" fontSize={10} fontWeight="700">SoC Die</text>
        {/* No interposer callout */}
        <text x={55} y={90} fill="#22c55e" fontSize={7}>✓ 无中介层</text>
        <text x={55} y={100} fill="#22c55e99" fontSize={6}>成本最低</text>
        <text x={400} y={90} fill="#ef4444" fontSize={7}>✗ 无HBM</text>
        <text x={400} y={100} fill="#ef444499" fontSize={6}>带宽有限</text>
      </svg>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Intro: What is packaging and why it matters */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>🎓 先搞懂：什么是芯片封装？</h3>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: "0 0 12px" }}>
          芯片从晶圆上切下来后，只是一块指甲盖大小的薄硅片(<Tip t="Die">裸Die</Tip>)，不能直接用。<strong style={{color:"#e2e8f0"}}>封装</strong>就是给这块硅片"穿衣服"——把它固定在基板上、连好电线、加上散热和保护壳，变成一颗可以插在电路板上使用的成品芯片。
        </p>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: "0 0 14px" }}>
          对AI芯片来说，封装还要解决一个额外难题：<strong style={{color:"#fcd34d"}}>怎么把GPU和<Tip t="HBM">HBM</Tip>内存连在一起</strong>。GPU跑得再快，如果数据喂不进来也没用。先进封装的核心目标就是让GPU和HBM之间的"数据高速公路"尽可能宽、尽可能快。
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {[
            { l: "传统封装", v: "一颗芯片 → 一个封装", e: "📌", sub: "简单但性能有限" },
            { l: "2.5D封装", v: "多颗芯片并排 → 硅中介层", e: "📐", sub: "CoWoS属于此类" },
            { l: "3D封装", v: "多颗芯片垂直堆叠", e: "🏗️", sub: "SoIC/HBM属于此类" },
          ].map(x => (
            <div key={x.l} style={{ background: "rgba(245,158,11,0.04)", borderRadius: 8, padding: 12, textAlign: "center" }}>
              <div style={{ fontSize: 20 }}>{x.e}</div>
              <div style={{ fontSize: 12, color: "#fcd34d", fontWeight: 700, marginTop: 4 }}>{x.l}</div>
              <div style={{ fontSize: 11, color: "#e2e8f0", marginTop: 2 }}>{x.v}</div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{x.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Evolution timeline */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>📅 封装技术演进路线</h3>
        <div style={{ display: "flex", alignItems: "center", gap: 0, overflowX: "auto", padding: "8px 0" }}>
          {[
            { y: "2012", n: "CoWoS-S", c: "#f59e0b", chip: "H100/A100" },
            { y: "2016", n: "InFO", c: "#94a3b8", chip: "Apple A10+" },
            { y: "2024", n: "CoWoS-L", c: "#22c55e", chip: "B200/GB200" },
            { y: "2025+", n: "SoIC", c: "#8b5cf6", chip: "下一代AI芯片" },
          ].map((item, i, arr) => (
            <div key={item.n} style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
              <div style={{ textAlign: "center", padding: "4px 12px" }}>
                <div style={{ fontSize: 10, color: "#64748b" }}>{item.y}</div>
                <div style={{ width: 12, height: 12, borderRadius: "50%", background: item.c, margin: "4px auto" }} />
                <div style={{ fontSize: 11, color: item.c, fontWeight: 700 }}>{item.n}</div>
                <div style={{ fontSize: 9, color: "#475569" }}>{item.chip}</div>
              </div>
              {i < arr.length - 1 && <div style={{ width: 50, height: 2, background: `linear-gradient(90deg, ${item.c}88, ${arr[i+1].c}88)`, flexShrink: 0 }}/>}
            </div>
          ))}
        </div>
        <p style={{ fontSize: 12, color: "#64748b", margin: "8px 0 0", lineHeight: 1.6 }}>
          趋势：面积越来越大 → 成本逐步降低 → 互联密度持续提高 → 从2.5D走向3D
        </p>
      </div>

      {/* Package selector tabs */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {pkgs.map((pk, i) => (
          <button key={i} onClick={() => setSel(i)} style={{ padding: "8px 14px", borderRadius: 8, border: i === sel ? `1.5px solid ${pk.c}` : "1px solid rgba(51,65,85,0.4)", background: i === sel ? `${pk.c}0D` : "rgba(15,23,42,0.4)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <span>{pk.ic}</span>
            <span style={{ fontSize: 13, color: i === sel ? pk.c : "#64748b", fontWeight: 700 }}>{pk.n}</span>
          </button>
        ))}
      </div>

      {/* SVG Cross-section Diagram */}
      <div style={card}>
        <PkgDiagram type={p.n} />
      </div>

      {/* Detail card */}
      <div style={{ ...card, border: `1px solid ${p.c}33` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 22 }}>{p.ic}</span>
          <span style={{ fontSize: 20, color: "#e2e8f0", fontWeight: 800 }}>{p.n}</span>
          <span style={{ fontSize: 11, color: "#475569", background: "rgba(255,255,255,0.04)", padding: "2px 8px", borderRadius: 4 }}>{p.gen}</span>
          <span style={{ fontSize: 12, color: p.c, marginLeft: 4 }}>{p.full}</span>
        </div>

        {/* Analogy box */}
        <div style={{ background: `${p.c}08`, borderRadius: 8, padding: "10px 14px", marginBottom: 12, border: `1px dashed ${p.c}33` }}>
          <div style={{ fontSize: 10, color: p.c, fontWeight: 700, marginBottom: 4 }}>💡 通俗理解</div>
          <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.7 }}>{p.analogy}</div>
        </div>

        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.8, margin: "0 0 14px" }}>{p.d}</p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
          <div style={{ padding: 12, borderRadius: 8, background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.15)" }}>
            <div style={{ fontSize: 11, color: "#22c55e", fontWeight: 700, marginBottom: 6 }}>✅ 优势</div>
            {p.pros.map((x, i) => <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.8 }}><span style={{ color: "#22c55e" }}>·</span> {x}</div>)}
          </div>
          <div style={{ padding: 12, borderRadius: 8, background: "rgba(239,68,68,0.04)", border: "1px solid rgba(239,68,68,0.15)" }}>
            <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 700, marginBottom: 6 }}>⚠️ 劣势</div>
            {p.cons.map((x, i) => <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.8 }}><span style={{ color: "#ef4444" }}>·</span> {x}</div>)}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={{ background: "rgba(245,158,11,0.04)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}>代表产品</div>
            <div style={{ fontSize: 12, color: "#e2e8f0", marginTop: 2 }}>{p.prod}</div>
          </div>
          <div style={{ background: "rgba(245,158,11,0.04)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}><Tip t="Interposer">Interposer</Tip>面积</div>
            <div style={{ fontSize: 12, color: "#e2e8f0", marginTop: 2 }}>{p.sz}</div>
          </div>
        </div>
      </div>

      {/* Quick comparison table */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>⚖️ 四种封装一句话对比</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {[
            { n: "CoWoS-S", c: "#f59e0b", ic: "🟡", sum: "性能最强但最贵最缺", bar: 95, cost: "$$$$$", bw: "★★★★★", area: "中等" },
            { n: "CoWoS-L", c: "#22c55e", ic: "🟢", sum: "面积更大成本更低的改良版", bar: 85, cost: "$$$", bw: "★★★★☆", area: "最大" },
            { n: "SoIC", c: "#8b5cf6", ic: "🟣", sum: "未来方向但散热是硬伤", bar: 75, cost: "$$$$", bw: "★★★★★+", area: "最小" },
            { n: "InFO", c: "#94a3b8", ic: "⚪", sum: "便宜好用但做不了AI训练芯片", bar: 40, cost: "$", bw: "★★☆☆☆", area: "中等" },
          ].map(x => (
            <div key={x.n} style={{ display: "grid", gridTemplateColumns: "90px 1fr 70px 90px", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 6, background: "rgba(255,255,255,0.02)" }}>
              <div style={{ fontSize: 12, color: x.c, fontWeight: 700 }}>{x.ic} {x.n}</div>
              <div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 3 }}>{x.sum}</div>
                <div style={{ height: 4, borderRadius: 2, background: "#1e293b", overflow: "hidden" }}>
                  <div style={{ width: `${x.bar}%`, height: "100%", borderRadius: 2, background: x.c }}/>
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 9, color: "#475569" }}>成本</div>
                <div style={{ fontSize: 11, color: "#e2e8f0" }}>{x.cost}</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 9, color: "#475569" }}>带宽</div>
                <div style={{ fontSize: 11, color: x.c }}>{x.bw}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. SUPPLY CHAIN MAP
// ============================================================================
function ChainMap() {
  const [act, setAct] = useState(null);
  const layers = [
    { id: "design", lb: "芯片设计", c: "#8b5cf6", i: "✏️", cos: [
      { n: "NVIDIA", r: "GPU架构设计", f: "🇺🇸", h: "Santa Clara", cap: "~$3.4T" },
      { n: "AMD", r: "GPU/CPU设计", f: "🇺🇸", h: "Santa Clara", cap: "~$200B" },
      { n: "Google (TPU)", r: "自研AI ASIC", f: "🇺🇸", h: "Mountain View" },
      { n: "华为 (昇腾)", r: "AI芯片设计", f: "🇨🇳", h: "深圳", note: "受出口管制" },
    ]},
    { id: "eda", lb: "EDA工具", c: "#ec4899", i: "💻", cos: [
      { n: "Synopsys", r: "全流程EDA", f: "🇺🇸", h: "Sunnyvale", cap: "~$80B" },
      { n: "Cadence", r: "全流程EDA", f: "🇺🇸", h: "San Jose", cap: "~$80B" },
    ]},
    { id: "fab", lb: "晶圆代工", c: "#f59e0b", i: "🏭", cos: [
      { n: "TSMC (台积电)", r: "全球最大代工厂", f: "🇹🇼", h: "新竹", cap: "~$900B", note: "先进制程90%+份额" },
      { n: "Samsung Foundry", r: "#2代工厂", f: "🇰🇷", h: "华城/平泽" },
      { n: "Intel Foundry", r: "代工转型中", f: "🇺🇸", h: "Hillsboro", note: "18A制程2025年" },
    ]},
    { id: "equip", lb: "半导体设备", c: "#06b6d4", i: "⚙️", cos: [
      { n: "ASML", r: "EUV光刻机(唯一)", f: "🇳🇱", h: "Veldhoven", cap: "~$350B" },
      { n: "Applied Materials", r: "沉积/蚀刻", f: "🇺🇸", h: "Santa Clara" },
      { n: "Lam Research", r: "蚀刻/沉积", f: "🇺🇸", h: "Fremont" },
      { n: "Tokyo Electron", r: "涂胶/显影", f: "🇯🇵", h: "东京" },
    ]},
    { id: "mem", lb: "HBM内存", c: "#ef4444", i: "🧱", cos: [
      { n: "SK hynix", r: "HBM领导者(53%)", f: "🇰🇷", h: "利川", note: "NVIDIA主要供应商" },
      { n: "Samsung", r: "HBM #2(38%)", f: "🇰🇷", h: "华城" },
      { n: "Micron", r: "HBM #3(9%)", f: "🇺🇸", h: "Boise", note: "快速追赶" },
    ]},
    { id: "pkg", lb: "封装测试", c: "#22c55e", i: "📦", cos: [
      { n: "TSMC (CoWoS)", r: "先进封装(in-house)", f: "🇹🇼", h: "新竹", note: "CoWoS主要来源" },
      { n: "ASE日月光", r: "全球最大OSAT", f: "🇹🇼", h: "高雄" },
      { n: "Amkor", r: "#2 OSAT", f: "🇺🇸", h: "Tempe" },
    ]},
    { id: "sys", lb: "系统集成", c: "#a855f7", i: "🖥️", cos: [
      { n: "超微 Supermicro", r: "AI服务器", f: "🇺🇸", h: "San Jose" },
      { n: "鸿海/富士康", r: "组装/制造", f: "🇹🇼", h: "新北" },
      { n: "广达", r: "AI服务器/云端", f: "🇹🇼", h: "桃园", note: "GB200 NVL72组装" },
    ]},
  ];
  const al = act ? layers.find(l => l.id === act) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", overflowX: "auto", padding: "8px 0" }}>
          {layers.map((layer, i) => (
            <div key={layer.id} style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
              <div onClick={() => setAct(act === layer.id ? null : layer.id)} style={{ width: 72, textAlign: "center", cursor: "pointer", padding: "10px 4px", borderRadius: 8, background: act === layer.id ? `${layer.c}0D` : "transparent", border: act === layer.id ? `1px solid ${layer.c}44` : "1px solid transparent", transition: "all 0.2s" }}>
                <div style={{ fontSize: 20 }}>{layer.i}</div>
                <div style={{ fontSize: 10, color: layer.c, fontWeight: 700, marginTop: 2 }}>{layer.lb}</div>
                <div style={{ fontSize: 9, color: "#475569" }}>{layer.cos.length}家</div>
              </div>
              {i < layers.length - 1 && <span style={{ color: "#334155", fontSize: 14, padding: "0 2px" }}>→</span>}
            </div>
          ))}
        </div>
      </div>
      {al && (
        <div style={{ ...card, border: `1px solid ${al.c}33` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <span style={{ fontSize: 22 }}>{al.i}</span>
            <span style={{ fontSize: 18, color: al.c, fontWeight: 800 }}>{al.lb}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {al.cos.map(c => (
              <div key={c.n} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 14px", borderRadius: 8, background: "rgba(255,255,255,0.02)", borderLeft: `3px solid ${al.c}` }}>
                <div style={{ minWidth: 150 }}>
                  <div style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{c.f} {c.n}</div>
                  <div style={{ fontSize: 11, color: "#475569" }}>{c.h}</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>{c.r}</div>
                  {c.note && <div style={{ fontSize: 11, color: al.c, fontStyle: "italic", marginTop: 1 }}>{c.note}</div>}
                </div>
                {c.cap && <span style={{ fontSize: 11, color: "#fcd34d", fontWeight: 700, background: "rgba(245,158,11,0.08)", padding: "3px 8px", borderRadius: 4, whiteSpace: "nowrap" }}>{c.cap}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. REAL WORLD CASES
// ============================================================================
function Cases() {
  const cases = [
    { co: "NVIDIA", ic: "💚", t: "GB200 NVL72机柜供应链", d: "一个GB200 NVL72机柜需72颗B200 GPU + 36颗Grace CPU，总计144颗HBM3E，全部CoWoS-L封装。广达在台湾组装，单柜~$300万，交付6-9个月。", ch: "台积电N3E → SK hynix HBM3E → CoWoS-L → 广达集成" },
    { co: "Apple", ic: "🍎", t: "M4 Ultra先进封装", d: "M4 Ultra用台积电UltraFusion将两颗M4 Max Die互联。Apple是台积电最大客户，N3产能大部分被Apple锁定，与AI芯片形成争夺。", ch: "台积电N3独占 → UltraFusion封装 → 鸿海组装" },
    { co: "Microsoft", ic: "🔷", t: "Azure Maia 100自研芯片", d: "微软自研AI推理芯片采用台积电N5+CoWoS封装，但CoWoS产能分配上NVIDIA享有优先权，促使微软探索多元化供应。", ch: "台积电N5 → CoWoS封装 → Azure数据中心" },
    { co: "中国AI企业", ic: "🇨🇳", t: "出口管制下的替代路线", d: "华为转向中芯国际N+2制程(约7nm)制造昇腾910B，受限于无EUV光刻，性能和良率与台积电有差距。国产HBM替代方案发展中。", ch: "华为海思设计 → 中芯国际代工 → 国内封测" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {cases.map(c => (
        <div key={c.co} style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 24 }}>{c.ic}</span>
            <div>
              <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 700, letterSpacing: 1 }}>{c.co}</div>
              <div style={{ fontSize: 15, color: "#e2e8f0", fontWeight: 700 }}>{c.t}</div>
            </div>
          </div>
          <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: "0 0 10px" }}>{c.d}</p>
          <div style={{ background: "rgba(245,158,11,0.04)", borderLeft: "3px solid #f59e0b", borderRadius: "0 6px 6px 0", padding: "8px 12px", fontSize: 12, color: "#fcd34d" }}>⛓️ <strong>供应链：</strong>{c.ch}</div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// 7. DECISION GUIDE
// ============================================================================
function Decide() {
  const [step, setStep] = useState(0);
  const [ans, setAns] = useState([]);
  const qs = [
    { q: "你关注AI芯片供应链的哪个角度？", opts: [{ l: "🏭 产能与制造", v: "mfg" }, { l: "💰 投资与市场", v: "inv" }, { l: "🔧 技术与工艺", v: "tech" }, { l: "🌏 地缘政治", v: "geo" }] },
    { q: "你最关心哪个环节？", opts: [{ l: "晶圆代工 (Fab)", v: "fab" }, { l: "HBM内存", v: "hbm" }, { l: "先进封装", v: "pkg" }, { l: "设备与材料", v: "eqp" }] },
    { q: "你的时间视角？", opts: [{ l: "📅 近期(6-12月)", v: "s" }, { l: "📊 中期(1-3年)", v: "m" }, { l: "🔭 长期(3-5年+)", v: "l" }] },
  ];
  const pick = v => { setAns([...ans, v]); setStep(step + 1); };
  const reset = () => { setStep(0); setAns([]); };
  const getResult = () => {
    const [a, f, h] = ans;
    const R = {
      "mfg-fab-s": { t: "短期代工产能追踪", r: "关注台积电季报N3/N4产能利用率和AI芯片wafer start数量。2025重点：Fab 18 P7量产进度。", src: "台积电季报、TrendForce、DigiTimes", m: "月产能(WPM) × 良率 = 可用Die数" },
      "mfg-hbm-s": { t: "HBM产能短期供需", r: "追踪SK hynix/Samsung的HBM3E月出货量和良率。12层HBM3E良率直接决定B200出货节奏。", src: "SK hynix季报、TechInsights", m: "HBM月出货GB × 良率 = 可配套GPU数" },
      "inv-fab-m": { t: "代工产业中期投资", r: "台积电是AI芯片最大价值捕获者(CoWoS+先进制程双重受益)。看点：海外建厂对估值的影响。", src: "台积电CapEx计划、SIA报告", m: "CapEx → 产能增长 → 营收传导周期" },
      "tech-pkg-l": { t: "封装技术演进路线", r: "长期方向：CoWoS-S → CoWoS-L → SoIC 3D → 异构集成。关注混合键合和光互联(CPO)进展。", src: "TSMC技术论坛、IEDM/ISSCC论文", m: "互联密度(μm pitch)、功耗效率(pJ/bit)" },
      "geo-eqp-l": { t: "半导体设备地缘博弈", r: "长期关注EUV出口管制演变、中国设备自主化(北方华创、中微公司)进度。", src: "BIS管制清单、CHIPS Act、SEMI数据", m: "设备国产化率、制程差距年数" },
    };
    const key = `${a}-${f}-${h}`;
    return R[key] || { t: "个性化分析", r: `建议从${f === "fab" ? "台积电财报" : f === "hbm" ? "HBM厂商出货量" : f === "pkg" ? "CoWoS产能数据" : "ASML订单"}入手，结合${h === "s" ? "季度" : h === "m" ? "年度" : "多年"}维度分析。`, src: "TrendForce、SemiAnalysis、各公司财报", m: "根据关注点定制追踪指标" };
  };
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
        {qs.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? "#f59e0b" : "rgba(245,158,11,0.15)", transition: "all 0.3s" }} />)}
      </div>
      {step < qs.length ? (
        <>
          <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, marginBottom: 6 }}>问题 {step + 1}/{qs.length}</div>
          <h3 style={{ color: "#e2e8f0", fontSize: 18, fontWeight: 700, margin: "0 0 16px" }}>{qs[step].q}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {qs[step].opts.map(o => (
              <button key={o.v} onClick={() => pick(o.v)} style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid rgba(51,65,85,0.4)", background: "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "left", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#f59e0b"; e.currentTarget.style.background = "rgba(245,158,11,0.06)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(51,65,85,0.4)"; e.currentTarget.style.background = "rgba(15,23,42,0.4)"; }}>
                {o.l}
              </button>
            ))}
          </div>
        </>
      ) : (() => { const r = getResult(); return (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 18, color: "#fcd34d", fontWeight: 800 }}>🎯 {r.t}</h3>
            <button onClick={reset} style={{ padding: "4px 12px", borderRadius: 6, border: "1px solid rgba(51,65,85,0.4)", background: "transparent", color: "#64748b", cursor: "pointer", fontSize: 12 }}>重新选择</button>
          </div>
          <div style={{ background: "rgba(245,158,11,0.04)", borderLeft: "3px solid #f59e0b", borderRadius: "0 8px 8px 0", padding: "12px 14px", marginBottom: 12 }}>
            <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 700, marginBottom: 4 }}>📋 建议</div>
            <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>{r.r}</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
              <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}>📰 信息源</div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{r.src}</div>
            </div>
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
              <div style={{ fontSize: 10, color: "#f59e0b", fontWeight: 600 }}>📊 关键指标</div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{r.m}</div>
            </div>
          </div>
        </>
      ); })()}
    </div>
  );
}

// ============================================================================
// NAV + HERO + GLOSSARY + MAIN
// ============================================================================
function Nav({ go }) {
  const [s, setS] = useState(false);
  useEffect(() => { const h = () => setS(window.scrollY > 50); window.addEventListener("scroll", h); return () => window.removeEventListener("scroll", h); }, []);
  return (
    <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, transition: "all 0.3s", background: s ? "rgba(2,6,23,0.92)" : "transparent", backdropFilter: s ? "blur(12px)" : "none", borderBottom: s ? "1px solid rgba(30,41,59,0.5)" : "1px solid transparent" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => go("top")} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#f59e0b", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>供应链</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[["process", "制造"], ["bottleneck", "瓶颈"], ["hbm", "HBM"], ["packaging", "封装"], ["map", "图谱"], ["cases", "案例"], ["decide", "选型"], ["glossary", "术语"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 11, cursor: "pointer" }}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

function Hero({ go }) {
  return (
    <section style={{ position: "relative", minHeight: "68vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "radial-gradient(rgba(245,158,11,0.2) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "22%", left: "20%", width: 320, height: 320, background: "rgba(245,158,11,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "18%", width: 260, height: 260, background: "rgba(234,88,12,0.04)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(245,158,11,0.3)", background: "rgba(245,158,11,0.05)", color: "#fcd34d", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#f59e0b", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 供应链
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #f59e0b, #fbbf24, #d97706)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI芯片供应链</span><br />
          <span style={{ color: "#e2e8f0" }}>与产能深度分析</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 600, margin: "0 auto 36px", lineHeight: 1.7 }}>
          从 <Tip t="EUV">EUV</Tip> 光刻到 <Tip t="CoWoS">CoWoS</Tip> 封装，从 <Tip t="HBM">HBM</Tip> 堆叠到系统集成——拆解一颗AI芯片背后的全球产业链
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "制造流程", id: "process", i: "🔄" }, { l: "产能瓶颈", id: "bottleneck", i: "🚧" }, { l: "HBM解析", id: "hbm", i: "🧱" }, { l: "供应链图谱", id: "map", i: "🗺️" }].map(x => (
            <button key={x.id} onClick={() => go(x.id)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.6)", color: "#cbd5e1", fontSize: 14, cursor: "pointer" }}>
              <span>{x.i}</span><span>{x.l}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function GlossarySection() {
  const [q, setQ] = useState("");
  const items = Object.entries(G).filter(([k, v]) => { const s = q.toLowerCase(); return k.toLowerCase().includes(s) || k.includes(q) || v.en.toLowerCase().includes(s) || v.desc.includes(q); });
  return (
    <section id="glossary" style={{ padding: "60px 24px", maxWidth: 760, margin: "0 auto" }}>
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 供应链</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#fcd34d", fontWeight: 600, fontSize: 14 }}>{k}</span>
              <span style={{ color: "#64748b", fontSize: 11 }}>{v.en}</span>
            </div>
            <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{v.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function App() {
  const go = useCallback(id => {
    if (id === "top") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const S = ({ id, num, label, title, sub, children }) => (
    <>
      <section id={id} style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#f59e0b", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>{num} · {label}</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>{title}</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>{sub}</p>
        {children}
      </section>
    </>
  );

  return (
    <div style={{ minHeight: "100vh", background: "#020617", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <Nav go={go} />
      <Hero go={go} />
      <Div />
      <S id="process" num="01" label="制造全景" title="AI芯片制造全流程" sub="从设计到交付，一颗AI芯片需要18-30个月，跨越全球数十家顶级供应商："><MfgProcess /></S>
      <Div />
      <S id="bottleneck" num="02" label="产能瓶颈" title="五大产能瓶颈分析" sub="AI芯片供应链环环相扣，任何一个环节受限都会制约整体产出："><Bottlenecks /></S>
      <Div />
      <S id="hbm" num="03" label="内存技术" title="HBM高带宽内存深度解析" sub="每一代HBM的带宽和容量都在指数级增长——AI芯片不可或缺的数据血液："><HBMDive /></S>
      <Div />
      <S id="packaging" num="04" label="封装技术" title="先进封装技术对比" sub="芯片做出来后还不能直接用——封装就是给裸芯片穿衣服、接电线、装空调的过程："><PkgTech /></S>
      <Div />
      <S id="map" num="05" label="供应链图谱" title="全球供应链图谱" sub="点击各环节查看关键玩家——这条链上的每一环都不可或缺："><ChainMap /></S>
      <Div />
      <S id="cases" num="06" label="实战案例" title="谁在用：实战案例" sub="从科技巨头到初创企业，每家都在供应链中寻找自己的位置："><Cases /></S>
      <Div />
      <S id="decide" num="07" label="研究导航" title="供应链研究导航：三问定位" sub="回答3个问题，获取个性化的供应链研究建议："><Decide /></S>
      <Div />
      <GlossarySection />
      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: AI芯片供应链与产能分析</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据来源：台积电/SK hynix/ASML财报、TrendForce、SemiAnalysis · 数据截至2025年初</p>
      </footer>
    </div>
  );
}
