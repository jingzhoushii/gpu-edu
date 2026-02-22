import { useState, useEffect, useCallback } from "react";

// ============================================================================
// Module 10: AI加速器竞争格局
// Theme: 珊瑚红 #ef4444
// ============================================================================

const G = {
  ASIC: { en: "Application-Specific Integrated Circuit", desc: "专用集成电路：为特定应用定制的芯片。Google TPU、AWS Trainium都是AI ASIC，牺牲通用性换取特定场景的更高效率和更低成本。" },
  GPU: { en: "Graphics Processing Unit", desc: "图形处理单元：最通用的AI加速器。NVIDIA凭借CUDA生态占据约80%的AI训练市场。优势是灵活性极高，劣势是非针对特定模型优化。" },
  TPU: { en: "Tensor Processing Unit", desc: "Google自研AI加速器。2015年首代发布，主打矩阵乘法加速。TPU v5p为最新一代，仅在Google Cloud上使用，是Gemini等模型的训练主力。" },
  CUDA: { en: "Compute Unified Device Architecture", desc: "NVIDIA的GPU并行计算平台和编程模型。2006年发布至今已成为AI计算的事实标准，拥有最庞大的库生态(cuDNN/cuBLAS/TensorRT)和开发者社区。" },
  "Tensor Core": { en: "Tensor Processing Core", desc: "NVIDIA GPU中专用于矩阵乘法的计算单元。从V100开始引入，每代精度和吞吐大幅提升。H100的FP8 Tensor Core峰值达3.96 PFLOPS。" },
  MXU: { en: "Matrix Multiply Unit", desc: "Google TPU中的矩阵乘法单元，类似NVIDIA的Tensor Core。每个TPU v5p核心包含4个MXU，专为大规模矩阵运算优化。" },
  HBM: { en: "High Bandwidth Memory", desc: "高带宽内存：通过TSV垂直堆叠多层DRAM。AI加速器的关键资源——显存容量和带宽直接决定能跑多大的模型。" },
  WSE: { en: "Wafer-Scale Engine", desc: "Cerebras的晶圆级芯片：不切割晶圆，把整个300mm晶圆做成一颗巨型芯片。WSE-3面积46,225mm²，是H100(814mm²)的57倍。" },
  LPU: { en: "Language Processing Unit", desc: "Groq自研AI推理芯片。采用确定性计算架构(无缓存/无分支预测)，用SRAM替代HBM，推理延迟极低但显存容量有限。" },
  NPU: { en: "Neural Processing Unit", desc: "神经网络处理单元：泛指专门用于神经网络推理的处理器。端侧NPU常见于手机/PC(Apple Neural Engine、高通Hexagon)。" },
  Chiplet: { en: "Chiplet Architecture", desc: "芯粒架构：把大芯片拆成多个小芯片再封装在一起。AMD MI300X用多颗XCD+IOD Chiplet，降低成本、提升良率。" },
  ROCm: { en: "Radeon Open Compute", desc: "AMD的GPU开源计算平台，对标NVIDIA CUDA。近年生态快速完善，PyTorch/JAX/Triton等主流框架已支持。" },
  "ICI": { en: "Inter-Chip Interconnect", desc: "Google TPU之间的高速互联网络。TPU v5p通过ICI组成4096芯片的超级Pod，带宽4.8Tb/s/芯片，无需外部交换机。" },
  "NVLink": { en: "NVIDIA NVLink", desc: "NVIDIA GPU间的高速直连互联。第五代(GB200)双向带宽1.8TB/s，通过NVSwitch可连接576颗GPU构成单一内存域。" },
  "xGMI": { en: "Infinity Fabric Link", desc: "AMD GPU/CPU间的高速互联。MI300X通过xGMI实现8颗Chiplet间的一致性内存访问，对外通过Infinity Fabric连接多卡。" },
  "昇腾": { en: "Ascend", desc: "华为自研AI处理器系列。昇腾910B采用达芬奇架构+7nm制程(中芯国际)，受出口管制影响无法使用最先进工艺，但仍是中国市场主要选择。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(239,68,68,0.5)", color: "#fca5a5", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(239,68,68,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#ef4444", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. LANDSCAPE OVERVIEW — 四象限分类
// ============================================================================
function Landscape() {
  const [sel, setSel] = useState(null);
  const quads = [
    { id: "gpu", x: 0, y: 0, label: "通用GPU", sub: "高灵活性 · 强生态", c: "#22c55e", chips: [
      { n: "NVIDIA H100/H200", f: "🇺🇸", share: "~80%", pos: "AI训练+推理霸主", k: "CUDA生态无可替代" },
      { n: "NVIDIA B200/GB200", f: "🇺🇸", share: "下一代", pos: "Blackwell架构2024", k: "FP4支持, NVLink 1.8TB/s" },
      { n: "AMD MI300X/MI325X", f: "🇺🇸", share: "~10-15%", pos: "性价比挑战者", k: "192GB HBM3E, ROCm生态" },
      { n: "Intel Gaudi 3", f: "🇺🇸", share: "<5%", pos: "挣扎中的追赶者", k: "集成以太网, 价格优势" },
    ]},
    { id: "cloud", x: 1, y: 0, label: "云厂商ASIC", sub: "定制优化 · 成本导向", c: "#3b82f6", chips: [
      { n: "Google TPU v5p", f: "🇺🇸", share: "仅GCP", pos: "最成熟的自研ASIC", k: "ICI互联, 4096芯片Pod" },
      { n: "AWS Trainium2", f: "🇺🇸", share: "仅AWS", pos: "训练ASIC新势力", k: "NeuronLink互联, 最高性价比" },
      { n: "AWS Inferentia2", f: "🇺🇸", share: "仅AWS", pos: "推理专用", k: "低成本推理, 高吞吐" },
      { n: "Microsoft Maia 100", f: "🇺🇸", share: "仅Azure", pos: "Azure自研起步", k: "TSMC 5nm, 定制冷却" },
    ]},
    { id: "startup", x: 0, y: 1, label: "创新架构", sub: "颠覆性设计 · 高风险", c: "#f59e0b", chips: [
      { n: "Cerebras WSE-3", f: "🇺🇸", share: "小众", pos: "晶圆级巨型芯片", k: "46,225mm² Die, 44GB SRAM" },
      { n: "Groq LPU", f: "🇺🇸", share: "小众", pos: "确定性推理引擎", k: "230 SRAM, 超低延迟推理" },
      { n: "SambaNova SN40L", f: "🇺🇸", share: "小众", pos: "数据流架构", k: "可重构计算, 企业级" },
      { n: "Graphcore Bow IPU", f: "🇬🇧", share: "→被收购", pos: "智能处理单元(已退)", k: "2024被SoftBank收购" },
    ]},
    { id: "china", x: 1, y: 1, label: "中国自研", sub: "自主可控 · 受管制", c: "#ef4444", chips: [
      { n: "华为昇腾910B", f: "🇨🇳", share: "中国主力", pos: "达芬奇架构", k: "中芯N+2(7nm), CANN生态" },
      { n: "寒武纪MLU370/590", f: "🇨🇳", share: "中国", pos: "通用AI加速", k: "BANG编程, 国产替代" },
      { n: "海光DCU", f: "🇨🇳", share: "中国", pos: "AMD CDNA授权改进", k: "兼容ROCm生态" },
      { n: "摩尔线程MTT S4000", f: "🇨🇳", share: "中国", pos: "通用GPU新势力", k: "MUSA编程, 兼容CUDA" },
    ]},
  ];
  const sq = sel ? quads.find(q => q.id === sel) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {quads.map(q => (
          <div key={q.id} onClick={() => setSel(sel === q.id ? null : q.id)} style={{ ...card, cursor: "pointer", border: sel === q.id ? `1.5px solid ${q.c}` : "1px solid rgba(51,65,85,0.4)", background: sel === q.id ? `${q.c}08` : "rgba(15,23,42,0.6)", transition: "all 0.2s" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <div>
                <div style={{ fontSize: 16, color: "#e2e8f0", fontWeight: 800 }}>{q.label}</div>
                <div style={{ fontSize: 11, color: q.c }}>{q.sub}</div>
              </div>
              <span style={{ fontSize: 14, color: q.c, fontWeight: 800, background: `${q.c}15`, padding: "4px 10px", borderRadius: 6 }}>{q.chips.length}家</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {q.chips.map(ch => (
                <span key={ch.n} style={{ fontSize: 10, color: "#94a3b8", background: "rgba(255,255,255,0.04)", padding: "2px 8px", borderRadius: 4 }}>{ch.f} {ch.n.split(" ")[0]}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      {/* Axis labels */}
      <div style={{ display: "flex", justifyContent: "center", gap: 24, padding: "4px 0" }}>
        {[{ l: "← 通用灵活", c: "#22c55e" }, { l: "定制高效 →", c: "#3b82f6" }, { l: "← 成熟生态", c: "#22c55e" }, { l: "创新架构 →", c: "#f59e0b" }].map(x => (
          <span key={x.l} style={{ fontSize: 10, color: x.c }}>{x.l}</span>
        ))}
      </div>
      {sq && (
        <div style={{ ...card, border: `1px solid ${sq.c}33` }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 18, color: sq.c, fontWeight: 800 }}>{sq.label}</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {sq.chips.map(ch => (
              <div key={ch.n} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 14px", borderRadius: 8, background: "rgba(255,255,255,0.02)", borderLeft: `3px solid ${sq.c}` }}>
                <div style={{ minWidth: 170 }}>
                  <div style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{ch.f} {ch.n}</div>
                  <div style={{ fontSize: 11, color: "#475569" }}>市场：{ch.share}</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>{ch.pos}</div>
                  <div style={{ fontSize: 11, color: sq.c, marginTop: 2 }}>🔑 {ch.k}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. DEEP DIVES — 主要玩家详细对比
// ============================================================================
function DeepDive() {
  const [sel, setSel] = useState(0);
  const players = [
    {
      id: "nvidia", n: "NVIDIA", ic: "💚", c: "#76b900", tag: "AI算力霸主",
      chips: [
        { n: "H100 SXM", gen: "Hopper", nm: "4nm", die: "814mm²", cores: "16896 CUDA + 528 TC", fp8: "3.96 PFLOPS", mem: "80GB HBM3", bw: "3.35TB/s", tdp: "700W", ic: "NVLink 900GB/s", price: "~$30K", year: "2022" },
        { n: "H200", gen: "Hopper", nm: "4nm", die: "814mm²", cores: "同H100", fp8: "3.96 PFLOPS", mem: "141GB HBM3E", bw: "4.8TB/s", tdp: "700W", ic: "NVLink 900GB/s", price: "~$35K", year: "2024" },
        { n: "B200", gen: "Blackwell", nm: "4nm", die: "2×416mm²", cores: "18432 CUDA + 576 TC", fp8: "9 PFLOPS", mem: "192GB HBM3E", bw: "8TB/s", tdp: "1000W", ic: "NVLink 1.8TB/s", price: "~$40K+", year: "2024" },
      ],
      eco: { lang: "CUDA / C++ / Python", libs: "cuDNN, cuBLAS, TensorRT, NCCL, Triton", fw: "PyTorch, JAX, TensorFlow全支持", dev: "300万+ CUDA开发者", tool: "Nsight, DCGM, NGC" },
      moat: "CUDA生态护城河是NVIDIA最深的壁垒。15年积累的库、工具和开发者社区，使得切换成本极高。",
      weak: "价格昂贵(H100 ~$30K)、产能受限(CoWoS瓶颈)、引发各大云厂商自研替代冲动。",
      strategy: "全栈平台化(芯片+互联+软件+系统)，通过NVLink/NVSwitch将GPU集群变成「AI超级计算机」。CUDA-X库覆盖从训练到推理全链路。",
    },
    {
      id: "amd", n: "AMD", ic: "🔴", c: "#ed1c24", tag: "性价比挑战者",
      chips: [
        { n: "MI300X", gen: "CDNA3", nm: "5/6nm", die: "Chiplet 8XCD+4IOD", cores: "19456 SP + 1216 MC", fp8: "5.2 PFLOPS", mem: "192GB HBM3", bw: "5.3TB/s", tdp: "750W", ic: "xGMI/IF", price: "~$15K", year: "2023" },
        { n: "MI325X", gen: "CDNA3+", nm: "5/6nm", die: "Chiplet", cores: "同MI300X", fp8: "5.2 PFLOPS", mem: "256GB HBM3E", bw: "6TB/s", tdp: "750W", ic: "xGMI/IF", price: "~$20K", year: "2024" },
        { n: "MI350X", gen: "CDNA4", nm: "3nm", die: "Chiplet", cores: "TBD", fp8: "~2x MI300X", mem: "288GB HBM3E", bw: "TBD", tdp: "TBD", ic: "xGMI 4.0", price: "TBD", year: "2025" },
      ],
      eco: { lang: "ROCm (HIP) / C++ / Python", libs: "rocBLAS, MIOpen, RCCL, Composable Kernel", fw: "PyTorch, JAX支持(改善中)", dev: "快速增长", tool: "rocprof, AMD SMI" },
      moat: "Chiplet架构领先带来成本和良率优势；MI300X 192GB HBM3在显存容量上一度领先H100。ROCm生态是关键短板但在快速追赶。",
      weak: "ROCm软件生态和CUDA差距仍大(尤其是第三方库)；MI300X单卡训练性能略低于H100；客户切换意愿低。",
      strategy: "以极致显存容量(192-288GB)和性价比为卖点。开源ROCm加速生态建设，与Meta(LLaMA)等大客户深度合作来推动采用。",
    },
    {
      id: "google", n: "Google TPU", ic: "🔵", c: "#4285f4", tag: "最成熟的自研ASIC",
      chips: [
        { n: "TPU v4", gen: "v4", nm: "7nm", die: "~400mm²", cores: "2 TensorCore + 4 MXU/core", fp8: "~275 TFLOPS(bf16)", mem: "32GB HBM2e", bw: "1.2TB/s", tdp: "~175W", ic: "ICI 4.8Tb/s", price: "Cloud only", year: "2022" },
        { n: "TPU v5p", gen: "v5p", nm: "~5nm", die: "~400mm²", cores: "4 TensorCore", fp8: "~459 TFLOPS", mem: "95GB HBM2e", bw: "2.76TB/s", tdp: "~250W", ic: "ICI 4.8Tb/s", price: "Cloud only", year: "2023" },
        { n: "TPU v6e (Trillium)", gen: "v6e", nm: "~4nm", die: "TBD", cores: "TBD", fp8: "~2x v5e", mem: "32GB HBM", bw: "TBD", tdp: "TBD", ic: "ICI", price: "Cloud only", year: "2024" },
      ],
      eco: { lang: "JAX (首选) / TensorFlow / PyTorch(PJRT)", libs: "XLA编译器, GSPMD自动并行, Pallas Kernel", fw: "JAX原生最佳, TF/PyTorch兼容", dev: "Google内部+GCP用户", tool: "TPU Profiler, Cloud TPU API" },
      moat: "ICI高速互联实现数千颗TPU无缝组网(不需InfiniBand)。XLA+GSPMD的编译器栈在大规模训练效率极高。Gemini系列全部TPU训练。",
      weak: "仅限Google Cloud使用(无法购买)；JAX学习曲线高；社区和第三方支持不如CUDA；对非Transformer模型灵活性有限。",
      strategy: "不卖芯片，用TPU优化GCP的AI训练成本来吸引客户。同时保持Gemini等前沿模型独家在TPU上训练的技术领先。",
    },
    {
      id: "aws", n: "AWS Trainium/Inferentia", ic: "🟠", c: "#ff9900", tag: "云端性价比之王",
      chips: [
        { n: "Trainium1", gen: "v1", nm: "7nm", die: "~N/A", cores: "2 NeuronCore-v2", fp8: "~210 TFLOPS(bf16)", mem: "32GB HBM2e", bw: "820GB/s", tdp: "~N/A", ic: "NeuronLink", price: "Cloud only", year: "2022" },
        { n: "Trainium2", gen: "v2", nm: "~5nm", die: "~N/A", cores: "NeuronCore-v3", fp8: "~3x Trn1", mem: "96GB HBM", bw: "TBD", tdp: "~N/A", ic: "NeuronLink 2.0", price: "Cloud only", year: "2024" },
        { n: "Inferentia2", gen: "inf2", nm: "7nm", die: "~N/A", cores: "2 NeuronCore-v2", fp8: "~190 TFLOPS", mem: "32GB HBM2e", bw: "820GB/s", tdp: "~N/A", ic: "NeuronLink", price: "Cloud only", year: "2023" },
      ],
      eco: { lang: "AWS Neuron SDK / Python", libs: "Neuron Compiler(XLA), NeuronX Distributed", fw: "PyTorch(Neuron), JAX(实验)", dev: "AWS客户生态", tool: "Neuron Monitor, CloudWatch" },
      moat: "AWS规模优势——全球最大云厂商的自研芯片，直接降低客户成本(官方宣称比GPU便宜50%)。Trainium2的UltraCluster可扩展至10万芯片。",
      weak: "Neuron SDK生态远不如CUDA成熟；模型兼容性有限(主攻Transformer)；性能调优需要专门工作。",
      strategy: "不追求绝对性能，主打TCO(总拥有成本)优势。通过SageMaker和Bedrock深度集成，让客户无感迁移到自研芯片。",
    },
    {
      id: "cerebras", n: "Cerebras", ic: "🟤", c: "#c2410c", tag: "晶圆级革命者",
      chips: [
        { n: "WSE-2", gen: "CS-2", nm: "7nm", die: "46,225mm²(整片晶圆)", cores: "850,000 核心", fp8: "~N/A", mem: "40GB SRAM(on-chip)", bw: "20 PB/s(内部)", tdp: "~15KW(系统)", ic: "SwarmX(多CS互联)", price: "系统级销售", year: "2021" },
        { n: "WSE-3", gen: "CS-3", nm: "5nm", die: "46,225mm²(整片晶圆)", cores: "900,000 核心", fp8: "~N/A", mem: "44GB SRAM", bw: "21 PB/s(内部)", tdp: "~23KW(系统)", ic: "SwarmX", price: "系统级销售", year: "2024" },
      ],
      eco: { lang: "PyTorch兼容(CSoft SDK)", libs: "Model Zoo, Weight Streaming", fw: "PyTorch(通过CSoft移植)", dev: "企业客户", tool: "Cerebras Model Lab" },
      moat: "唯一的晶圆级芯片——整颗300mm晶圆不切割。90万核心+44GB全SRAM(无HBM延迟)，片内带宽21PB/s远超任何GPU。适合超大模型训练。",
      weak: "系统成本极高(CS-3系统数百万美元)；SRAM容量有限(44GB vs H100 80GB HBM)需要Weight Streaming；软件生态窄。",
      strategy: "不和GPU正面竞争单卡性能，而是用Weight Streaming技术让超大模型(万亿参数)无需模型并行即可训练。瞄准政府/科研/药物发现等高端市场。",
    },
    {
      id: "huawei", n: "华为昇腾", ic: "🔴", c: "#cf1322", tag: "中国自主之路",
      chips: [
        { n: "昇腾910", gen: "达芬奇v1", nm: "7nm(TSMC)", die: "~456mm²", cores: "32 Da Vinci Core", fp8: "~640 TFLOPS(fp16)", mem: "32GB HBM2", bw: "1.2TB/s", tdp: "310W", ic: "HCCS", price: "~¥10万+", year: "2019" },
        { n: "昇腾910B", gen: "达芬奇v2", nm: "7nm(中芯N+2)", die: "~N/A", cores: "达芬奇核心", fp8: "~同910水平", mem: "64GB HBM2E", bw: "~1.6TB/s", tdp: "~400W", ic: "HCCS 2.0", price: "~¥15万+", year: "2023" },
        { n: "昇腾910C", gen: "达芬奇v3", nm: "7nm(中芯)", die: "~N/A", cores: "改进达芬奇", fp8: "TBD", mem: "HBM2E", bw: "TBD", tdp: "TBD", ic: "HCCS", price: "TBD", year: "2024-25" },
      ],
      eco: { lang: "CANN (Ascend C) / Python", libs: "AscendCL, MindSpore, CANN算子库", fw: "MindSpore(原生), PyTorch(适配)", dev: "中国AI开发者", tool: "MindStudio, Ascend DevKit" },
      moat: "中国市场在出口管制下的刚需选择。华为全栈能力(芯片+板卡+服务器+框架+云)在国内无人能及。大量政府/运营商/国企订单。",
      weak: "制程落后(无法使用EUV/先进工艺)导致性能和能效差距；CANN/MindSpore生态远不如CUDA成熟；国际市场无法进入。",
      strategy: "在出口管制限制下，走「堆卡补性能」路线——用更多芯片弥补单卡差距。同时大力推动MindSpore和CANN国产生态建设，发展昇腾AI云。",
    },
  ];
  const p = players[sel];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {players.map((pl, i) => (
          <button key={pl.id} onClick={() => setSel(i)} style={{ padding: "8px 14px", borderRadius: 8, border: i === sel ? `1.5px solid ${pl.c}` : "1px solid rgba(51,65,85,0.4)", background: i === sel ? `${pl.c}15` : "rgba(15,23,42,0.4)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <span>{pl.ic}</span>
            <span style={{ fontSize: 13, color: i === sel ? "#e2e8f0" : "#64748b", fontWeight: 700 }}>{pl.n}</span>
          </button>
        ))}
      </div>
      <div style={{ ...card, border: `1px solid ${p.c}44` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 28 }}>{p.ic}</span>
          <div>
            <div style={{ fontSize: 20, color: "#e2e8f0", fontWeight: 800 }}>{p.n}</div>
            <span style={{ fontSize: 11, color: p.c, fontWeight: 700, background: `${p.c}18`, padding: "2px 8px", borderRadius: 10 }}>{p.tag}</span>
          </div>
        </div>
        {/* Chip specs table */}
        <div style={{ overflowX: "auto", margin: "14px 0" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr>{["芯片", "制程", "FP8算力", "显存", "带宽", "TDP", "互联", "年份"].map(h => (
                <th key={h} style={{ padding: "6px 8px", textAlign: "left", color: "#64748b", borderBottom: "1px solid rgba(51,65,85,0.4)", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {p.chips.map(ch => (
                <tr key={ch.n}>
                  <td style={{ padding: "6px 8px", color: "#e2e8f0", fontWeight: 700, borderBottom: "1px solid rgba(51,65,85,0.2)", whiteSpace: "nowrap" }}>{ch.n}</td>
                  <td style={{ padding: "6px 8px", color: "#94a3b8", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.nm}</td>
                  <td style={{ padding: "6px 8px", color: "#fca5a5", fontWeight: 700, borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.fp8}</td>
                  <td style={{ padding: "6px 8px", color: "#94a3b8", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.mem}</td>
                  <td style={{ padding: "6px 8px", color: "#94a3b8", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.bw}</td>
                  <td style={{ padding: "6px 8px", color: "#94a3b8", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.tdp}</td>
                  <td style={{ padding: "6px 8px", color: "#94a3b8", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.ic}</td>
                  <td style={{ padding: "6px 8px", color: "#475569", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>{ch.year}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Ecosystem */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
          {[{ l: "编程语言/平台", v: p.eco.lang }, { l: "核心库", v: p.eco.libs }, { l: "框架支持", v: p.eco.fw }, { l: "开发者工具", v: p.eco.tool }].map(x => (
            <div key={x.l} style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
              <div style={{ fontSize: 10, color: p.c, fontWeight: 600 }}>{x.l}</div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
        {/* Strategy cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {[{ l: "🛡️ 核心壁垒", v: p.moat, bg: "rgba(34,197,94,0.04)", bc: "#22c55e" }, { l: "⚠️ 主要劣势", v: p.weak, bg: "rgba(239,68,68,0.04)", bc: "#ef4444" }, { l: "🎯 竞争策略", v: p.strategy, bg: `${p.c}08`, bc: p.c }].map(x => (
            <div key={x.l} style={{ background: x.bg, borderLeft: `3px solid ${x.bc}`, borderRadius: "0 8px 8px 0", padding: "10px 14px" }}>
              <div style={{ fontSize: 10, color: x.bc, fontWeight: 700, marginBottom: 4 }}>{x.l}</div>
              <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>{x.v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. BENCHMARK COMPARISON — 性能雷达图
// ============================================================================
function BenchCompare() {
  const [metric, setMetric] = useState("fp8");
  const metrics = {
    fp8: { l: "FP8 算力 (TFLOPS)", chips: [
      { n: "B200", v: 9000, c: "#76b900" }, { n: "H100", v: 3958, c: "#76b900" }, { n: "MI300X", v: 5200, c: "#ed1c24" },
      { n: "MI325X", v: 5200, c: "#ed1c24" }, { n: "TPU v5p", v: 918, c: "#4285f4" }, { n: "Gaudi 3", v: 1835, c: "#0068b5" },
    ]},
    mem: { l: "显存容量 (GB)", chips: [
      { n: "B200", v: 192, c: "#76b900" }, { n: "H100", v: 80, c: "#76b900" }, { n: "MI300X", v: 192, c: "#ed1c24" },
      { n: "MI325X", v: 256, c: "#ed1c24" }, { n: "TPU v5p", v: 95, c: "#4285f4" }, { n: "Gaudi 3", v: 128, c: "#0068b5" },
    ]},
    bw: { l: "显存带宽 (TB/s)", chips: [
      { n: "B200", v: 8, c: "#76b900" }, { n: "H100", v: 3.35, c: "#76b900" }, { n: "MI300X", v: 5.3, c: "#ed1c24" },
      { n: "MI325X", v: 6, c: "#ed1c24" }, { n: "TPU v5p", v: 2.76, c: "#4285f4" }, { n: "Gaudi 3", v: 3.7, c: "#0068b5" },
    ]},
    tdp: { l: "TDP 功耗 (W)", chips: [
      { n: "B200", v: 1000, c: "#76b900" }, { n: "H100", v: 700, c: "#76b900" }, { n: "MI300X", v: 750, c: "#ed1c24" },
      { n: "MI325X", v: 750, c: "#ed1c24" }, { n: "TPU v5p", v: 250, c: "#4285f4" }, { n: "Gaudi 3", v: 900, c: "#0068b5" },
    ]},
    ic: { l: "互联带宽 (GB/s)", chips: [
      { n: "B200 NVLink", v: 1800, c: "#76b900" }, { n: "H100 NVLink", v: 900, c: "#76b900" }, { n: "MI300X xGMI", v: 896, c: "#ed1c24" },
      { n: "TPU v5p ICI", v: 600, c: "#4285f4" }, { n: "Gaudi 3 RDMA", v: 600, c: "#0068b5" }, { n: "Trn2 NeuronLink", v: 384, c: "#ff9900" },
    ]},
  };
  const m = metrics[metric];
  const max = Math.max(...m.chips.map(c => c.v));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {Object.entries(metrics).map(([k, v]) => (
          <button key={k} onClick={() => setMetric(k)} style={{ padding: "6px 12px", borderRadius: 6, border: metric === k ? "1.5px solid #ef4444" : "1px solid rgba(51,65,85,0.4)", background: metric === k ? "rgba(239,68,68,0.08)" : "transparent", color: metric === k ? "#fca5a5" : "#64748b", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{v.l.split(" (")[0]}</button>
        ))}
      </div>
      <div style={card}>
        <h3 style={{ margin: "0 0 16px", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}>{m.l}</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[...m.chips].sort((a, b) => b.v - a.v).map(ch => (
            <div key={ch.n}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: "#e2e8f0", fontWeight: 600 }}>{ch.n}</span>
                <span style={{ fontSize: 12, color: ch.c, fontWeight: 800 }}>{ch.v.toLocaleString()}{metric === "bw" ? " TB/s" : metric === "tdp" ? "W" : metric === "mem" ? " GB" : metric === "ic" ? " GB/s" : ""}</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: "#1e293b", overflow: "hidden" }}>
                <div style={{ width: `${(ch.v / max) * 100}%`, height: "100%", borderRadius: 4, background: `linear-gradient(90deg, ${ch.c}88, ${ch.c})`, transition: "width 0.5s" }} />
              </div>
            </div>
          ))}
        </div>
        {metric === "tdp" && <div style={{ fontSize: 11, color: "#64748b", marginTop: 10, fontStyle: "italic" }}>⚡ 注：TDP越低越好(能效更高)。TPU v5p功耗最低但算力也较低，需综合看性能/瓦特比。</div>}
      </div>
    </div>
  );
}

// ============================================================================
// 4. ECOSYSTEM — 软件生态对比
// ============================================================================
function EcoCompare() {
  const dims = [
    { d: "核心框架", nvidia: { v: 5, t: "PyTorch/JAX/TF全原生" }, amd: { v: 3.5, t: "PyTorch改善中, JAX早期" }, google: { v: 4, t: "JAX最佳, PyTorch via PJRT" }, aws: { v: 2.5, t: "PyTorch(Neuron), 兼容性有限" }, huawei: { v: 2, t: "MindSpore原生, PyTorch适配" } },
    { d: "算子库完整度", nvidia: { v: 5, t: "cuDNN/cuBLAS/TensorRT全覆盖" }, amd: { v: 3, t: "MIOpen/rocBLAS, 缺少部分" }, google: { v: 4, t: "XLA内部优化出色" }, aws: { v: 2, t: "Neuron Compiler自动优化" }, huawei: { v: 2, t: "CANN算子库持续扩充" } },
    { d: "第三方库支持", nvidia: { v: 5, t: "FlashAttention/Triton/vLLM等全支持" }, amd: { v: 2.5, t: "主流库开始适配" }, google: { v: 2, t: "需用Pallas手写Kernel" }, aws: { v: 1.5, t: "依赖Neuron团队适配" }, huawei: { v: 1.5, t: "社区小, 自建为主" } },
    { d: "调试/性能分析", nvidia: { v: 5, t: "Nsight系列, 业界最强" }, amd: { v: 3, t: "rocprof改善中" }, google: { v: 4, t: "TPU Profiler + JAX工具" }, aws: { v: 2.5, t: "Neuron Monitor" }, huawei: { v: 2.5, t: "MindStudio" } },
    { d: "分布式训练", nvidia: { v: 5, t: "NCCL + NVLink/NVSwitch原生" }, amd: { v: 3, t: "RCCL + IF" }, google: { v: 5, t: "GSPMD自动并行, ICI" }, aws: { v: 3, t: "NeuronX Distributed" }, huawei: { v: 3, t: "MindSpore并行" } },
    { d: "社区/文档", nvidia: { v: 5, t: "300万+开发者, 文档最全" }, amd: { v: 2.5, t: "快速改善但仍有差距" }, google: { v: 3, t: "Google内部优秀, 外部一般" }, aws: { v: 3, t: "AWS文档体系完善" }, huawei: { v: 2, t: "中文社区为主" } },
  ];
  const vendors = [
    { k: "nvidia", l: "NVIDIA", c: "#76b900", ic: "💚" },
    { k: "amd", l: "AMD", c: "#ed1c24", ic: "🔴" },
    { k: "google", l: "Google TPU", c: "#4285f4", ic: "🔵" },
    { k: "aws", l: "AWS", c: "#ff9900", ic: "🟠" },
    { k: "huawei", l: "华为", c: "#cf1322", ic: "🔴" },
  ];
  const [hover, setHover] = useState(null);
  return (
    <div style={card}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 700 }}>
          <thead>
            <tr>
              <th style={{ padding: "8px", textAlign: "left", color: "#64748b", borderBottom: "1px solid rgba(51,65,85,0.4)", width: 120 }}>维度</th>
              {vendors.map(v => (
                <th key={v.k} style={{ padding: "8px", textAlign: "center", color: v.c, borderBottom: "1px solid rgba(51,65,85,0.4)", fontWeight: 700 }}>{v.ic} {v.l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dims.map(dim => (
              <tr key={dim.d}>
                <td style={{ padding: "8px", color: "#e2e8f0", fontWeight: 600, borderBottom: "1px solid rgba(51,65,85,0.2)", fontSize: 11 }}>{dim.d}</td>
                {vendors.map(v => {
                  const cell = dim[v.k];
                  return (
                    <td key={v.k} style={{ padding: "8px", borderBottom: "1px solid rgba(51,65,85,0.2)", textAlign: "center" }}
                      onMouseEnter={() => setHover(`${dim.d}-${v.k}`)} onMouseLeave={() => setHover(null)}>
                      <div style={{ display: "flex", gap: 2, justifyContent: "center", marginBottom: 2 }}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: i < Math.floor(cell.v) ? v.c : i < cell.v ? `${v.c}55` : "#1e293b" }} />
                        ))}
                      </div>
                      {hover === `${dim.d}-${v.k}` && <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{cell.t}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: "#64748b", marginTop: 10 }}>💡 悬停方块查看详情。评分为主观评估(5=业界最佳)，仅供参考。</div>
    </div>
  );
}

// ============================================================================
// 5. MARKET SHARE & TIMELINE
// ============================================================================
function MarketTimeline() {
  const [view, setView] = useState("share");
  const shares = [
    { n: "NVIDIA", v: 80, c: "#76b900", detail: "H100/A100统治训练+推理, CUDA生态锁定" },
    { n: "AMD", v: 8, c: "#ed1c24", detail: "MI300X被Meta/微软等大客户采购, 快速增长" },
    { n: "Google TPU", v: 5, c: "#4285f4", detail: "仅限GCP, 但Gemini训练全用TPU" },
    { n: "AWS自研", v: 3, c: "#ff9900", detail: "Trainium/Inferentia在AWS内部快速部署" },
    { n: "华为昇腾", v: 2, c: "#cf1322", detail: "中国市场在管制下的主要选择" },
    { n: "其他", v: 2, c: "#64748b", detail: "Intel Gaudi, Cerebras, Groq, 寒武纪等" },
  ];
  const timeline = [
    { y: "2015", e: "Google发布TPU v1", c: "#4285f4", type: "birth" },
    { y: "2016", e: "NVIDIA发布P100(首款NVLink GPU)", c: "#76b900", type: "nvidia" },
    { y: "2017", e: "NVIDIA V100(首个Tensor Core)", c: "#76b900", type: "nvidia" },
    { y: "2018", e: "Google TPU v3 + Cloud TPU公开", c: "#4285f4", type: "google" },
    { y: "2019", e: "华为发布昇腾910 · Cerebras发布WSE-1", c: "#cf1322", type: "china" },
    { y: "2020", e: "NVIDIA A100(Ampere) + AMD MI100(首款CDNA)", c: "#76b900", type: "dual" },
    { y: "2022", e: "NVIDIA H100(Hopper) · ChatGPT引爆需求", c: "#76b900", type: "nvidia" },
    { y: "2023", e: "AMD MI300X · AWS Trainium/Inferentia2 · 昇腾910B", c: "#ed1c24", type: "multi" },
    { y: "2024", e: "NVIDIA B200 · Google TPU v6e · AMD MI325X · Groq LPU", c: "#76b900", type: "multi" },
    { y: "2025", e: "AMD MI350X(CDNA4) · Trainium2 UltraCluster · 昇腾910C", c: "#ed1c24", type: "future" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 6 }}>
        {[{ k: "share", l: "📊 市场份额" }, { k: "timeline", l: "📅 发展时间线" }].map(x => (
          <button key={x.k} onClick={() => setView(x.k)} style={{ padding: "6px 14px", borderRadius: 6, border: view === x.k ? "1.5px solid #ef4444" : "1px solid rgba(51,65,85,0.4)", background: view === x.k ? "rgba(239,68,68,0.08)" : "transparent", color: view === x.k ? "#fca5a5" : "#64748b", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{x.l}</button>
        ))}
      </div>
      {view === "share" ? (
        <div style={card}>
          <h3 style={{ margin: "0 0 4px", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}>AI训练加速器市场份额 (2024-2025E, 按营收)</h3>
          <p style={{ fontSize: 11, color: "#64748b", margin: "0 0 14px" }}>数据为估算值，来源: 各机构分析报告</p>
          {shares.map(s => (
            <div key={s.n} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 700 }}>{s.n}</span>
                <span style={{ fontSize: 13, color: s.c, fontWeight: 800 }}>{s.v}%</span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: "#1e293b", overflow: "hidden", marginBottom: 3 }}>
                <div style={{ width: `${s.v}%`, height: "100%", borderRadius: 4, background: s.c, transition: "width 0.5s" }} />
              </div>
              <div style={{ fontSize: 11, color: "#64748b" }}>{s.detail}</div>
            </div>
          ))}
        </div>
      ) : (
        <div style={card}>
          <h3 style={{ margin: "0 0 14px", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}>AI加速器发展时间线 (2015-2025)</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            {timeline.map((t, i) => (
              <div key={i} style={{ display: "flex", gap: 14, position: "relative" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 20 }}>
                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: t.c, flexShrink: 0 }} />
                  {i < timeline.length - 1 && <div style={{ width: 2, flex: 1, background: "#1e293b" }} />}
                </div>
                <div style={{ paddingBottom: 14 }}>
                  <span style={{ fontSize: 11, color: t.c, fontWeight: 800 }}>{t.y}</span>
                  <div style={{ fontSize: 13, color: "#e2e8f0", marginTop: 2 }}>{t.e}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. GPU vs ASIC DECISION — 什么时候用什么
// ============================================================================
function WhenToUse() {
  const scenarios = [
    { scene: "大规模预训练 (GPT/LLaMA级别)", best: "NVIDIA GPU", alt: "Google TPU", reason: "需要极高灵活性、成熟的并行训练栈和调试工具。CUDA生态在复杂训练中的优势最明显。", icon: "🏋️" },
    { scene: "在Google Cloud上训练", best: "TPU v5p", alt: "NVIDIA GPU", reason: "TPU在GCP上性价比极高，XLA+GSPMD对JAX用户体验最佳。但如果依赖CUDA库则选GPU。", icon: "☁️" },
    { scene: "大模型推理(低延迟)", best: "Groq LPU / NVIDIA GPU", alt: "AWS Inferentia", reason: "Groq的确定性架构延迟最低，NVIDIA TensorRT成熟度最高。需权衡成本和生态。", icon: "⚡" },
    { scene: "大模型推理(高吞吐、低成本)", best: "AWS Inferentia2", alt: "AMD MI300X", reason: "Inferentia2在AWS上成本最低。MI300X的192GB大显存可以装更大模型不切分。", icon: "💰" },
    { scene: "超大参数量模型(万亿级)", best: "Cerebras CS-3", alt: "NVIDIA多卡并行", reason: "Cerebras的Weight Streaming可以免模型并行训练超大模型。但系统成本极高。", icon: "🐋" },
    { scene: "中国市场/合规需求", best: "华为昇腾910B", alt: "海光DCU / 寒武纪", reason: "出口管制下的主要选择。堆卡补性能，自主可控优先。", icon: "🇨🇳" },
    { scene: "研究/实验(灵活切换模型)", best: "NVIDIA GPU", alt: "AMD MI300X", reason: "CUDA生态对快速迭代最友好。ROCm也在追赶，显存优势吸引部分研究者。", icon: "🔬" },
    { scene: "端侧/边缘推理", best: "NPU/专用芯片", alt: "NVIDIA Jetson", reason: "Apple Neural Engine、高通Hexagon等端侧NPU功耗最优。NVIDIA Jetson适合需要GPU灵活性的场景。", icon: "📱" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {scenarios.map(s => (
        <div key={s.scene} style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <span style={{ fontSize: 22 }}>{s.icon}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{s.scene}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <span style={{ fontSize: 11, color: "#22c55e", fontWeight: 700, background: "rgba(34,197,94,0.1)", padding: "2px 8px", borderRadius: 4 }}>首选: {s.best}</span>
                <span style={{ fontSize: 11, color: "#64748b", background: "rgba(255,255,255,0.04)", padding: "2px 8px", borderRadius: 4 }}>备选: {s.alt}</span>
              </div>
            </div>
          </div>
          <p style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7, margin: 0 }}>{s.reason}</p>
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
    { q: "你的主要工作负载是什么？", opts: [{ l: "🏋️ 大规模预训练", v: "train" }, { l: "⚡ 在线推理服务", v: "infer" }, { l: "🔬 研究/快速实验", v: "research" }, { l: "🏢 企业级AI部署", v: "enterprise" }] },
    { q: "你的首要优先级是什么？", opts: [{ l: "🚀 绝对性能", v: "perf" }, { l: "💰 成本效率", v: "cost" }, { l: "🔧 生态/易用性", v: "eco" }, { l: "🌏 自主可控/合规", v: "sov" }] },
    { q: "你的部署环境？", opts: [{ l: "☁️ 公有云 (AWS/GCP/Azure)", v: "cloud" }, { l: "🏠 自建数据中心", v: "onprem" }, { l: "📱 边缘/端侧", v: "edge" }] },
  ];
  const pick = v => { setAns([...ans, v]); setStep(step + 1); };
  const reset = () => { setStep(0); setAns([]); };
  const getResult = () => {
    const [w, p, d] = ans;
    const R = {
      "train-perf-cloud": { chip: "NVIDIA H100/B200", t: "云端顶级训练", r: "在AWS p5/GCP a3上使用NVIDIA GPU集群。如果用GCP可考虑TPU v5p(性价比更优)。", why: "CUDA生态+NVLink互联=大规模训练的黄金标准。" },
      "train-cost-cloud": { chip: "Google TPU v5p / AWS Trainium2", t: "高性价比云端训练", r: "GCP上选TPU(JAX生态)，AWS上选Trainium2(宣称比GPU便宜50%)。模型需要适配。", why: "自研ASIC的核心优势就是TCO更低。" },
      "infer-perf-cloud": { chip: "NVIDIA + TensorRT-LLM", t: "极致推理性能", r: "NVIDIA GPU + TensorRT-LLM是最成熟的高性能推理方案。Groq LPU在延迟上有优势但生态窄。", why: "TensorRT-LLM的优化深度和兼容性无人能及。" },
      "infer-cost-cloud": { chip: "AWS Inferentia2", t: "低成本推理", r: "AWS上Inferentia2成本最低，适合高吞吐推理。也可考虑AMD MI300X(大显存免切分)。", why: "推理场景ASIC的成本优势最显著。" },
      "research-eco-cloud": { chip: "NVIDIA GPU", t: "研究灵活性最优", r: "A100/H100在云上随用随开。CUDA生态对快速切换模型/框架最友好。", why: "研究需要最高灵活性，CUDA是唯一全覆盖的生态。" },
      "enterprise-sov-onprem": { chip: "华为昇腾", t: "中国自主可控部署", r: "昇腾910B/910C + MindSpore。堆卡方式弥补单卡性能差距。配合昇腾AI云。", why: "出口管制下的合规首选，全栈自主可控。" },
      "train-perf-onprem": { chip: "NVIDIA DGX B200", t: "自建顶级训练集群", r: "DGX B200 + InfiniBand组建自有集群。投资巨大但数据隐私和长期成本可控。", why: "自建集群适合持续大规模训练需求。" },
    };
    const key = `${w}-${p}-${d}`;
    return R[key] || { chip: "NVIDIA GPU (通用首选)", t: "通用推荐", r: `对于${w === "train" ? "训练" : w === "infer" ? "推理" : w === "research" ? "研究" : "企业"}场景，${d === "cloud" ? "云上" : d === "onprem" ? "私有部署" : "边缘"}环境，NVIDIA GPU仍是最安全的通用选择。关注${p === "cost" ? "云厂商ASIC的降本方案" : p === "sov" ? "国产替代进展" : "新一代芯片发布"}。`, why: "CUDA生态的广泛兼容性提供最低迁移风险。" };
  };
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
        {qs.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? "#ef4444" : "rgba(239,68,68,0.15)", transition: "all 0.3s" }} />)}
      </div>
      {step < qs.length ? (
        <>
          <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 700, marginBottom: 6 }}>问题 {step + 1}/{qs.length}</div>
          <h3 style={{ color: "#e2e8f0", fontSize: 18, fontWeight: 700, margin: "0 0 16px" }}>{qs[step].q}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {qs[step].opts.map(o => (
              <button key={o.v} onClick={() => pick(o.v)} style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid rgba(51,65,85,0.4)", background: "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "left", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#ef4444"; e.currentTarget.style.background = "rgba(239,68,68,0.06)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(51,65,85,0.4)"; e.currentTarget.style.background = "rgba(15,23,42,0.4)"; }}>
                {o.l}
              </button>
            ))}
          </div>
        </>
      ) : (() => { const r = getResult(); return (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 18, color: "#fca5a5", fontWeight: 800 }}>🎯 {r.t}</h3>
            <button onClick={reset} style={{ padding: "4px 12px", borderRadius: 6, border: "1px solid rgba(51,65,85,0.4)", background: "transparent", color: "#64748b", cursor: "pointer", fontSize: 12 }}>重新选择</button>
          </div>
          <div style={{ background: "rgba(239,68,68,0.06)", padding: "14px 16px", borderRadius: 10, border: "1px solid rgba(239,68,68,0.2)", marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: "#ef4444", fontWeight: 700, marginBottom: 4 }}>✅ 推荐方案</div>
            <div style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 800 }}>{r.chip}</div>
          </div>
          <div style={{ background: "rgba(239,68,68,0.04)", borderLeft: "3px solid #ef4444", borderRadius: "0 8px 8px 0", padding: "10px 14px", marginBottom: 10 }}>
            <div style={{ fontSize: 10, color: "#ef4444", fontWeight: 700, marginBottom: 4 }}>📋 建议</div>
            <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>{r.r}</div>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#ef4444", fontWeight: 600 }}>💡 为什么</div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{r.why}</div>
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
          <span style={{ color: "#ef4444", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>加速器</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[["landscape", "格局"], ["deepdive", "详解"], ["bench", "对比"], ["eco", "生态"], ["market", "市场"], ["usage", "选型"], ["decide", "决策"], ["glossary", "术语"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "radial-gradient(rgba(239,68,68,0.2) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "22%", left: "20%", width: 320, height: 320, background: "rgba(239,68,68,0.05)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "18%", width: 260, height: 260, background: "rgba(118,185,0,0.04)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.05)", color: "#fca5a5", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#ef4444", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 竞争格局
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #ef4444, #f97316, #eab308)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI加速器</span><br />
          <span style={{ color: "#e2e8f0" }}>竞争格局全景</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 600, margin: "0 auto 36px", lineHeight: 1.7 }}>
          从<Tip t="CUDA">CUDA</Tip>霸权到<Tip t="ASIC">ASIC</Tip>崛起——NVIDIA、AMD、<Tip t="TPU">Google TPU</Tip>、AWS、<Tip t="昇腾">华为</Tip>、Cerebras的全面对决
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "竞争格局", id: "landscape", i: "🗺️" }, { l: "玩家详解", id: "deepdive", i: "🔍" }, { l: "性能对比", id: "bench", i: "📊" }, { l: "选型决策", id: "decide", i: "🎯" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 加速器</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#fca5a5", fontWeight: 600, fontSize: 14 }}>{k}</span>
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
    <section id={id} style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#ef4444", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>{num} · {label}</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>{title}</h2>
      <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>{sub}</p>
      {children}
    </section>
  );
  return (
    <div style={{ minHeight: "100vh", background: "#020617", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <Nav go={go} />
      <Hero go={go} />
      <Div />
      <S id="landscape" num="01" label="竞争格局" title="AI加速器四象限全景" sub="按通用性和成熟度划分，AI加速器可以分为四个阵营——点击查看各阵营详情："><Landscape /></S>
      <Div />
      <S id="deepdive" num="02" label="玩家详解" title="六大玩家深度剖析" sub="从芯片规格、软件生态到竞争策略——每个玩家都有自己的打法："><DeepDive /></S>
      <Div />
      <S id="bench" num="03" label="性能对比" title="关键指标横向对比" sub="切换不同维度，一目了然地比较各款AI加速器的硬实力："><BenchCompare /></S>
      <Div />
      <S id="eco" num="04" label="软件生态" title="软件生态评分卡" sub="硬件只是基础——生态决定了开发者能否高效使用这些算力："><EcoCompare /></S>
      <Div />
      <S id="market" num="05" label="市场与历史" title="市场格局与发展时间线" sub="NVIDIA的统治地位是怎么建立的？挑战者们进展如何："><MarketTimeline /></S>
      <Div />
      <S id="usage" num="06" label="场景适配" title="什么场景用什么加速器" sub="没有一款芯片适合所有场景——根据你的需求匹配最优解："><WhenToUse /></S>
      <Div />
      <S id="decide" num="07" label="选型决策" title="三问帮你选加速器" sub="回答3个问题，获取个性化的加速器推荐："><Decide /></S>
      <Div />
      <GlossarySection />
      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: AI加速器竞争格局</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据来源：各芯片厂商官方规格、分析师报告 · 数据截至2025年初</p>
      </footer>
    </div>
  );
}
