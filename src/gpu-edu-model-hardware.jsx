import { useState, useEffect, useCallback } from "react";

// ============================================================================
// Module 11: 模型-硬件协同优化
// Theme: 翡翠绿 #10b981
// ============================================================================

const G = {
  Dense: { en: "Dense Model", desc: "稠密模型：每次推理都激活全部参数。GPT-4(传闻1.8T)、LLaMA-70B都是Dense架构。优点是简单可预测，缺点是算力需求随参数量线性增长。" },
  MoE: { en: "Mixture of Experts", desc: "混合专家模型：将FFN层拆分为多个「专家」，每个Token只激活少数专家(如8选2)。Mixtral 8x22B总参数141B但每Token只用39B，算力需求大幅降低，但显存需装下全部参数。" },
  SSM: { en: "State Space Model", desc: "状态空间模型：用线性递推代替Attention的序列建模方法。Mamba是代表，推理复杂度O(L)而非O(L²)，长序列效率远超Transformer，但训练并行性受限。" },
  Transformer: { en: "Transformer Architecture", desc: "2017年提出的注意力架构，是当前LLM的主流基础。Self-Attention的O(L²)复杂度在长序列时成为瓶颈，但其并行训练效率和表达能力仍无可替代。" },
  "Scaling Law": { en: "Neural Scaling Law", desc: "神经网络缩放定律：模型性能(Loss)与参数量(N)、数据量(D)、算力(C)呈幂律关系。Chinchilla定律指出最优训练应满足D≈20N(数据量=20×参数量)。" },
  "KV Cache": { en: "Key-Value Cache", desc: "推理时缓存已生成Token的Key/Value向量，避免重复计算。LLaMA-70B在4K上下文时KV Cache约10GB，128K时可达320GB+，是长上下文推理的核心瓶颈。" },
  FLOPS: { en: "Floating Point Operations Per Second", desc: "每秒浮点运算次数，衡量算力的基本单位。H100 FP8峰值3.96 PFLOPS。训练一个70B模型约需1e24 FLOPS(约1000张H100跑2周)。" },
  MFU: { en: "Model FLOPS Utilization", desc: "模型算力利用率：实际达到的FLOPS占硬件峰值的比例。优秀的训练框架MFU可达40-60%，差的可能低于20%。MFU是衡量硬件利用效率的关键指标。" },
  "蒸馏": { en: "Knowledge Distillation", desc: "用大模型(Teacher)的输出来训练小模型(Student)。DeepSeek-R1-Distill就是把R1的推理能力蒸馏到更小的模型。蒸馏后的小模型推理成本大幅降低。" },
  "剪枝": { en: "Pruning", desc: "移除模型中不重要的权重或结构。非结构化剪枝(零散权重)难以获得实际加速，结构化剪枝(整个头/层/通道)可以直接减少计算量和显存。" },
  "量化": { en: "Quantization", desc: "将权重/激活从高精度(FP32/FP16)转为低精度(INT8/INT4)。GPTQ/AWQ等方法可在几乎不损失质量的前提下将模型体积缩小2-4倍，推理速度提升1.5-3倍。" },
  GQA: { en: "Grouped Query Attention", desc: "分组查询注意力：多个Query头共享一组Key/Value头。LLaMA-2/3采用GQA，KV Cache缩小到MHA的1/4-1/8，是长上下文推理的关键优化。" },
  MHA: { en: "Multi-Head Attention", desc: "多头注意力：标准Transformer注意力机制，每个头独立的Q/K/V。KV Cache随头数线性增长，在长上下文时显存开销巨大。" },
  MQA: { en: "Multi-Query Attention", desc: "多查询注意力：所有Query头共享同一组K/V。KV Cache最小但质量略有损失。Falcon/PaLM-2采用。" },
  MLA: { en: "Multi-Head Latent Attention", desc: "DeepSeek-V2提出的注意力变体：将KV压缩到低维潜空间再缓存。KV Cache仅为MHA的5-13%，是目前最极端的KV压缩方案。" },
  "FlashAttention": { en: "Flash Attention", desc: "Tri Dao提出的高效Attention算法：通过分块计算(tiling)和核融合(kernel fusion)避免O(L²)的中间矩阵具体化，训练速度提升2-4x，支持更长上下文。" },
  "RingAttention": { en: "Ring Attention", desc: "将长序列分片到多个GPU上，每个GPU只计算局部Attention再环形传递KV。理论上可以将上下文长度扩展到百万级Token。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(16,185,129,0.5)", color: "#6ee7b7", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(16,185,129,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#10b981", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. ARCHITECTURE COMPARISON — Dense vs MoE vs SSM
// ============================================================================
function ArchCompare() {
  const [sel, setSel] = useState(0);
  const archs = [
    { id: "dense", n: "Dense Transformer", ic: "🧱", c: "#3b82f6", tag: "全量激活 · 简单可靠",
      analogy: "像一支全员上场的篮球队——所有球员每次都参与进攻和防守。体力消耗最大，但配合最默契。",
      models: "GPT-4, LLaMA-3 70B/405B, Qwen-2.5 72B, Claude",
      hw_need: { compute: 5, memory: 4, bandwidth: 4, interconnect: 3 },
      hw_detail: "算力需求与参数量线性正比。70B模型FP16推理需约140GB显存(纯权重)。训练405B级别需数千张H100。",
      hw_bottleneck: "训练瓶颈：算力(Compute Bound)。推理瓶颈：显存带宽(Memory Bandwidth Bound)——Auto-regressive解码每Token都要读全部权重。",
      hw_tip: "选择高算力GPU(H100/B200)。推理时优先选高带宽(HBM3E 8TB/s)。模型越大对NVLink互联要求越高。",
      train_flops: "~6ND (N=参数量, D=Token数)",
      infer_mem: "~2N bytes (FP16) 仅权重",
    },
    { id: "moe", n: "Mixture of Experts", ic: "🎭", c: "#f59e0b", tag: "稀疏激活 · 效率革命",
      analogy: "像一个大型医院的专科体系——患者只看对口的2个专科医生，不用挂遍全院。医院总人数很多，但每次看诊只用少数人。",
      models: "Mixtral 8x22B, DeepSeek-V3 (671B→37B), Grok-1, Switch Transformer",
      hw_need: { compute: 3, memory: 5, bandwidth: 5, interconnect: 5 },
      hw_detail: "算力需求低(只激活部分专家)，但显存需装下全部专家参数。DeepSeek-V3总671B参数需>1.3TB显存(FP16)，即使每Token只用37B。",
      hw_bottleneck: "训练瓶颈：All-to-All通信——Token需要被路由到不同GPU上的专家，对互联带宽要求极高。推理瓶颈：显存容量——必须装下所有专家。",
      hw_tip: "需要大显存(MI300X 192GB有优势)和高速互联(NVLink/ICI)。Expert Parallelism对网络拓扑敏感。推理时可用Expert Offloading减少显存。",
      train_flops: "~6nD (n=激活参数量 << N总参数)",
      infer_mem: "~2N bytes 全部专家 (激活仅~2n)",
    },
    { id: "ssm", n: "State Space Model", ic: "🌊", c: "#8b5cf6", tag: "线性递推 · 长序列之王",
      analogy: "像流水线工厂——每个工位只看上一个工位传来的半成品(状态)加工后传给下一个，不需要回头看整条产线。效率极高但无法随意跳回查看之前的步骤。",
      models: "Mamba-2, Jamba (SSM+Attention混合), Zamba, RWKV",
      hw_need: { compute: 3, memory: 2, bandwidth: 3, interconnect: 2 },
      hw_detail: "推理复杂度O(L)而非O(L²)，长序列优势巨大——百万Token序列下推理速度可达Transformer的10-100倍。无KV Cache，显存占用极低。",
      hw_bottleneck: "训练瓶颈：递推操作难以并行(需要特殊的并行扫描算法)，GPU利用率(MFU)通常低于Transformer。硬件厂商的算子库对SSM支持不足。",
      hw_tip: "训练对GPU算力要求不高但需要专用Kernel(如Mamba的selective scan CUDA kernel)。推理非常轻量，端侧/小型GPU即可。混合架构(Jamba)正在成为主流。",
      train_flops: "~6ND (类似Dense但常数更小)",
      infer_mem: "~2N + O(d·L) 状态 (远小于KV Cache)",
    },
  ];
  const a = archs[sel];
  const dimNames = { compute: "算力需求", memory: "显存需求", bandwidth: "带宽需求", interconnect: "互联需求" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Intro */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>🎓 模型架构如何影响硬件选择？</h3>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: 0 }}>
          不同的模型架构对硬件的"胃口"完全不同。<Tip t="Dense">Dense</Tip>模型吃算力，<Tip t="MoE">MoE</Tip>模型吃显存和互联带宽，<Tip t="SSM">SSM</Tip>模型对硬件最友好但软件支持最弱。理解这些差异，才能为你的模型选对硬件、为你的硬件选对模型。
        </p>
      </div>
      {/* Tabs */}
      <div style={{ display: "flex", gap: 6 }}>
        {archs.map((ar, i) => (
          <button key={ar.id} onClick={() => setSel(i)} style={{ flex: 1, padding: "10px 14px", borderRadius: 8, border: i === sel ? `1.5px solid ${ar.c}` : "1px solid rgba(51,65,85,0.4)", background: i === sel ? `${ar.c}0D` : "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "center" }}>
            <div style={{ fontSize: 20 }}>{ar.ic}</div>
            <div style={{ fontSize: 13, color: i === sel ? ar.c : "#64748b", fontWeight: 700 }}>{ar.n}</div>
            <div style={{ fontSize: 10, color: "#475569" }}>{ar.tag}</div>
          </button>
        ))}
      </div>
      {/* Detail */}
      <div style={{ ...card, border: `1px solid ${a.c}33` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 28 }}>{a.ic}</span>
          <div>
            <div style={{ fontSize: 20, color: "#e2e8f0", fontWeight: 800 }}>{a.n}</div>
            <span style={{ fontSize: 11, color: a.c, fontWeight: 700, background: `${a.c}18`, padding: "2px 8px", borderRadius: 10 }}>{a.tag}</span>
          </div>
        </div>
        {/* Analogy */}
        <div style={{ background: `${a.c}08`, borderRadius: 8, padding: "10px 14px", margin: "12px 0", border: `1px dashed ${a.c}33` }}>
          <div style={{ fontSize: 10, color: a.c, fontWeight: 700, marginBottom: 4 }}>💡 通俗理解</div>
          <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.7 }}>{a.analogy}</div>
        </div>
        <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12 }}><strong style={{ color: "#e2e8f0" }}>代表模型：</strong>{a.models}</div>
        {/* HW demand radar (bar style) */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14 }}>
          {Object.entries(a.hw_need).map(([k, v]) => (
            <div key={k} style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: "#94a3b8" }}>{dimNames[k]}</span>
                <span style={{ fontSize: 11, color: a.c, fontWeight: 700 }}>{v}/5</span>
              </div>
              <div style={{ display: "flex", gap: 3 }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} style={{ flex: 1, height: 6, borderRadius: 2, background: i < v ? a.c : "#1e293b", transition: "all 0.3s" }} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.8, margin: "0 0 10px" }}>{a.hw_detail}</p>
        {/* Bottleneck + Tip */}
        {[{ l: "⚠️ 硬件瓶颈", v: a.hw_bottleneck, bc: "#ef4444" }, { l: "✅ 硬件选型建议", v: a.hw_tip, bc: "#22c55e" }].map(x => (
          <div key={x.l} style={{ background: `${x.bc}06`, borderLeft: `3px solid ${x.bc}`, borderRadius: "0 8px 8px 0", padding: "10px 14px", marginBottom: 8 }}>
            <div style={{ fontSize: 10, color: x.bc, fontWeight: 700, marginBottom: 4 }}>{x.l}</div>
            <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7 }}>{x.v}</div>
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={{ background: `${a.c}06`, borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: a.c, fontWeight: 600 }}>训练算力估算</div>
            <div style={{ fontSize: 12, color: "#e2e8f0", marginTop: 2, fontFamily: "monospace" }}>{a.train_flops}</div>
          </div>
          <div style={{ background: `${a.c}06`, borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: a.c, fontWeight: 600 }}>推理显存估算</div>
            <div style={{ fontSize: 12, color: "#e2e8f0", marginTop: 2, fontFamily: "monospace" }}>{a.infer_mem}</div>
          </div>
        </div>
      </div>
      {/* Quick comparison */}
      <div style={card}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>⚖️ 三种架构一句话对比</h3>
        {archs.map(ar => (
          <div key={ar.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid rgba(51,65,85,0.2)" }}>
            <span style={{ fontSize: 18 }}>{ar.ic}</span>
            <span style={{ fontSize: 12, color: ar.c, fontWeight: 700, minWidth: 80 }}>{ar.id === "dense" ? "Dense" : ar.id === "moe" ? "MoE" : "SSM"}</span>
            <span style={{ fontSize: 12, color: "#94a3b8", flex: 1 }}>{ar.id === "dense" ? "吃算力——参数越多算越慢，但最可靠最通用" : ar.id === "moe" ? "吃显存和互联——参数多但算得少，推理性价比高" : "最省资源——长序列之王，但生态和训练支持弱"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 2. SCALING LAW — 缩放定律与硬件规划
// ============================================================================
function ScalingLaw() {
  const [selLaw, setSelLaw] = useState(0);
  const laws = [
    { n: "Kaplan Scaling (OpenAI 2020)", c: "#3b82f6", formula: "L ∝ N^{-0.076} · D^{-0.095} · C^{-0.050}", key: "大模型+少数据", insight: "最早的系统性Scaling Law研究。结论：应优先增大模型参数量(N)，而非数据量(D)。这导致了GPT-3(175B参数，仅300B Token)的出现——巨大模型+较少数据。" },
    { n: "Chinchilla (DeepMind 2022)", c: "#10b981", formula: "最优：D ≈ 20 × N", key: "算力最优分配", insight: "颠覆性发现：Kaplan定律高估了模型大小的重要性。给定算力预算C，最优策略是让数据量D≈20倍于参数量N。这意味着LLaMA-70B应该用约1.4T Token训练(而非GPT-3风格的少数据)。" },
    { n: "Inference Scaling (2024-25)", c: "#f59e0b", formula: "推理时计算越多 → 质量越好", key: "测试时计算", insight: "新方向：不只在训练时Scaling，推理时也可以通过更多计算(Chain-of-Thought、多次采样、搜索)来提升质量。DeepSeek-R1和o1/o3体现了这一范式——用推理算力换质量。" },
  ];
  const law = laws[selLaw];
  // Hardware planning calculator
  const [params, setParams] = useState(70); // billions
  const tokens = params * 20; // Chinchilla optimal
  const flops = 6 * params * 1e9 * tokens * 1e9; // 6ND
  const h100Days = flops / (3.96e15 * 0.4 * 86400); // MFU=40%
  const gpuWeeks = Math.ceil(h100Days / 7);
  const cost1k = gpuWeeks * 1000 * 2; // ~$2/GPU-hour
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Intro */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>🎓 什么是Scaling Law？</h3>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: 0 }}>
          <Tip t="Scaling Law">Scaling Law</Tip>揭示了一个惊人的规律：模型的能力(Loss)与参数量(N)、数据量(D)、算力(C)之间存在可预测的幂律关系。这意味着——<strong style={{ color: "#6ee7b7" }}>在训练开始之前，我们就能估算需要多少GPU、多少数据、多少钱</strong>。
        </p>
      </div>
      {/* Law tabs */}
      <div style={{ display: "flex", gap: 6 }}>
        {laws.map((l, i) => (
          <button key={l.n} onClick={() => setSelLaw(i)} style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: i === selLaw ? `1.5px solid ${l.c}` : "1px solid rgba(51,65,85,0.4)", background: i === selLaw ? `${l.c}0D` : "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "center" }}>
            <div style={{ fontSize: 11, color: i === selLaw ? l.c : "#64748b", fontWeight: 700 }}>{l.n.split("(")[0].trim()}</div>
            <div style={{ fontSize: 10, color: "#475569" }}>{l.key}</div>
          </button>
        ))}
      </div>
      <div style={{ ...card, border: `1px solid ${law.c}33` }}>
        <div style={{ fontSize: 16, color: "#e2e8f0", fontWeight: 700, marginBottom: 6 }}>{law.n}</div>
        <div style={{ background: `${law.c}08`, borderRadius: 6, padding: "8px 14px", marginBottom: 12, fontFamily: "monospace", fontSize: 14, color: law.c }}>{law.formula}</div>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: 0 }}>{law.insight}</p>
      </div>
      {/* Hardware planning calculator */}
      <div style={card}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>🧮 训练算力估算器 (基于Chinchilla最优)</h3>
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>模型参数量</span>
            <span style={{ fontSize: 14, color: "#6ee7b7", fontWeight: 800 }}>{params}B</span>
          </div>
          <input type="range" min={1} max={1000} value={params} onChange={e => setParams(+e.target.value)} style={{ width: "100%", accentColor: "#10b981" }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569" }}>
            <span>1B</span><span>100B</span><span>500B</span><span>1T</span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
          {[
            { l: "最优Token数 (D≈20N)", v: tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}T` : `${tokens}B`, e: "📚" },
            { l: "总FLOPS (≈6ND)", v: flops >= 1e24 ? `${(flops / 1e24).toFixed(1)}e24` : `${(flops / 1e21).toFixed(0)}e21`, e: "🔢" },
            { l: "H100 GPU·周 (MFU 40%)", v: gpuWeeks >= 1000 ? `${(gpuWeeks / 1000).toFixed(1)}K` : `${gpuWeeks}`, e: "⏱️" },
          ].map(x => (
            <div key={x.l} style={{ background: "rgba(16,185,129,0.04)", borderRadius: 8, padding: 12, textAlign: "center" }}>
              <div style={{ fontSize: 18 }}>{x.e}</div>
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>{x.l}</div>
              <div style={{ fontSize: 16, color: "#6ee7b7", fontWeight: 800, marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={{ background: "rgba(16,185,129,0.04)", borderRadius: 8, padding: 10, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#64748b" }}>1000张H100训练时间</div>
            <div style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{(h100Days / 1000).toFixed(1)} 天</div>
          </div>
          <div style={{ background: "rgba(245,158,11,0.04)", borderRadius: 8, padding: 10, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#64748b" }}>估算云成本 (1K GPU)</div>
            <div style={{ fontSize: 14, color: "#fcd34d", fontWeight: 700 }}>${cost1k >= 1e6 ? `${(cost1k / 1e6).toFixed(1)}M` : `${(cost1k / 1e3).toFixed(0)}K`}</div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: "#475569", marginTop: 8 }}>⚠️ 简化估算，实际成本受MFU、通信开销、冗余训练等因素影响。基于H100 FP8 3.96 PFLOPS、MFU 40%、$2/GPU·hr。</div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. COMPRESSION — 蒸馏/剪枝/量化 对硬件的影响
// ============================================================================
function Compression() {
  const [sel, setSel] = useState(0);
  const methods = [
    { id: "quant", n: "量化 Quantization", ic: "📏", c: "#f59e0b", tag: "最常用 · 效果最直接",
      what: "将权重和/或激活值从高精度(FP16/BF16)转为低精度(INT8/INT4/FP8)。",
      analogy: "把高清照片压缩成JPG——文件小很多但看起来差不多，只有仔细放大才能看到差异。",
      hw_impact: [
        { dim: "显存", before: "FP16: 2×N bytes", after: "INT4: 0.5×N bytes", save: "4x 减少", c: "#22c55e" },
        { dim: "推理速度", before: "FP16 基线", after: "INT4 快1.5-3x", save: "1.5-3x 加速", c: "#22c55e" },
        { dim: "训练成本", before: "无需(推理时量化)", after: "量化感知训练可选", save: "通常0", c: "#64748b" },
      ],
      tools: "GPTQ, AWQ, SmoothQuant, FP8(H100原生), bitsandbytes",
      hw_need: "INT8: 大部分GPU支持。INT4/FP8: 需H100+或MI300X。NVIDIA Tensor Core对INT8/FP8有硬件加速。",
      best_for: "推理部署——几乎所有LLM部署都会用到量化。70B INT4 ≈ 35GB，单张H100即可。",
    },
    { id: "distill", n: "知识蒸馏 Distillation", ic: "🧪", c: "#8b5cf6", tag: "训练小模型 · 质量保证",
      what: "用大模型(Teacher)的输出/行为来监督训练一个小模型(Student)，使小模型获得接近大模型的能力。",
      analogy: "老教授(大模型)给实习生(小模型)做一对一辅导——实习生学到了教授的思维方式，虽然知识面没教授广，但在特定领域可以独当一面。",
      hw_impact: [
        { dim: "推理显存", before: "Teacher 405B: ~810GB", after: "Student 8B: ~16GB", save: "50x 减少", c: "#22c55e" },
        { dim: "推理算力", before: "405B: 50x 算力", after: "8B: 基线", save: "50x 减少", c: "#22c55e" },
        { dim: "蒸馏训练", before: "需运行Teacher推理", after: "成本=Teacher推理+Student训练", save: "额外成本", c: "#ef4444" },
      ],
      tools: "DeepSeek-R1-Distill, Orca, Alpaca, 开源蒸馏方法",
      hw_need: "蒸馏训练时需同时运行Teacher和Student。405B Teacher需多卡推理，训练算力需求中等。",
      best_for: "将大模型的特定能力迁移到部署友好的小模型。DeepSeek-R1 → R1-Distill-7B是典型案例。",
    },
    { id: "prune", n: "模型剪枝 Pruning", ic: "✂️", c: "#ef4444", tag: "移除冗余 · 实际加速难",
      what: "识别并移除模型中不重要的权重、注意力头或整个层，减少模型体积和计算量。",
      analogy: "给大树修枝——剪掉不结果的枝条让树更高效。但如果剪错了主枝，树可能就废了。",
      hw_impact: [
        { dim: "非结构化", before: "模型体积不变", after: "稀疏矩阵，实际加速有限", save: "理论可达50%+", c: "#f59e0b" },
        { dim: "结构化", before: "完整模型", after: "整层/头移除，实际加速", save: "20-40% 加速", c: "#22c55e" },
        { dim: "硬件依赖", before: "通用", after: "需要稀疏硬件支持", save: "N:M稀疏需Ampere+", c: "#64748b" },
      ],
      tools: "SparseGPT, Wanda, LLM-Pruner, NVIDIA 2:4 Sparsity",
      hw_need: "非结构化稀疏需要GPU的稀疏Tensor Core(H100的2:4稀疏可达2x加速)。结构化剪枝对硬件无特殊要求。",
      best_for: "结构化剪枝适合需要实际加速的场景。非结构化剪枝通常需与量化结合使用。",
    },
  ];
  const m = methods[sel];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", gap: 6 }}>
        {methods.map((me, i) => (
          <button key={me.id} onClick={() => setSel(i)} style={{ flex: 1, padding: "10px 14px", borderRadius: 8, border: i === sel ? `1.5px solid ${me.c}` : "1px solid rgba(51,65,85,0.4)", background: i === sel ? `${me.c}0D` : "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "center" }}>
            <div style={{ fontSize: 20 }}>{me.ic}</div>
            <div style={{ fontSize: 12, color: i === sel ? me.c : "#64748b", fontWeight: 700 }}>{me.n.split(" ")[0]}</div>
          </button>
        ))}
      </div>
      <div style={{ ...card, border: `1px solid ${m.c}33` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 24 }}>{m.ic}</span>
          <div>
            <div style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 800 }}>{m.n}</div>
            <span style={{ fontSize: 11, color: m.c, fontWeight: 700, background: `${m.c}18`, padding: "2px 8px", borderRadius: 10 }}>{m.tag}</span>
          </div>
        </div>
        <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: "10px 0" }}>{m.what}</p>
        <div style={{ background: `${m.c}08`, borderRadius: 8, padding: "10px 14px", marginBottom: 14, border: `1px dashed ${m.c}33` }}>
          <div style={{ fontSize: 10, color: m.c, fontWeight: 700, marginBottom: 4 }}>💡 通俗理解</div>
          <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.7 }}>{m.analogy}</div>
        </div>
        {/* HW impact table */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: "#10b981", fontWeight: 700, marginBottom: 8 }}>📊 对硬件的影响</div>
          {m.hw_impact.map(h => (
            <div key={h.dim} style={{ display: "grid", gridTemplateColumns: "80px 1fr 1fr 120px", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid rgba(51,65,85,0.2)", fontSize: 12 }}>
              <span style={{ color: "#e2e8f0", fontWeight: 600 }}>{h.dim}</span>
              <span style={{ color: "#64748b" }}>{h.before}</span>
              <span style={{ color: "#94a3b8" }}>→ {h.after}</span>
              <span style={{ color: h.c, fontWeight: 700, textAlign: "right" }}>{h.save}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
          <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#10b981", fontWeight: 600 }}>🔧 常用工具</div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{m.tools}</div>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#10b981", fontWeight: 600 }}>💻 硬件要求</div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{m.hw_need}</div>
          </div>
        </div>
        <div style={{ background: "rgba(16,185,129,0.06)", borderLeft: "3px solid #10b981", borderRadius: "0 8px 8px 0", padding: "10px 14px" }}>
          <div style={{ fontSize: 10, color: "#10b981", fontWeight: 700, marginBottom: 4 }}>🎯 最适合的场景</div>
          <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7 }}>{m.best_for}</div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. LONG CONTEXT — 长上下文的硬件挑战
// ============================================================================
function LongContext() {
  const [ctxLen, setCtxLen] = useState(4096);
  // KV Cache estimation for LLaMA-70B style (80 layers, 64 heads, 128 dim, GQA 8 KV heads)
  const kvHeads = 8, layers = 80, headDim = 128, batchSize = 1;
  const kvPerToken = 2 * layers * kvHeads * headDim * 2; // 2(K+V) * layers * kv_heads * dim * 2bytes(FP16)
  const kvTotalGB = (kvPerToken * ctxLen) / 1e9;
  const attnFlopsPerToken = 2 * layers * 64 * ctxLen * headDim; // simplified

  const solutions = [
    { n: "GQA / MQA / MLA", ic: "🔑", c: "#3b82f6", d: "减少KV头数来压缩KV Cache。GQA(LLaMA-3)用8个KV头代替64个MHA头，缓存缩小8x。MLA(DeepSeek-V2)更极端，缩小到MHA的5%。", save: "KV Cache缩小 4-20x", hw: "纯算法优化，无额外硬件需求" },
    { n: "FlashAttention", ic: "⚡", c: "#f59e0b", d: "通过IO-aware的分块计算，避免将O(L²)的注意力矩阵写入HBM。训练速度提升2-4x，推理显存大幅降低。", save: "显存从O(L²)降为O(L)", hw: "需要GPU(CUDA Kernel)，已移植到ROCm" },
    { n: "RingAttention", ic: "💫", c: "#8b5cf6", d: "将长序列切分到多张GPU上，每张GPU处理序列的一部分，KV在GPU间环形传递。", save: "上下文长度可线性扩展到百万级", hw: "需要高速GPU互联(NVLink)，通信开销正比于GPU数" },
    { n: "KV Cache量化", ic: "📏", c: "#ef4444", d: "将KV Cache从FP16量化为INT8/INT4。KV对量化比权重更敏感，需要逐Token或逐通道量化。", save: "KV Cache缩小 2-4x", hw: "INT8 KV需GPU dequant支持" },
    { n: "PagedAttention (vLLM)", ic: "📄", c: "#10b981", d: "借鉴操作系统的虚拟内存分页机制，将KV Cache拆成固定大小的Page，消除碎片化。", save: "显存利用率提升至接近100%", hw: "纯软件优化，所有GPU适用" },
    { n: "Sliding Window / Sparse Attn", ic: "🪟", c: "#06b6d4", d: "每个Token只关注最近的W个Token(窗口注意力)或按稀疏模式选择性关注。Mistral使用4K窗口。", save: "注意力计算从O(L²)降为O(L·W)", hw: "需要专用Kernel，部分损失全局注意力能力" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Interactive KV Cache calculator */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>🎓 长上下文 = 显存杀手</h3>
        <p style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.8, margin: "0 0 14px" }}>
          <Tip t="Transformer">Transformer</Tip>的Attention复杂度是O(L²)，<Tip t="KV Cache">KV Cache</Tip>与上下文长度线性增长。当上下文从4K扩到128K时，KV Cache从几百MB膨胀到几十GB——这就是为什么长上下文模型对显存要求极高。
        </p>
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 12, color: "#94a3b8" }}>上下文长度 (LLaMA-70B, GQA, batch=1)</span>
            <span style={{ fontSize: 16, color: "#6ee7b7", fontWeight: 800 }}>{ctxLen >= 1000 ? `${(ctxLen / 1024).toFixed(0)}K` : ctxLen} tokens</span>
          </div>
          <input type="range" min={512} max={262144} step={512} value={ctxLen} onChange={e => setCtxLen(+e.target.value)} style={{ width: "100%", accentColor: "#10b981" }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569" }}>
            <span>512</span><span>4K</span><span>32K</span><span>128K</span><span>256K</span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          <div style={{ background: "rgba(16,185,129,0.04)", borderRadius: 8, padding: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#64748b" }}>KV Cache (FP16)</div>
            <div style={{ fontSize: 18, color: kvTotalGB > 40 ? "#ef4444" : kvTotalGB > 10 ? "#f59e0b" : "#6ee7b7", fontWeight: 800 }}>{kvTotalGB.toFixed(1)} GB</div>
          </div>
          <div style={{ background: "rgba(16,185,129,0.04)", borderRadius: 8, padding: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#64748b" }}>权重(FP16)</div>
            <div style={{ fontSize: 18, color: "#94a3b8", fontWeight: 800 }}>140 GB</div>
            <div style={{ fontSize: 9, color: "#475569" }}>(固定)</div>
          </div>
          <div style={{ background: "rgba(16,185,129,0.04)", borderRadius: 8, padding: 12, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#64748b" }}>总显存需求</div>
            <div style={{ fontSize: 18, color: (kvTotalGB + 140) > 192 ? "#ef4444" : (kvTotalGB + 140) > 80 ? "#f59e0b" : "#6ee7b7", fontWeight: 800 }}>{(kvTotalGB + 140).toFixed(0)} GB</div>
            <div style={{ fontSize: 9, color: (kvTotalGB + 140) > 192 ? "#ef4444" : "#475569" }}>{(kvTotalGB + 140) > 192 ? "⚠ 超出MI300X 192GB" : (kvTotalGB + 140) > 80 ? "⚠ 超出H100 80GB" : "✅ 单卡可承载"}</div>
          </div>
        </div>
      </div>
      {/* Solutions */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 700 }}>🛠️ 长上下文优化方案</div>
        {solutions.map(s => (
          <div key={s.n} style={{ ...card, borderLeft: `3px solid ${s.c}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: 18 }}>{s.ic}</span>
              <span style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 700 }}>{s.n}</span>
            </div>
            <p style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7, margin: "0 0 8px" }}>{s.d}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ fontSize: 10, color: "#22c55e", background: "rgba(34,197,94,0.1)", padding: "2px 8px", borderRadius: 4, fontWeight: 600 }}>📉 {s.save}</span>
              <span style={{ fontSize: 10, color: "#64748b", background: "rgba(255,255,255,0.04)", padding: "2px 8px", borderRadius: 4 }}>💻 {s.hw}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 5. DECISION GUIDE
// ============================================================================
function Decide() {
  const [step, setStep] = useState(0);
  const [ans, setAns] = useState([]);
  const qs = [
    { q: "你目前面临什么问题？", opts: [{ l: "🏗️ 从头训练新模型", v: "train" }, { l: "🚀 部署模型到生产", v: "deploy" }, { l: "📈 模型太大跑不动", v: "toobig" }, { l: "📏 需要更长上下文", v: "longctx" }] },
    { q: "你的硬件预算如何？", opts: [{ l: "💰 充裕(多卡/集群)", v: "rich" }, { l: "🏠 有限(1-8卡)", v: "mid" }, { l: "💵 很少(单卡/端侧)", v: "low" }] },
    { q: "你最在意什么？", opts: [{ l: "🎯 模型质量", v: "quality" }, { l: "⚡ 推理速度", v: "speed" }, { l: "💰 成本效率", v: "cost" }] },
  ];
  const pick = v => { setAns([...ans, v]); setStep(step + 1); };
  const reset = () => { setStep(0); setAns([]); };
  const getResult = () => {
    const [prob, budget, pri] = ans;
    const R = {
      "train-rich-quality": { t: "大规模Dense训练", r: "用Chinchilla最优比例(D≈20N)训练Dense模型。推荐H100/B200集群+InfiniBand。关注MFU优化，用Megatron-LM或DeepSpeed ZeRO-3。", tools: "Megatron-LM, DeepSpeed, NCCL" },
      "train-mid-cost": { t: "高效MoE训练", r: "考虑MoE架构——同等质量下训练算力可减少3-5x。需注意All-to-All通信优化和Expert并行设计。", tools: "Megablocks, Tutel, DeepSpeed-MoE" },
      "deploy-mid-speed": { t: "量化+推理框架优化", r: "用GPTQ/AWQ做INT4量化，配合vLLM的PagedAttention。70B INT4 ≈ 35GB，单张H100可推理。FlashAttention必开。", tools: "vLLM, GPTQ, AWQ, FlashAttention" },
      "deploy-low-cost": { t: "蒸馏+量化组合拳", r: "先蒸馏到7-8B小模型，再INT4量化。最终模型约4GB，消费级GPU即可推理。质量比直接用小模型好得多。", tools: "蒸馏 + GPTQ + llama.cpp" },
      "toobig-mid-speed": { t: "量化+结构化剪枝", r: "INT4量化将显存降4x。如果还不够，对注意力头做结构化剪枝(移除不重要的头/层)。", tools: "AWQ + LLM-Pruner" },
      "toobig-low-cost": { t: "换用小模型/蒸馏模型", r: "直接用参数更小的模型(如7B蒸馏版)比强行压缩大模型效果更好。DeepSeek-R1-Distill-7B是好例子。", tools: "DeepSeek-R1-Distill, Phi-3-mini" },
      "longctx-rich-quality": { t: "RingAttention + GQA", r: "用RingAttention跨多卡分片长序列。模型层面采用GQA/MLA减少KV Cache。FlashAttention是基础。", tools: "RingAttention, FlashAttention, GQA" },
      "longctx-mid-speed": { t: "KV Cache压缩组合", r: "GQA减少KV头数 + KV Cache INT8量化 + PagedAttention消除碎片。组合使用可在有限显存中支持较长上下文。", tools: "vLLM + KV Quant + FlashAttention" },
    };
    const key = `${prob}-${budget}-${pri}`;
    return R[key] || { t: "综合优化方案", r: `建议从量化(最简单)开始，再根据效果决定是否需要蒸馏或架构调整。${prob === "longctx" ? "FlashAttention + GQA是长上下文的基础配置。" : budget === "low" ? "预算有限时，蒸馏后的小模型通常是最优解。" : "关注MFU指标，确保硬件利用率>40%。"}`, tools: "量化 + FlashAttention + vLLM" };
  };
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
        {qs.map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? "#10b981" : "rgba(16,185,129,0.15)", transition: "all 0.3s" }} />)}
      </div>
      {step < qs.length ? (
        <>
          <div style={{ fontSize: 11, color: "#10b981", fontWeight: 700, marginBottom: 6 }}>问题 {step + 1}/{qs.length}</div>
          <h3 style={{ color: "#e2e8f0", fontSize: 18, fontWeight: 700, margin: "0 0 16px" }}>{qs[step].q}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {qs[step].opts.map(o => (
              <button key={o.v} onClick={() => pick(o.v)} style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid rgba(51,65,85,0.4)", background: "rgba(15,23,42,0.4)", cursor: "pointer", textAlign: "left", fontSize: 14, color: "#e2e8f0", fontWeight: 600 }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "#10b981"; e.currentTarget.style.background = "rgba(16,185,129,0.06)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(51,65,85,0.4)"; e.currentTarget.style.background = "rgba(15,23,42,0.4)"; }}>
                {o.l}
              </button>
            ))}
          </div>
        </>
      ) : (() => { const r = getResult(); return (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 18, color: "#6ee7b7", fontWeight: 800 }}>🎯 {r.t}</h3>
            <button onClick={reset} style={{ padding: "4px 12px", borderRadius: 6, border: "1px solid rgba(51,65,85,0.4)", background: "transparent", color: "#64748b", cursor: "pointer", fontSize: 12 }}>重新选择</button>
          </div>
          <div style={{ background: "rgba(16,185,129,0.04)", borderLeft: "3px solid #10b981", borderRadius: "0 8px 8px 0", padding: "12px 14px", marginBottom: 10 }}>
            <div style={{ fontSize: 10, color: "#10b981", fontWeight: 700, marginBottom: 4 }}>📋 优化建议</div>
            <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.7 }}>{r.r}</div>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 6, padding: "8px 12px" }}>
            <div style={{ fontSize: 10, color: "#10b981", fontWeight: 600 }}>🔧 推荐工具</div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{r.tools}</div>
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
          <span style={{ color: "#10b981", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>模型×硬件</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[["arch", "架构"], ["scaling", "Scaling"], ["compress", "压缩"], ["longctx", "长上下文"], ["decide", "决策"], ["glossary", "术语"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "radial-gradient(rgba(16,185,129,0.2) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "22%", left: "20%", width: 320, height: 320, background: "rgba(16,185,129,0.05)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "18%", width: 260, height: 260, background: "rgba(59,130,246,0.04)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(16,185,129,0.3)", background: "rgba(16,185,129,0.05)", color: "#6ee7b7", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#10b981", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 协同优化
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #10b981, #06b6d4, #8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>模型 × 硬件</span><br />
          <span style={{ color: "#e2e8f0" }}>协同优化指南</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 620, margin: "0 auto 36px", lineHeight: 1.7 }}>
          <Tip t="Dense">Dense</Tip> vs <Tip t="MoE">MoE</Tip> vs <Tip t="SSM">SSM</Tip> 如何影响硬件选择？<Tip t="Scaling Law">Scaling Law</Tip> 怎么指导训练规划？<Tip t="量化">量化</Tip>/<Tip t="蒸馏">蒸馏</Tip>/<Tip t="剪枝">剪枝</Tip>如何降低部署成本？
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "模型架构", id: "arch", i: "🧱" }, { l: "Scaling Law", id: "scaling", i: "📐" }, { l: "模型压缩", id: "compress", i: "📏" }, { l: "长上下文", id: "longctx", i: "📜" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 模型×硬件</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#6ee7b7", fontWeight: 600, fontSize: 14 }}>{k}</span>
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
      <span style={{ color: "#10b981", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>{num} · {label}</span>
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
      <S id="arch" num="01" label="模型架构" title="Dense vs MoE vs SSM：架构决定硬件需求" sub="三种主流架构对算力、显存、带宽和互联的需求完全不同——选错架构等于浪费硬件："><ArchCompare /></S>
      <Div />
      <S id="scaling" num="02" label="缩放定律" title="Scaling Law 与硬件规划" sub="在花钱买GPU之前，先用Scaling Law算算需要多少算力、多少数据、多少钱："><ScalingLaw /></S>
      <Div />
      <S id="compress" num="03" label="模型压缩" title="量化 · 蒸馏 · 剪枝：压缩模型适配硬件" sub="模型太大跑不动？三种压缩方案各有适用场景："><Compression /></S>
      <Div />
      <S id="longctx" num="04" label="长上下文" title="长上下文的硬件挑战与解法" sub="从4K到128K再到百万Token——长上下文背后是怎样的显存和计算代价："><LongContext /></S>
      <Div />
      <S id="decide" num="05" label="优化决策" title="三问帮你选优化方案" sub="回答3个问题，获取个性化的模型-硬件协同优化建议："><Decide /></S>
      <Div />
      <GlossarySection />
      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: 模型-硬件协同优化</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据基于公开论文与行业分析 · 仅供学习参考 · 2025</p>
      </footer>
    </div>
  );
}
