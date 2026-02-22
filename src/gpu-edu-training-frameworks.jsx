import { useState, useEffect, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  PyTorch: { en: "PyTorch", desc: "Meta开发的深度学习框架，动态计算图+Python原生风格，是2025年研究和生产的默认选择。社区最大，生态最丰富。" },
  JAX: { en: "JAX", desc: "Google开发的高性能数值计算框架。函数式编程风格，通过XLA编译器自动优化，在TPU上性能极强。Gemini等大模型用JAX训练。" },
  DeepSpeed: { en: "DeepSpeed", desc: "微软开发的PyTorch训练优化库。核心是ZeRO优化器，通过分片优化器状态/梯度/参数，让有限GPU训练更大模型。几行代码即可接入。" },
  "Megatron-LM": { en: "Megatron-LM", desc: "NVIDIA开发的大模型训练框架，是张量并行(TP)的标杆实现。专为千亿/万亿参数模型设计，是GPT-3/Llama等模型训练的核心基础设施。" },
  FSDP: { en: "Fully Sharded Data Parallel", desc: "PyTorch原生的分片数据并行。FSDP2通过DTensor在张量级别管理分片，功能类似DeepSpeed ZeRO但更好地融入PyTorch生态。" },
  ZeRO: { en: "Zero Redundancy Optimizer", desc: "DeepSpeed的核心技术：消除数据并行中的冗余。ZeRO-1分片优化器状态，ZeRO-2加上梯度分片，ZeRO-3连参数也分片。最多减少8倍显存占用。" },
  XLA: { en: "Accelerated Linear Algebra", desc: "Google的线性代数编译器。把计算图整体编译优化后再执行，不逐行运行Python。JAX和TensorFlow都用XLA，在TPU上效果最好。" },
  "torch.compile": { en: "torch.compile", desc: "PyTorch 2.x的编译加速功能。一行代码把动态图编译成优化内核，通常获得1.5-2倍加速，且不牺牲易用性。" },
  MFU: { en: "Model FLOPs Utilization", desc: "模型算力利用率，衡量GPU实际运算量占理论峰值的比例。好的训练框架MFU能达到50-60%，浪费在通信和等待上的比例越小越好。" },
  "3D并行": { en: "3D Parallelism", desc: "数据并行(DP) + 张量并行(TP) + 流水线并行(PP)的组合，是训练千亿级模型的标配方案。Megatron-LM和DeepSpeed都支持。" },
  "Context Parallelism": { en: "Context Parallelism", desc: "第四维并行：把长序列的注意力计算分配到多个GPU。当上下文窗口到100K+时，激活值显存成为新瓶颈，CP专门解决这个问题。" },
  "Expert Parallelism": { en: "Expert Parallelism", desc: "MoE模型的专用并行策略：不同专家分配到不同GPU，通过All-to-All通信路由token。DeepSeek-V3和Qwen-3 MoE都依赖此技术。" },
  Nanotron: { en: "Nanotron", desc: "Hugging Face开发的轻量级3D并行训练框架，Pythonic API，适合需要快速迭代模型架构的研究者。" },
  "混合精度": { en: "Mixed Precision Training", desc: "训练时用FP16/BF16做前向/反向计算，FP32维护主权重。节省一半显存和带宽，几乎不影响精度。所有主流框架都支持。" },
  "梯度累积": { en: "Gradient Accumulation", desc: "多个小batch的梯度累加后再更新权重，等效于大batch训练但不需要更多显存。是单机训练大模型的常用技巧。" },
  "Checkpoint": { en: "Activation Checkpointing", desc: "前向传播时不保存所有激活值，反向时重新计算。用计算换显存，可节省60-70%激活值显存，但训练速度慢约30%。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(249,115,22,0.5)", color: "#fdba74", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(249,115,22,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#fb923c", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// FRAMEWORK DATA
// ============================================================================
const FW = [
  {
    id: "pytorch", name: "PyTorch + FSDP", org: "Meta / PyTorch Foundation", color: "#ee4c2c", year: "2016/2023",
    role: "基础框架 + 原生分布式", lang: "Python / C++ / CUDA",
    scores: { ease: 92, scale: 70, perf: 75, eco: 98, hw: 85, prod: 85 },
    core: "动态图 + torch.compile + FSDP2(DTensor)",
    pros: ["动态图调试极方便，Python原生风格", "torch.compile一行代码加速1.5-2x", "FSDP2原生分片并行，无需第三方库", "社区和生态最大，HuggingFace/Lightning深度集成", "支持NVIDIA/AMD/Intel/TPU多硬件"],
    cons: ["超大模型(1000B+)需配合Megatron/DeepSpeed", "TP/PP需要额外库（非内置）", "编译模式下部分动态特性受限"],
    bestFor: "研究原型、中小规模训练、需要灵活性的团队",
    arch: [
      { label: "Python API\n(nn.Module / Optimizer)", color: "#ee4c2c" },
      { label: "torch.compile\n(Dynamo + Inductor)", color: "#ff6b35" },
      { label: "FSDP2 / DDP\n(DTensor分片)", color: "#fbbf24" },
      { label: "NCCL / Gloo\n(集合通信)", color: "#34d399" },
      { label: "CUDA / ROCm / XPU\n(多硬件后端)", color: "#60a5fa" },
    ],
  },
  {
    id: "jax", name: "JAX + MaxText", org: "Google", color: "#4285f4", year: 2018,
    role: "高性能函数式框架", lang: "Python / XLA",
    scores: { ease: 50, scale: 95, perf: 95, eco: 55, hw: 60, prod: 70 },
    core: "函数式变换(jit/grad/vmap/pmap) + XLA编译",
    pros: ["XLA整图编译，TPU上性能最强", "函数式风格天然适合并行和编译", "pjit自动分片，声明式并行策略", "Google内部训练Gemini/PaLM的主力", "纯函数无副作用，易于推理和优化"],
    cons: ["学习曲线陡峭，非Python惯用风格", "生态比PyTorch小很多", "调试困难（编译后不能逐行debug）", "NVIDIA GPU上优化不如原生CUDA"],
    bestFor: "TPU训练、追求极致MFU、Google生态用户",
    arch: [
      { label: "函数式API\n(jax.numpy / Flax / Optax)", color: "#4285f4" },
      { label: "变换组合\n(jit + grad + vmap + pmap)", color: "#34a853" },
      { label: "pjit / xmap\n(声明式分片)", color: "#fbbc04" },
      { label: "XLA Compiler\n(HLO → 优化 → 机器码)", color: "#ea4335" },
      { label: "TPU / GPU\n(XLA Runtime)", color: "#60a5fa" },
    ],
  },
  {
    id: "deepspeed", name: "DeepSpeed", org: "Microsoft", color: "#0078d4", year: 2020,
    role: "PyTorch训练加速库", lang: "Python / C++ / CUDA",
    scores: { ease: 78, scale: 90, perf: 88, eco: 75, hw: 70, prod: 80 },
    core: "ZeRO (Stage 1/2/3) + 通信优化 + MoE支持",
    pros: ["ZeRO系列：Stage-3可训练万亿参数", "几行代码接入PyTorch项目", "1-bit Adam/LAMB通信压缩26倍", "ZeRO-Offload将状态卸载到CPU/NVMe", "DeepSpeed-MoE专门优化Expert并行"],
    cons: ["与FSDP2功能重叠，长期趋势不明", "部分高级功能配置复杂", "非NVIDIA GPU支持有限", "社区活跃度低于PyTorch原生"],
    bestFor: "在有限GPU上训练超大模型、MoE训练、微软生态",
    arch: [
      { label: "DeepSpeed Engine\n(包装PyTorch模型)", color: "#0078d4" },
      { label: "ZeRO Optimizer\n(Stage 1/2/3 分片)", color: "#00bcf2" },
      { label: "ZeRO-Offload\n(CPU/NVMe卸载)", color: "#8661c5" },
      { label: "通信优化\n(1-bit Adam / Pipeline)", color: "#34d399" },
      { label: "CUDA Kernels\n(融合算子)", color: "#fbbf24" },
    ],
  },
  {
    id: "megatron", name: "Megatron-LM", org: "NVIDIA", color: "#76b900", year: 2019,
    role: "超大模型训练框架", lang: "Python / CUDA",
    scores: { ease: 30, scale: 98, perf: 98, eco: 45, hw: 40, prod: 75 },
    core: "Tensor/Pipeline/Sequence/Context/Expert 全维度并行",
    pros: ["张量并行(TP)的标杆实现", "Megatron-Core模块化设计", "Context Parallelism支持百万token", "MFU可达50-60%，业界最优", "GPT-3/Llama/Qwen等顶级模型的训练基石"],
    cons: ["学习曲线最陡，代码复杂", "几乎只支持NVIDIA GPU", "模型架构灵活性差（需适配框架）", "不适合中小规模实验"],
    bestFor: "千亿/万亿参数预训练、追求最高MFU",
    arch: [
      { label: "Megatron-Core\n(模块化并行原语)", color: "#76b900" },
      { label: "TP + PP + DP\n(3D并行编排)", color: "#8bc34a" },
      { label: "Context Parallelism\n(长序列分片)", color: "#fbbf24" },
      { label: "Sequence Parallelism\n(激活值分片)", color: "#fb923c" },
      { label: "NVIDIA NCCL\n(高速集合通信)", color: "#34d399" },
    ],
  },
  {
    id: "combo", name: "Megatron + DeepSpeed", org: "NVIDIA + Microsoft", color: "#a78bfa", year: 2021,
    role: "终极组合方案", lang: "Python / C++ / CUDA",
    scores: { ease: 20, scale: 100, perf: 100, eco: 50, hw: 40, prod: 70 },
    core: "Megatron的TP/PP + DeepSpeed的ZeRO/通信优化",
    pros: ["Megatron-Turing NLG 530B的训练方案", "在Megatron基础上用ZeRO减少冗余", "通信优化在低带宽集群提速2-7倍", "DeepSpeed-MoE处理Expert路由", "理论上可训练任意规模的模型"],
    cons: ["配置最复杂，调试最困难", "两套系统的兼容性问题", "几乎只适合大公司/实验室", "学习成本极高"],
    bestFor: "万亿参数MoE、全球最大模型的预训练",
    arch: [
      { label: "模型层定义\n(Megatron-Core)", color: "#76b900" },
      { label: "Megatron TP + PP\n(层内 + 层间并行)", color: "#8bc34a" },
      { label: "DeepSpeed ZeRO\n(优化器/梯度分片)", color: "#0078d4" },
      { label: "DeepSpeed通信\n(1-bit压缩 + Pipeline)", color: "#00bcf2" },
      { label: "NCCL + IB\n(多节点高速互联)", color: "#34d399" },
    ],
  },
];

// ============================================================================
// 1. FRAMEWORK CARDS + DETAIL
// ============================================================================
function FrameworkExplorer() {
  const [sel, setSel] = useState(null);
  const cur = FW.find(f => f.id === sel);

  const dims = [
    { key: "ease", label: "易用性" }, { key: "scale", label: "扩展性" },
    { key: "perf", label: "极致性能" }, { key: "eco", label: "生态丰富度" },
    { key: "hw", label: "硬件灵活性" }, { key: "prod", label: "生产成熟度" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 }}>
        {FW.map(f => (
          <button key={f.id} onClick={() => setSel(sel === f.id ? null : f.id)} style={{
            padding: 12, borderRadius: 10, textAlign: "left", cursor: "pointer", transition: "all 0.25s",
            background: sel === f.id ? `${f.color}12` : "rgba(15,23,42,0.5)",
            border: `1.5px solid ${sel === f.id ? f.color + "55" : "rgba(51,65,85,0.35)"}`,
          }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: f.color, marginBottom: 6 }} />
            <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0" }}>{f.name}</div>
            <div style={{ fontSize: 9, color: "#64748b", marginTop: 1 }}>{f.org}</div>
            <div style={{ fontSize: 9, color: f.color, marginTop: 4 }}>{f.role}</div>
          </button>
        ))}
      </div>

      {/* Detail */}
      {cur ? (
        <div style={{ ...card, borderColor: `${cur.color}30` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: cur.color }} />
            <h3 style={{ fontSize: 18, fontWeight: 700, color: "#e2e8f0", margin: 0 }}>{cur.name}</h3>
            <span style={{ fontSize: 12, color: "#64748b" }}>{cur.org} · {cur.lang}</span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 8 }}>架构层次</div>
              {cur.arch.map((a, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <div style={{ width: 18, fontSize: 10, color: "#475569", textAlign: "center" }}>{i === 0 ? "→" : "↓"}</div>
                  <div style={{ flex: 1, padding: "7px 10px", borderRadius: 5, background: `${a.color}10`, border: `1px solid ${a.color}28`, fontSize: 11, color: a.color, fontWeight: 500, whiteSpace: "pre-line", lineHeight: 1.35 }}>{a.label}</div>
                </div>
              ))}
              <div style={{ marginTop: 12, padding: 10, borderRadius: 6, background: `${cur.color}08`, border: `1px solid ${cur.color}18`, fontSize: 12, color: cur.color }}>
                <strong>核心技术：</strong>{cur.core}
              </div>
            </div>
            <div>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#34d399", marginBottom: 5 }}>✓ 优势</div>
                {cur.pros.map((p, i) => <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5, marginBottom: 2 }}><span style={{ color: "#34d399" }}>·</span> {p}</div>)}
              </div>
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#f87171", marginBottom: 5 }}>✗ 劣势</div>
                {cur.cons.map((c, i) => <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5, marginBottom: 2 }}><span style={{ color: "#f87171" }}>·</span> {c}</div>)}
              </div>
              <div style={{ padding: 8, borderRadius: 6, background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.2)", fontSize: 12, color: "#fbbf24" }}>
                <strong>最佳场景：</strong>{cur.bestFor}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ ...card, textAlign: "center", color: "#475569", padding: 30, fontSize: 13 }}>↑ 点击上方卡片选择框架查看详情</div>
      )}

      {/* Radar bars */}
      <div style={card}>
        <h4 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>{sel ? `${cur.name} 能力评分` : "全框架能力对比"}</h4>
        {dims.map(d => (
          <div key={d.key} style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 3 }}>{d.label}</div>
            {(sel ? [cur] : FW).map(f => (
              <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                <span style={{ width: 80, fontSize: 10, color: f.color, textAlign: "right", flexShrink: 0 }}>{f.name.split("+")[0].split("(")[0].trim()}</span>
                <div style={{ flex: 1, height: 9, background: "#0f172a", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: 3, background: f.color, opacity: 0.5, width: `${f.scores[d.key]}%`, transition: "width 0.5s" }} />
                </div>
                <span style={{ width: 22, fontSize: 9, color: "#64748b", textAlign: "right" }}>{f.scores[d.key]}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 2. PARALLELISM HIERARCHY
// ============================================================================
function ParallelismMap() {
  const [sel, setSel] = useState("dp");
  const dims = {
    dp: { name: "数据并行 (DP)", color: "#60a5fa", fw: "PyTorch DDP / FSDP, DeepSpeed ZeRO", desc: "最基础的并行：每块GPU持有完整模型副本，处理不同数据，同步梯度。FSDP/ZeRO进一步分片减少冗余。", mem: "低", comm: "AllReduce梯度", scale: "数百GPU" },
    tp: { name: "张量并行 (TP)", color: "#34d399", fw: "Megatron-LM（标杆）, Nanotron", desc: "把单层的矩阵乘法拆到多块GPU。每个GEMM被分为t份，需要AllReduce合并。要求NVLink高速互联（节点内）。", mem: "中", comm: "AllReduce激活值(×2/层)", scale: "节点内8GPU" },
    pp: { name: "流水线并行 (PP)", color: "#fbbf24", fw: "Megatron-LM, DeepSpeed Pipeline", desc: "按层把模型分成多个stage，数据像流水线依次经过。microbatch技术减少气泡(idle)。适合跨节点。", mem: "高", comm: "点对点传激活值", scale: "跨节点" },
    sp: { name: "序列并行 (SP)", color: "#a78bfa", fw: "Megatron-LM Sequence Parallel", desc: "把LayerNorm和Dropout等非张量并行的操作也分到多GPU，与TP配合减少激活值冗余。", mem: "中高", comm: "AllGather/ReduceScatter", scale: "与TP一起用" },
    cp: { name: "上下文并行 (CP)", color: "#f472b6", fw: "Megatron-Core, Ring Attention", desc: "把长序列的Attention计算分到多GPU。当上下文100K+时，KV Cache和激活值成为瓶颈。Ring Attention是典型实现。", mem: "极高", comm: "环状传递KV", scale: "百万token" },
    ep: { name: "专家并行 (EP)", color: "#fb923c", fw: "DeepSpeed-MoE, Megatron-Core", desc: "MoE模型专用：不同Expert放不同GPU，token通过All-to-All路由到对应Expert。DeepSeek/Qwen MoE必需。", mem: "高", comm: "All-to-All路由", scale: "MoE模型" },
  };
  const cur = dims[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>并行策略全景图</h3>
      <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 14px", lineHeight: 1.5 }}>
        训练大模型 = 组合多种并行策略。从<Tip t="3D并行">3D并行</Tip>(DP+TP+PP)到5D并行(+SP+EP)，每种都解决不同瓶颈：
      </p>
      <div style={{ display: "flex", gap: 4, marginBottom: 14, flexWrap: "wrap" }}>
        {Object.entries(dims).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "5px 10px", borderRadius: 5, fontSize: 11, cursor: "pointer",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? v.color + "44" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? v.color : "#64748b", fontWeight: sel === k ? 600 : 400,
          }}>{v.name}</button>
        ))}
      </div>
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: cur.color, marginBottom: 8 }}>{cur.name}</div>
        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 10 }}>{cur.desc}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 10 }}>
          {[{ l: "显存压力", v: cur.mem }, { l: "通信模式", v: cur.comm }, { l: "适用规模", v: cur.scale }].map((x, i) => (
            <div key={i} style={{ padding: 8, borderRadius: 6, background: `${cur.color}06`, border: `1px solid ${cur.color}15`, textAlign: "center" }}>
              <div style={{ fontSize: 10, color: "#64748b" }}>{x.l}</div>
              <div style={{ fontSize: 11, color: cur.color, fontWeight: 500, marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: "#64748b" }}><strong style={{ color: cur.color }}>支持框架：</strong>{cur.fw}</div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. WHO TRAINS WHAT
// ============================================================================
function WhoTrainsWhat() {
  const [filter, setFilter] = useState("all");
  const models = [
    { name: "GPT-4 / GPT-4o", org: "OpenAI", color: "#10a37f", fw: "自研（基于Megatron思路）", hw: "H100 ~25000卡", note: "OpenAI在Megatron-LM基础上深度自研训练框架，3D并行+自定义通信优化。", cat: "us" },
    { name: "Claude 3.5/4", org: "Anthropic", color: "#d4a574", fw: "JAX + 自研分布式", hw: "Google TPU + H100", note: "Anthropic早期团队来自Google，继承JAX技术栈。在TPU和NVIDIA GPU上均有训练能力。", cat: "us" },
    { name: "Gemini 2", org: "Google", color: "#4285f4", fw: "JAX + Pathways + MaxText", hw: "TPU v5p/v6 Pod", note: "Google全面使用JAX + Pathways系统训练。Pathways可跨多个TPU Pod调度，MaxText是开源参考实现。", cat: "us" },
    { name: "Grok-3", org: "xAI", color: "#1d9bf0", fw: "JAX + 自研(Colossus集群)", hw: "H100 10万卡(Memphis)", note: "xAI使用JAX训练Grok系列。在全球最大单体GPU集群Colossus上运行，对网络拓扑做了深度优化。", cat: "us" },
    { name: "Llama 3/4", org: "Meta", color: "#0064e0", fw: "PyTorch + FSDP + 自研并行", hw: "H100 ~2.4万卡", note: "Meta是PyTorch的创造者，使用FSDP2 + 自研TP/PP方案。Llama 3论文详述了其训练基础设施。", cat: "us" },
    { name: "Mistral Large", org: "Mistral AI", color: "#ff7000", fw: "Megatron-LM + DeepSpeed", hw: "H100集群", note: "Mistral使用Megatron+DeepSpeed的经典组合训练MoE模型（Mixtral系列）。", cat: "us" },
    { name: "DeepSeek V3/R1", org: "DeepSeek", color: "#4d6bfe", fw: "自研HAI-LLM（基于Megatron思路）", hw: "H800 ~2000卡", note: "DeepSeek使用自研的HAI-LLM框架，FP8原生训练。V3仅用2788K H800 GPU时，成本极低。", cat: "cn" },
    { name: "千问 Qwen-3", org: "阿里云", color: "#ff6a00", fw: "Megatron-Core + PAI(自研)", hw: "H800/A800集群", note: "阿里在Megatron-Core基础上结合自研PAI平台。Qwen-3 MoE需要Expert Parallelism。", cat: "cn" },
    { name: "GLM-4", org: "智谱AI", color: "#3f68e0", fw: "Megatron-LM + DeepSpeed", hw: "H800 + 昇腾910B", note: "智谱使用Megatron+DeepSpeed的组合。同时适配华为昇腾芯片（通过MindSpore框架）。", cat: "cn" },
    { name: "KIMI K2", org: "月之暗面", color: "#6c5ce7", fw: "PyTorch + Megatron + 自研优化", hw: "H800集群", note: "月之暗面使用PyTorch生态，针对长上下文训练（100万token+）做了Context Parallelism深度优化。", cat: "cn" },
    { name: "MiniMax-01", org: "MiniMax", color: "#00d4aa", fw: "自研训练框架", hw: "H800集群", note: "MiniMax使用自研框架训练其MoE架构模型（456B参数），对Expert路由和通信做了深度定制。", cat: "cn" },
    { name: "豆包大模型", org: "字节跳动", color: "#fe2c55", fw: "Megatron-LM + 自研MegaScale", hw: "H800 ~万卡集群", note: "字节在Megatron基础上自研MegaScale系统，论文展示了万卡集群训练的工程优化（容错/通信/调度）。", cat: "cn" },
  ];
  const filtered = models.filter(m => filter === "all" || m.cat === filter);

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>主流大模型训练栈一览</h3>
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[{ id: "all", l: "全部" }, { id: "us", l: "海外厂商" }, { id: "cn", l: "中国厂商" }].map(c => (
          <button key={c.id} onClick={() => setFilter(c.id)} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 11, cursor: "pointer",
            background: filter === c.id ? "rgba(249,115,22,0.1)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${filter === c.id ? "rgba(249,115,22,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: filter === c.id ? "#fb923c" : "#64748b",
          }}>{c.l}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {filtered.map(m => (
          <div key={m.name} style={{ padding: 14, borderRadius: 8, background: "rgba(15,23,42,0.5)", border: `1px solid ${m.color}20` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: m.color }} />
              <span style={{ fontSize: 14, fontWeight: 700, color: "#e2e8f0" }}>{m.name}</span>
              <span style={{ fontSize: 10, color: m.color }}>{m.org}</span>
            </div>
            <div style={{ fontSize: 11, color: "#93c5fd", fontWeight: 500, marginBottom: 3 }}>{m.fw}</div>
            <div style={{ fontSize: 10, color: "#64748b", marginBottom: 6 }}>硬件: {m.hw}</div>
            <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{m.note}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, padding: 10, borderRadius: 6, background: "rgba(251,191,36,0.05)", border: "1px solid rgba(251,191,36,0.15)", fontSize: 11, color: "#fbbf24", lineHeight: 1.5 }}>
        ⚠ 信息来源于技术论文、博客和招聘信息。大厂实际训练栈远比上表复杂，且持续演进。
      </div>
    </div>
  );
}

// ============================================================================
// 4. DECISION GUIDE
// ============================================================================
function DecisionGuide() {
  const [ans, setAns] = useState({});
  const qs = [
    { id: "size", q: "模型多大？", opts: [{ l: "< 10B", v: "small" }, { l: "10B - 100B", v: "mid" }, { l: "100B+", v: "huge" }] },
    { id: "hw", q: "GPU 情况？", opts: [{ l: "1-8卡(单机)", v: "single" }, { l: "多机 NVIDIA", v: "multi" }, { l: "TPU", v: "tpu" }] },
    { id: "goal", q: "最看重？", opts: [{ l: "快速实验", v: "fast" }, { l: "训练效率(MFU)", v: "mfu" }, { l: "省显存", v: "mem" }] },
  ];
  const getRec = () => {
    const { size, hw, goal } = ans;
    if (!size || !hw || !goal) return null;
    if (hw === "tpu") return { fw: "JAX + MaxText", reason: "TPU上JAX的XLA编译性能最强。Google自己用JAX训练Gemini，MaxText提供了开源参考实现。" };
    if (size === "small" && goal === "fast") return { fw: "PyTorch + HuggingFace Accelerate", reason: "小模型快速实验首选PyTorch原生生态。HuggingFace Accelerate几行代码搞定多卡训练，配合torch.compile还能加速1.5x。" };
    if (size === "small") return { fw: "PyTorch + FSDP2", reason: "10B以下模型用FSDP2就足够了。原生PyTorch生态，无需引入第三方库。" };
    if (size === "mid" && goal === "mem") return { fw: "DeepSpeed ZeRO-3 + Offload", reason: "ZeRO-3分片一切 + Offload把状态卸载到CPU，在有限GPU上训练更大模型。几行代码接入。" };
    if (size === "mid") return { fw: "PyTorch FSDP2 或 DeepSpeed ZeRO-2", reason: "10B-100B两者都能胜任。FSDP2更原生，DeepSpeed配置更灵活。有Megatron经验可用Megatron的TP加速。" };
    if (size === "huge" && goal === "mfu") return { fw: "Megatron-LM（或 + DeepSpeed）", reason: "千亿级模型追求MFU必须用Megatron的TP/PP。可叠加DeepSpeed ZeRO进一步优化。这是GPT/Llama级别模型的工业标准。" };
    if (size === "huge") return { fw: "Megatron-LM + DeepSpeed ZeRO", reason: "100B+模型需要全套3D并行。Megatron提供TP/PP，DeepSpeed提供ZeRO内存优化和通信压缩，是最强组合。" };
    return { fw: "PyTorch + FSDP2", reason: "不确定时选PyTorch生态准没错。" };
  };
  const rec = getRec();

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>训练框架选型指南</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {qs.map(q => (
          <div key={q.id}>
            <div style={{ fontSize: 13, color: "#cbd5e1", fontWeight: 500, marginBottom: 5 }}>{q.q}</div>
            <div style={{ display: "flex", gap: 6 }}>
              {q.opts.map(o => (
                <button key={o.v} onClick={() => setAns(p => ({ ...p, [q.id]: o.v }))} style={{
                  padding: "6px 14px", borderRadius: 6, fontSize: 12, cursor: "pointer",
                  background: ans[q.id] === o.v ? "rgba(249,115,22,0.12)" : "rgba(30,41,59,0.4)",
                  border: `1px solid ${ans[q.id] === o.v ? "rgba(249,115,22,0.5)" : "rgba(51,65,85,0.3)"}`,
                  color: ans[q.id] === o.v ? "#fb923c" : "#64748b", fontWeight: ans[q.id] === o.v ? 600 : 400,
                }}>{o.l}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {rec && (
        <div style={{ marginTop: 16, padding: 14, borderRadius: 8, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.25)" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#34d399", marginBottom: 4 }}>推荐：{rec.fw}</div>
          <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6 }}>{rec.reason}</div>
        </div>
      )}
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
          <span style={{ color: "#fb923c", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>训练框架</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["frameworks", "框架对比"], ["parallel", "并行策略"], ["whouses", "谁在用"], ["decision", "选型指南"], ["glossary", "术语表"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 12, cursor: "pointer" }}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

function Hero({ go }) {
  return (
    <section style={{ position: "relative", minHeight: "68vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(rgba(249,115,22,0.15) 1px, transparent 1px)", backgroundSize: "30px 30px" }} />
      <div style={{ position: "absolute", top: "20%", right: "15%", width: 340, height: 340, background: "rgba(249,115,22,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "25%", left: "18%", width: 280, height: 280, background: "rgba(238,76,44,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(249,115,22,0.3)", background: "rgba(249,115,22,0.05)", color: "#fdba74", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#fb923c", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 训练框架
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #ee4c2c, #fb923c, #fbbf24)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI 训练框架</span><br />
          <span style={{ color: "#e2e8f0" }}>深度对比指南</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 600, margin: "0 auto 36px", lineHeight: 1.7 }}>
          <Tip t="PyTorch">PyTorch</Tip> vs <Tip t="JAX">JAX</Tip> vs <Tip t="DeepSpeed">DeepSpeed</Tip> vs <Tip t="Megatron-LM">Megatron-LM</Tip>——
          从单卡实验到万卡集群，全面理解大模型训练的框架选择和并行策略。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "框架对比", id: "frameworks", i: "⚡" }, { l: "并行策略", id: "parallel", i: "🔗" }, { l: "选型指南", id: "decision", i: "🧭" }].map(x => (
            <button key={x.id} onClick={() => go(x.id)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 18px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.6)", color: "#cbd5e1", fontSize: 14, cursor: "pointer" }}>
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 训练框架</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#fdba74", fontWeight: 600, fontSize: 14 }}>{k}</span>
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

  return (
    <div style={{ minHeight: "100vh", background: "#020617", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <Nav go={go} />
      <Hero go={go} />
      <Div />

      <section id="frameworks" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 框架概览</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>五大训练方案对比</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从PyTorch单机实验到Megatron+DeepSpeed万卡预训练，每种方案覆盖不同规模和场景：
        </p>
        <FrameworkExplorer />
      </section>

      <Div />

      <section id="parallel" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 并行策略</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>从3D到5D：并行的所有维度</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          大模型训练的本质是把计算、数据、模型参数合理分配到成千上万块GPU上。六种并行策略各解决一个瓶颈：
        </p>
        <ParallelismMap />
      </section>

      <Div />

      <section id="whouses" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 实战案例</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>主流大模型都用什么训练？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从GPT-4到DeepSeek V3，12个顶级大模型的训练框架和硬件规模：
        </p>
        <WhoTrainsWhat />
      </section>

      <Div />

      <section id="decision" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>04 · 选型指南</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>选哪个？三问定框架</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          根据模型规模、GPU情况和优先级，获取个性化推荐：
        </p>
        <DecisionGuide />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: AI训练框架对比</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>框架迭代快，PyTorch FSDP2 vs DeepSpeed ZeRO 的竞争仍在进行中</p>
      </footer>
    </div>
  );
}
