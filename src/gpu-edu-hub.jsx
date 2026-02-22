import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";

// ============================================================================
// GPU 与 AI 芯片可视化科普 — 总览 Hub
// 9大模块的导航中心与知识图谱
// ============================================================================

const MODULES = [
  {
    id: "phase1", num: "01", title: "GPU 基础架构",
    sub: "CPU vs GPU · SM流式多处理器 · 显存层级 · 芯片对比",
    desc: "从零理解GPU的工作原理、内部架构以及它如何驱动AI革命。通过CPU与GPU的动画对比，直观感受并行计算的力量。",
    color: "#22d3ee", icon: "⚡", file: "gpu-edu-phase1.jsx",
    tags: ["CUDA Core", "Tensor Core", "HBM", "Warp", "FLOPS"],
    highlights: ["CPU vs GPU 动画对比", "SM内部结构可视化", "显存层级金字塔", "6款AI芯片参数表"],
  },
  {
    id: "phase2", num: "02", title: "训练集群",
    sub: "GPU拓扑 · NVLink/NVSwitch · 数据并行 · 模型并行",
    desc: "深入AI训练集群的构造——从单卡到万卡，理解GPU之间如何高速互联、如何将巨型模型拆分到数千张GPU上协同训练。",
    color: "#34d399", icon: "🏗️", file: "gpu-edu-phase2.jsx",
    tags: ["NVLink", "NVSwitch", "InfiniBand", "数据并行", "张量并行"],
    highlights: ["DGX拓扑结构图", "NVLink vs PCIe带宽对比", "4种并行策略动画", "训练集群成本分析"],
  },
  {
    id: "phase3", num: "03", title: "推理集群",
    sub: "Prefill vs Decode · KV Cache · 量化 · Batching",
    desc: "AI推理不只是跑一次Forward Pass这么简单。从Prefill/Decode两阶段、到KV Cache管理、到各种量化和批处理技术。",
    color: "#60a5fa", icon: "🚀", file: "gpu-edu-phase3.jsx",
    tags: ["KV Cache", "FP8", "INT4", "Continuous Batching", "Speculative Decoding"],
    highlights: ["Prefill vs Decode动画", "KV Cache内存可视化", "量化精度对比", "推理优化决策树"],
  },
  {
    id: "phase4", num: "04", title: "芯片 Die Map",
    sub: "H100/B200/MI300X · Die面积 · 晶体管 · 微架构",
    desc: "从显微镜视角看AI芯片——用交互式Die Map探索H100、B200、MI300X的内部结构，理解每个功能区域的作用。",
    color: "#f472b6", icon: "🔬", file: "gpu-edu-phase4.jsx",
    tags: ["Die Shot", "SM阵列", "L2 Cache", "HBM PHY", "NVLink引擎"],
    highlights: ["H100/B200/MI300X Die Map", "功能区域交互标注", "架构演进对比", "Chiplet解析"],
  },
  {
    id: "training-fw", num: "05", title: "训练框架",
    sub: "PyTorch · DeepSpeed · Megatron-LM · FSDP",
    desc: "训练框架是连接AI研究者和GPU硬件的桥梁。对比主流训练框架的并行策略、显存优化和适用场景。",
    color: "#fb923c", icon: "🧠", file: "gpu-edu-training-frameworks.jsx",
    tags: ["PyTorch", "DeepSpeed", "Megatron-LM", "FSDP", "ZeRO"],
    highlights: ["框架架构层级图", "ZeRO 1/2/3对比", "显存优化可视化", "选型决策树"],
  },
  {
    id: "inference-fw", num: "06", title: "推理框架",
    sub: "vLLM · TensorRT-LLM · SGLang · Triton",
    desc: "推理框架决定了模型上线后的速度和成本。深入对比vLLM、TensorRT-LLM等方案的PagedAttention、调度策略。",
    color: "#a78bfa", icon: "⚙️", file: "gpu-edu-inference-frameworks.jsx",
    tags: ["vLLM", "TensorRT-LLM", "PagedAttention", "Speculative Decoding"],
    highlights: ["PagedAttention可视化", "框架性能对比", "调度策略动画", "部署选型指南"],
  },
  {
    id: "cluster-net", num: "07", title: "集群网络",
    sub: "InfiniBand · RoCE · Rail-Optimized · Fat-Tree",
    desc: "万卡集群的网络是AI训练成败的关键。从InfiniBand到以太网RoCE，从Fat-Tree到Rail-Optimized拓扑。",
    color: "#2dd4bf", icon: "🌐", file: "gpu-edu-cluster-network.jsx",
    tags: ["InfiniBand", "RoCE", "RDMA", "Fat-Tree", "Rail-Optimized"],
    highlights: ["Fat-Tree拓扑可视化", "RDMA原理动画", "IB vs RoCE对比", "网络选型指南"],
  },
  {
    id: "dpu", num: "08", title: "DPU 芯片",
    sub: "BlueField · Pensando · AWS Nitro · 数据中心第三支柱",
    desc: "DPU是数据中心的第三支柱——把网络、存储、安全从CPU上卸载。从BlueField到Nitro的全景解读。",
    color: "#c084fc", icon: "🧩", file: "gpu-edu-dpu.jsx",
    tags: ["BlueField", "DOCA", "SmartNIC", "NVMeoF", "GPUDirect"],
    highlights: ["DPU内部架构SVG", "数据流动画", "六大方案对比", "市场格局分析"],
  },
  {
    id: "supply-chain", num: "09", title: "AI芯片供应链",
    sub: "CoWoS封装 · HBM · EUV · 全球产业链图谱",
    desc: "从EUV光刻到CoWoS封装，从HBM堆叠到系统集成——拆解一颗AI芯片背后18-30个月、横跨全球的产业链。",
    color: "#f59e0b", icon: "🔗", file: "gpu-edu-supply-chain.jsx",
    tags: ["CoWoS", "HBM", "EUV", "TSMC", "ASML"],
    highlights: ["6步制造流程时间线", "5大瓶颈分析", "HBM堆叠示意图", "封装技术SVG对比"],
  },
  {
    id: "accelerator", num: "10", title: "AI加速器竞争格局",
    sub: "NVIDIA · AMD · TPU · Trainium · Cerebras · 昇腾",
    desc: "从CUDA霸权到ASIC崛起——NVIDIA、AMD、Google TPU、AWS、华为、Cerebras六大玩家的芯片规格、软件生态和竞争策略全面对决。",
    color: "#ef4444", icon: "🏟️", file: "gpu-edu-accelerator-landscape.jsx",
    tags: ["CUDA", "TPU", "ROCm", "Trainium", "昇腾", "WSE"],
    highlights: ["四象限竞争格局图", "六大玩家深度剖析", "5维性能横向对比", "软件生态评分卡"],
  },
  {
    id: "model-hw", num: "11", title: "模型×硬件协同优化",
    sub: "Dense/MoE/SSM · Scaling Law · 量化/蒸馏 · 长上下文",
    desc: "不同模型架构对硬件的需求截然不同——从Scaling Law算力规划到KV Cache显存挑战，从量化剪枝到Compute/Memory Bound分析。",
    color: "#6366f1", icon: "🔮", file: "gpu-edu-model-hardware.jsx",
    tags: ["Dense", "MoE", "SSM", "Scaling Law", "KV Cache", "FlashAttention"],
    highlights: ["Dense/MoE/SSM架构SVG", "算力需求估算表", "KV Cache交互计算器", "量化/蒸馏/剪枝对比"],
  },
];

const PATHS = [
  { from: "phase1", to: "phase2", label: "单卡 → 集群" },
  { from: "phase1", to: "phase3", label: "单卡 → 推理" },
  { from: "phase1", to: "phase4", label: "外部 → 内部" },
  { from: "phase2", to: "training-fw", label: "硬件 → 软件" },
  { from: "phase2", to: "cluster-net", label: "计算 → 网络" },
  { from: "phase3", to: "inference-fw", label: "硬件 → 软件" },
  { from: "cluster-net", to: "dpu", label: "网络 → 卸载" },
  { from: "phase1", to: "supply-chain", label: "使用 → 制造" },
  { from: "phase1", to: "accelerator", label: "单卡 → 全景" },
  { from: "accelerator", to: "supply-chain", label: "竞争 → 产业" },
  { from: "phase2", to: "model-hw", label: "集群 → 协同" },
  { from: "phase3", to: "model-hw", label: "推理 → 优化" },
  { from: "training-fw", to: "model-hw", label: "框架 → 模型" },
];

function Nav() {
  const [s, setS] = useState(false);
  useEffect(() => { const h = () => setS(window.scrollY > 50); window.addEventListener("scroll", h); return () => window.removeEventListener("scroll", h); }, []);
  const go = id => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  return (
    <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, transition: "all 0.3s", background: s ? "rgba(2,6,23,0.92)" : "transparent", backdropFilter: s ? "blur(12px)" : "none", borderBottom: s ? "1px solid rgba(30,41,59,0.5)" : "1px solid transparent" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          <span style={{ color: "#22d3ee", fontSize: 18 }}>◈</span>
          <span style={{ color: "#e2e8f0", fontSize: 15, fontWeight: 800, letterSpacing: "-0.02em" }}>GPU 科普</span>
          <span style={{ fontSize: 10, color: "#475569", marginLeft: 2 }}>总览</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["modules", "全部模块"], ["map", "知识图谱"], ["guide", "学习路线"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 11, cursor: "pointer", padding: "4px 0" }}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

function Hero() {
  return (
    <section style={{ position: "relative", minHeight: "72vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.06, backgroundImage: "linear-gradient(rgba(6,182,212,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.15) 1px, transparent 1px)", backgroundSize: "50px 50px" }} />
      {/* Multiple glow orbs */}
      <div style={{ position: "absolute", top: "15%", left: "15%", width: 350, height: 350, background: "rgba(6,182,212,0.05)", borderRadius: "50%", filter: "blur(100px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "15%", width: 280, height: 280, background: "rgba(168,85,247,0.04)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "absolute", top: "50%", left: "50%", width: 200, height: 200, background: "rgba(245,158,11,0.03)", borderRadius: "50%", filter: "blur(60px)", transform: "translate(-50%,-50%)" }} />

      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 860 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(6,182,212,0.3)", background: "rgba(6,182,212,0.05)", color: "#67e8f9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#22d3ee", borderRadius: "50%", display: "inline-block" }} />
          11大模块 · 交互式科普
        </div>
        <h1 style={{ fontSize: "clamp(36px, 7vw, 64px)", fontWeight: 900, lineHeight: 1.08, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #67e8f9, #a78bfa, #f59e0b)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>GPU 与 AI 芯片</span><br />
          <span style={{ color: "#e2e8f0" }}>可视化科普百科</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 17, maxWidth: 620, margin: "0 auto 36px", lineHeight: 1.7 }}>
          从GPU架构到训练集群，从芯片Die Map到全球供应链——11个交互式模块，用动画和图表带你从零入门AI硬件与基础设施的全貌
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[
            { l: "全部模块", id: "modules", i: "📚" },
            { l: "知识图谱", id: "map", i: "🗺️" },
            { l: "学习路线", id: "guide", i: "🧭" },
          ].map(x => (
            <button key={x.id} onClick={() => document.getElementById(x.id)?.scrollIntoView({ behavior: "smooth" })} style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 20px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.6)", color: "#cbd5e1", fontSize: 15, fontWeight: 500, cursor: "pointer" }}>
              <span>{x.i}</span><span>{x.l}</span>
            </button>
          ))}
        </div>
        {/* Stats bar */}
        <div style={{ display: "flex", justifyContent: "center", gap: 32, marginTop: 40 }}>
          {[
            { v: "11", l: "交互式模块" },
            { v: "60+", l: "动画与图表" },
            { v: "130+", l: "术语解释" },
          ].map(x => (
            <div key={x.l} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#e2e8f0" }}>{x.v}</div>
              <div style={{ fontSize: 11, color: "#64748b" }}>{x.l}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ModuleCard({ m, index }) {
  const [hover, setHover] = useState(false);
  return (
    <Link
      to={`/${m.id}`}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        display: "block",
        textDecoration: "none",
        padding: 24, borderRadius: 14,
        background: hover ? `${m.color}08` : "rgba(15,23,42,0.6)",
        border: `1px solid ${hover ? m.color + "44" : "rgba(51,65,85,0.4)"}`,
        transition: "all 0.3s ease",
        transform: hover ? "translateY(-2px)" : "none",
        boxShadow: hover ? `0 8px 30px ${m.color}15` : "none",
        cursor: "pointer",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <div style={{ width: 44, height: 44, borderRadius: 10, background: `${m.color}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0 }}>{m.icon}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 10, color: m.color, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{m.num}</div>
          <div style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 800 }}>{m.title}</div>
        </div>
      </div>
      <div style={{ fontSize: 12, color: m.color, marginBottom: 8, fontWeight: 600 }}>{m.sub}</div>
      <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7, margin: "0 0 14px" }}>{m.desc}</p>

      {/* Highlights */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 14 }}>
        {m.highlights.map(h => (
          <span key={h} style={{ fontSize: 10, color: "#94a3b8", background: "rgba(255,255,255,0.04)", padding: "3px 8px", borderRadius: 4, border: "1px solid rgba(51,65,85,0.3)" }}>
            {h}
          </span>
        ))}
      </div>

      {/* Tags */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        {m.tags.map(tag => (
          <span key={tag} style={{ fontSize: 10, color: m.color, background: `${m.color}10`, padding: "2px 8px", borderRadius: 10, fontWeight: 600 }}>{tag}</span>
        ))}
      </div>

      {/* File indicator */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(51,65,85,0.3)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, color: "#475569", fontFamily: "monospace" }}>📄 {m.file}</span>
        <span style={{ fontSize: 11, color: m.color, fontWeight: 600 }}>点击查看 →</span>
      </div>
    </Link>
  );
}

function ModuleGrid() {
  const [filter, setFilter] = useState("all");
  const cats = [
    { id: "all", l: "全部 (11)", c: "#22d3ee" },
    { id: "hw", l: "硬件基础", c: "#34d399" },
    { id: "cluster", l: "集群与网络", c: "#60a5fa" },
    { id: "sw", l: "框架与软件", c: "#a78bfa" },
    { id: "industry", l: "产业与竞争", c: "#f59e0b" },
    { id: "optimize", l: "优化与协同", c: "#6366f1" },
  ];
  const catMap = { hw: ["phase1", "phase4"], cluster: ["phase2", "phase3", "cluster-net", "dpu"], sw: ["training-fw", "inference-fw"], industry: ["supply-chain", "accelerator"], optimize: ["model-hw"] };
  const filtered = filter === "all" ? MODULES : MODULES.filter(m => catMap[filter]?.includes(m.id));

  return (
    <section id="modules" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>全部内容</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 40px)", fontWeight: 800, color: "#f1f5f9", margin: "8px 0 12px" }}>11大交互式模块</h2>
      <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 28 }}>
        每个模块都是独立的交互式页面，包含动画演示、可视化图表、决策树和术语表。点击下方文件名可在Artifacts中单独打开。
      </p>

      {/* Category filter */}
      <div style={{ display: "flex", gap: 6, marginBottom: 28, flexWrap: "wrap" }}>
        {cats.map(cat => (
          <button key={cat.id} onClick={() => setFilter(cat.id)} style={{
            padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer",
            border: filter === cat.id ? `1.5px solid ${cat.c}` : "1px solid rgba(51,65,85,0.4)",
            background: filter === cat.id ? `${cat.c}0D` : "transparent",
            color: filter === cat.id ? cat.c : "#64748b",
          }}>{cat.l}</button>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16 }}>
        {filtered.map((m, i) => <ModuleCard key={m.id} m={m} index={i} />)}
      </div>
    </section>
  );
}

function KnowledgeMap() {
  // Visual relationship map between modules
  const positions = {
    "phase1": { x: 260, y: 50, w: 120 },
    "phase2": { x: 80, y: 160, w: 110 },
    "phase3": { x: 440, y: 160, w: 110 },
    "phase4": { x: 260, y: 160, w: 120 },
    "training-fw": { x: 60, y: 280, w: 110 },
    "inference-fw": { x: 440, y: 280, w: 110 },
    "cluster-net": { x: 170, y: 280, w: 110 },
    "model-hw": { x: 290, y: 280, w: 130 },
    "dpu": { x: 100, y: 400, w: 100 },
    "accelerator": { x: 370, y: 400, w: 130 },
    "supply-chain": { x: 230, y: 400, w: 120 },
  };

  return (
    <section id="map" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>知识结构</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 40px)", fontWeight: 800, color: "#f1f5f9", margin: "8px 0 12px" }}>模块关系图谱</h2>
      <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 28 }}>
        11个模块之间的知识关联——从GPU单卡出发，向集群、网络、软件和产业链辐射：
      </p>

      <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" }}>
        <svg viewBox="0 0 600 480" style={{ width: "100%", maxWidth: 700, margin: "0 auto", display: "block" }}>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#334155"/>
            </marker>
          </defs>

          {/* Connection lines */}
          {PATHS.map((p, i) => {
            const from = positions[p.from];
            const to = positions[p.to];
            const fx = from.x + from.w / 2, fy = from.y + 25;
            const tx = to.x + to.w / 2, ty = to.y;
            const mx = (fx + tx) / 2, my = (fy + ty) / 2;
            return (
              <g key={i}>
                <line x1={fx} y1={fy} x2={tx} y2={ty} stroke="#334155" strokeWidth={1.5} markerEnd="url(#arrow)"/>
                <rect x={mx - 28} y={my - 8} width={56} height={14} rx={3} fill="#0f172a" stroke="#1e293b" strokeWidth={0.5}/>
                <text x={mx} y={my + 2} textAnchor="middle" fill="#475569" fontSize={7}>{p.label}</text>
              </g>
            );
          })}

          {/* Module nodes */}
          {MODULES.map(m => {
            const pos = positions[m.id];
            return (
              <g key={m.id}>
                <rect x={pos.x} y={pos.y} width={pos.w} height={50} rx={8} fill={`${m.color}12`} stroke={m.color} strokeWidth={1.5}/>
                <text x={pos.x + 8} y={pos.y + 18} fill={m.color} fontSize={12} fontWeight="800">{m.icon} {m.num}</text>
                <text x={pos.x + 8} y={pos.y + 34} fill="#e2e8f0" fontSize={9} fontWeight="600">{m.title}</text>
                <text x={pos.x + 8} y={pos.y + 44} fill="#64748b" fontSize={7}>{m.file.replace("gpu-edu-","").replace(".jsx","")}</text>
              </g>
            );
          })}

          {/* Layer labels */}
          <text x={12} y={60} fill="#334155" fontSize={9} fontWeight="600" transform="rotate(-90,12,90)">入门</text>
          <text x={12} y={185} fill="#334155" fontSize={9} fontWeight="600" transform="rotate(-90,12,215)">深入</text>
          <text x={12} y={310} fill="#334155" fontSize={9} fontWeight="600" transform="rotate(-90,12,340)">专题</text>
          <text x={12} y={425} fill="#334155" fontSize={9} fontWeight="600" transform="rotate(-90,12,440)">产业</text>
        </svg>
      </div>
    </section>
  );
}

function LearningPaths() {
  const [sel, setSel] = useState(0);
  const paths = [
    {
      name: "🔰 从零入门", color: "#34d399", time: "~3小时",
      desc: "适合对AI硬件完全没有背景的同学，从最基础的GPU概念开始",
      steps: [
        { mod: "phase1", why: "理解GPU是什么、为什么AI需要GPU", focus: "CPU vs GPU动画、显存层级" },
        { mod: "phase4", why: "从Die Map直观看到芯片内部长什么样", focus: "H100 Die Map、功能区域" },
        { mod: "supply-chain", why: "了解一颗AI芯片是怎么制造出来的", focus: "制造流程、封装技术入门" },
      ],
    },
    {
      name: "🏗️ AI基础设施工程师", color: "#60a5fa", time: "~5小时",
      desc: "适合想理解AI训练/推理集群全貌的工程师",
      steps: [
        { mod: "phase1", why: "打好GPU基础", focus: "芯片对比、FLOPS计算" },
        { mod: "phase2", why: "理解训练集群的构造和并行策略", focus: "NVLink拓扑、4种并行" },
        { mod: "phase3", why: "掌握推理优化的关键技术", focus: "KV Cache、量化、Batching" },
        { mod: "cluster-net", why: "理解万卡集群的网络架构", focus: "IB vs RoCE、拓扑选择" },
        { mod: "dpu", why: "了解数据面卸载和DPU的作用", focus: "BlueField、GPUDirect" },
      ],
    },
    {
      name: "💻 AI框架开发者", color: "#a78bfa", time: "~5小时",
      desc: "适合使用PyTorch/vLLM等框架的ML工程师，理解底层硬件",
      steps: [
        { mod: "phase1", why: "理解GPU硬件基础", focus: "Tensor Core、HBM" },
        { mod: "phase2", why: "理解分布式训练硬件基础", focus: "NVLink、并行策略" },
        { mod: "training-fw", why: "对比训练框架的技术选型", focus: "DeepSpeed vs Megatron" },
        { mod: "inference-fw", why: "对比推理框架的技术选型", focus: "vLLM vs TensorRT-LLM" },
        { mod: "model-hw", why: "理解模型架构与硬件的协同优化", focus: "Dense/MoE/SSM硬件需求、Scaling Law" },
      ],
    },
    {
      name: "💰 半导体行业分析", color: "#f59e0b", time: "~4小时",
      desc: "适合关注AI芯片投资、供应链和产业格局的分析师",
      steps: [
        { mod: "phase1", why: "快速理解AI芯片的核心参数", focus: "芯片对比表" },
        { mod: "phase4", why: "理解芯片微架构和竞争格局", focus: "H100 vs MI300X" },
        { mod: "accelerator", why: "全面了解AI加速器竞争格局", focus: "六大玩家、市场份额、软件生态" },
        { mod: "supply-chain", why: "深入供应链瓶颈和产能分析", focus: "CoWoS、HBM、全球图谱" },
      ],
    },
    {
      name: "🔮 模型优化专家", color: "#6366f1", time: "~4小时",
      desc: "适合关注模型-硬件协同优化、降低训练和推理成本的研究者",
      steps: [
        { mod: "phase1", why: "理解GPU硬件基础和性能指标", focus: "FLOPS、显存带宽" },
        { mod: "model-hw", why: "核心：不同架构的硬件需求和优化策略", focus: "Dense/MoE/SSM对比、Scaling Law" },
        { mod: "phase3", why: "掌握推理侧的量化和优化技术", focus: "KV Cache、量化、Batching" },
        { mod: "inference-fw", why: "了解推理框架如何落地优化", focus: "vLLM PagedAttention、TensorRT-LLM" },
      ],
    },
  ];
  const p = paths[sel];

  return (
    <section id="guide" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#f59e0b", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>推荐路线</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 40px)", fontWeight: 800, color: "#f1f5f9", margin: "8px 0 12px" }}>学习路线推荐</h2>
      <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 28 }}>
        根据你的背景和目标选择学习路线——每条路线都标注了建议阅读顺序和重点内容：
      </p>

      {/* Path tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 24, flexWrap: "wrap" }}>
        {paths.map((pt, i) => (
          <button key={i} onClick={() => setSel(i)} style={{
            padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer",
            border: i === sel ? `1.5px solid ${pt.color}` : "1px solid rgba(51,65,85,0.4)",
            background: i === sel ? `${pt.color}0D` : "rgba(15,23,42,0.4)",
            color: i === sel ? pt.color : "#94a3b8",
          }}>{pt.name}</button>
        ))}
      </div>

      <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: `1px solid ${p.color}33` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 20, color: "#e2e8f0", fontWeight: 800 }}>{p.name}</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#94a3b8" }}>{p.desc}</p>
          </div>
          <span style={{ fontSize: 12, color: p.color, background: `${p.color}15`, padding: "4px 12px", borderRadius: 6, fontWeight: 700, whiteSpace: "nowrap" }}>⏱ {p.time}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {p.steps.map((step, i) => {
            const m = MODULES.find(x => x.id === step.mod);
            return (
              <div key={i} style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "14px 16px", borderRadius: 8, background: "rgba(255,255,255,0.02)", borderLeft: `3px solid ${m.color}` }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: `${m.color}20`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 900, color: m.color, flexShrink: 0 }}>{i + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 16 }}>{m.icon}</span>
                    <span style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{m.title}</span>
                    <span style={{ fontSize: 10, color: "#475569", fontFamily: "monospace" }}>{m.file}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6 }}>{step.why}</div>
                  <div style={{ fontSize: 11, color: m.color, marginTop: 4 }}>🎯 重点：{step.focus}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FileList() {
  return (
    <section style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "#e2e8f0", margin: "0 0 14px" }}>📁 全部文件清单</h3>
        <p style={{ fontSize: 12, color: "#64748b", margin: "0 0 14px", lineHeight: 1.6 }}>
          每个模块是独立的 .jsx 文件，可以在 Claude Artifacts 中直接打开运行。将文件发送给Claude并要求打开即可预览。
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {MODULES.map(m => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", borderRadius: 6, background: "rgba(255,255,255,0.02)" }}>
              <span style={{ fontSize: 14 }}>{m.icon}</span>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 12, color: m.color, fontWeight: 700 }}>{m.num} </span>
                <span style={{ fontSize: 12, color: "#e2e8f0" }}>{m.title}</span>
              </div>
              <span style={{ fontSize: 10, color: "#475569", fontFamily: "monospace" }}>{m.file}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

export default function App() {
  return (
    <div style={{ minHeight: "100vh", background: "#020617", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <Nav />
      <Hero />
      <Div />
      <ModuleGrid />
      <Div />
      <KnowledgeMap />
      <Div />
      <LearningPaths />
      <Div />
      <FileList />
      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普百科 · 11大交互式模块</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据来源于各芯片厂商公开资料 · 仅供学习参考 · 2025</p>
      </footer>
    </div>
  );
}
