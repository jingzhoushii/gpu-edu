import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  vLLM: { en: "vLLM", desc: "UC Berkeley开发的高性能LLM推理引擎，核心创新是PagedAttention——像操作系统管理虚拟内存一样管理KV Cache，大幅减少显存碎片，吞吐量比HF Transformers高14-24倍。" },
  TGI: { en: "Text Generation Inference", desc: "Hugging Face开发的LLM推理服务工具包，注重生产可靠性和生态集成。v3版本针对长上下文做了重大优化，prefix cache使长对话延迟降低13倍。" },
  "TensorRT-LLM": { en: "TensorRT-LLM", desc: "NVIDIA官方推理引擎，基于TensorRT编译优化。通过CUDA图融合、Tensor Core优化和FP8精度把NVIDIA GPU性能推到极致，但需要预编译模型，学习曲线较陡。" },
  SGLang: { en: "SGLang", desc: "斯坦福开发的推理框架，核心是RadixAttention——用前缀树(Trie)管理KV Cache复用。特别适合Agent/工具链/RAG等场景，相同前缀的请求可以共享KV Cache。" },
  LMDeploy: { en: "LMDeploy", desc: "上海AI实验室开发的推理框架，核心是TurboMind引擎，支持激进量化(4-bit)和blocked KV。在同等量化下吞吐量比vLLM高1.8倍，对InternLM/Qwen系列优化较好。" },
  PagedAttention: { en: "PagedAttention", desc: "vLLM的核心技术：把KV Cache分成固定大小的块(page)，用间接索引管理，类似操作系统的虚拟内存分页。消除了显存碎片，让同一GPU能服务更多并发请求。" },
  "Continuous Batching": { en: "Continuous Batching", desc: "也叫inflight batching：已完成的请求随时退出，新请求随时加入正在执行的batch。不用等一批全部完成才开始下一批，GPU利用率大幅提升。" },
  "Prefix Caching": { en: "Prefix Caching", desc: "缓存相同前缀的KV计算结果。比如多轮对话中，历史消息的KV不需要重新计算。TGI v3和SGLang在这方面做得特别好。" },
  TTFT: { en: "Time To First Token", desc: "从发送请求到收到第一个token的时间，用户感知的'响应速度'。主要取决于Prefill阶段的速度。" },
  TPS: { en: "Tokens Per Second", desc: "每秒生成的token数，衡量Decode阶段吞吐量。高并发下这个指标更重要。" },
  "Triton": { en: "Triton Inference Server", desc: "NVIDIA的模型服务框架，支持多模型、多后端调度。TensorRT-LLM常通过Triton部署，提供负载均衡和多租户管理。" },
  "CUDA Graph": { en: "CUDA Graph", desc: "把一系列GPU操作预录制为固定图，运行时一次提交，减少CPU-GPU通信开销。TensorRT-LLM广泛使用，降低单次推理延迟。" },
  "KV Cache": { en: "KV Cache", desc: "存储Attention机制中计算过的Key和Value，避免生成每个新token时重复计算历史。管理方式（分页/连续/块状）是各框架核心差异之一。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(96,165,250,0.5)", color: "#93c5fd", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(96,165,250,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#60a5fa", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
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
const FRAMEWORKS = [
  {
    id: "vllm", name: "vLLM", org: "UC Berkeley", color: "#60a5fa", year: 2023,
    coreTech: "PagedAttention", lang: "Python + CUDA",
    throughput: 85, ttft: 70, easeOfUse: 90, modelSupport: 95, hwFlex: 80, production: 75,
    pros: ["PagedAttention消除显存碎片", "Continuous Batching提高吞吐", "OpenAI兼容API开箱即用", "HuggingFace模型直接加载", "社区活跃，迭代快"],
    cons: ["长上下文场景不如TGI v3", "NVIDIA GPU上不如TRT-LLM极致", "生产级监控不如TGI完善"],
    bestFor: "通用高吞吐场景、快速原型、需要灵活性的团队",
    arch: [
      { label: "请求队列", color: "#94a3b8" },
      { label: "Scheduler\n(Continuous Batch)", color: "#60a5fa" },
      { label: "PagedAttention\nKV Cache Manager", color: "#22d3ee" },
      { label: "Model Executor\n(CUDA Kernels)", color: "#34d399" },
      { label: "Token Sampler", color: "#fbbf24" },
    ],
  },
  {
    id: "tgi", name: "TGI v3", org: "Hugging Face", color: "#fbbf24", year: 2022,
    coreTech: "Prefix Cache + Chunked Prefill", lang: "Rust + Python",
    throughput: 72, ttft: 80, easeOfUse: 85, modelSupport: 90, hwFlex: 85, production: 95,
    pros: ["Rust调度层，稳定可靠", "v3长上下文延迟降低13倍", "Prefix Cache对多轮对话极优", "内置监控(OpenTelemetry+Prometheus)", "多后端支持(TRT-LLM/vLLM/llama.cpp)"],
    cons: ["短对话吞吐不如vLLM", "配置项较多", "社区规模小于vLLM"],
    bestFor: "生产部署、长上下文/RAG、HuggingFace生态用户",
    arch: [
      { label: "HTTP Router\n(Rust)", color: "#94a3b8" },
      { label: "Request Scheduler\n(Dynamic Batch)", color: "#fbbf24" },
      { label: "Prefix Cache\n+ Chunked Prefill", color: "#fb923c" },
      { label: "Backend Engine\n(可切换)", color: "#34d399" },
      { label: "Telemetry\n(OTEL/Prom)", color: "#a78bfa" },
    ],
  },
  {
    id: "trtllm", name: "TensorRT-LLM", org: "NVIDIA", color: "#76b900", year: 2023,
    coreTech: "CUDA Graph Fusion + FP8", lang: "C++ / Python",
    throughput: 95, ttft: 95, easeOfUse: 40, modelSupport: 65, hwFlex: 30, production: 80,
    pros: ["NVIDIA GPU上吞吐/延迟最优", "CUDA Graph减少调度开销", "FP8/INT4极致量化", "与Triton Server深度集成", "Speculative Decoding原生支持"],
    cons: ["需要预编译模型，部署复杂", "仅支持NVIDIA GPU", "学习曲线最陡", "模型支持范围较窄"],
    bestFor: "追求极致性能的NVIDIA用户、大规模生产部署",
    arch: [
      { label: "Triton Server\n(调度+负载均衡)", color: "#94a3b8" },
      { label: "TRT-LLM Runtime\n(C++)", color: "#76b900" },
      { label: "CUDA Graph\nFused Kernels", color: "#22d3ee" },
      { label: "KV Cache Manager\n+ Paged KV", color: "#34d399" },
      { label: "FP8/INT4\nWeight Engine", color: "#fbbf24" },
    ],
  },
  {
    id: "sglang", name: "SGLang", org: "Stanford", color: "#a78bfa", year: 2024,
    coreTech: "RadixAttention", lang: "Python + CUDA",
    throughput: 80, ttft: 75, easeOfUse: 70, modelSupport: 70, hwFlex: 65, production: 60,
    pros: ["RadixAttention极致KV复用", "结构化输出(JSON/Code)优化", "Agent/工具链场景高效", "前缀树管理共享KV", "编程式API灵活"],
    cons: ["社区较新较小", "模型覆盖不如vLLM", "生产工具链不够成熟", "文档相对较少"],
    bestFor: "Agent工具链、RAG重前缀场景、结构化输出",
    arch: [
      { label: "SGLang Runtime\n(请求调度)", color: "#94a3b8" },
      { label: "RadixAttention\n(Trie KV Cache)", color: "#a78bfa" },
      { label: "Prefix Sharing\nEngine", color: "#c084fc" },
      { label: "Model Executor\n(CUDA)", color: "#34d399" },
      { label: "Structured Output\nConstraint", color: "#fbbf24" },
    ],
  },
  {
    id: "lmdeploy", name: "LMDeploy", org: "上海AI实验室", color: "#f472b6", year: 2023,
    coreTech: "TurboMind + Blocked KV", lang: "C++ / Python",
    throughput: 88, ttft: 78, easeOfUse: 72, modelSupport: 60, hwFlex: 55, production: 65,
    pros: ["TurboMind引擎吞吐量领先", "4-bit量化效果好", "Blocked KV Cache高效", "对InternLM/Qwen系列优化", "比vLLM高1.8倍请求吞吐"],
    cons: ["主要针对中文生态模型", "国际社区较小", "非NVIDIA支持有限", "文档英文版较少"],
    bestFor: "中文大模型部署、激进量化、InternLM/Qwen用户",
    arch: [
      { label: "API Gateway", color: "#94a3b8" },
      { label: "TurboMind Engine\n(C++核心)", color: "#f472b6" },
      { label: "Blocked KV\nCache Manager", color: "#fb923c" },
      { label: "W4A16 / W8A8\n量化引擎", color: "#34d399" },
      { label: "Persistent Batch\nScheduler", color: "#fbbf24" },
    ],
  },
];

// ============================================================================
// 1. OVERVIEW CARDS
// ============================================================================
function OverviewCards({ onSelect, selected }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10 }}>
      {FRAMEWORKS.map(f => (
        <button key={f.id} onClick={() => onSelect(f.id)} style={{
          padding: 14, borderRadius: 10, textAlign: "left", cursor: "pointer", transition: "all 0.25s",
          background: selected === f.id ? `${f.color}12` : "rgba(15,23,42,0.5)",
          border: `1.5px solid ${selected === f.id ? f.color + "55" : "rgba(51,65,85,0.35)"}`,
          transform: selected === f.id ? "scale(1.02)" : "scale(1)",
          boxShadow: selected === f.id ? `0 0 16px ${f.color}15` : "none",
        }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: f.color, marginBottom: 8 }} />
          <div style={{ fontSize: 14, fontWeight: 700, color: "#e2e8f0" }}>{f.name}</div>
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{f.org} · {f.year}</div>
          <div style={{ fontSize: 10, color: f.color, marginTop: 6, fontWeight: 500 }}>{f.coreTech}</div>
        </button>
      ))}
    </div>
  );
}

// ============================================================================
// 2. DETAIL PANEL
// ============================================================================
function DetailPanel({ fw }) {
  if (!fw) return <div style={{ ...card, textAlign: "center", color: "#475569", fontSize: 13, padding: 40 }}>↑ 点击上方卡片选择一个框架查看详情</div>;

  return (
    <div style={{ ...card, borderColor: `${fw.color}30` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
        <div style={{ width: 12, height: 12, borderRadius: "50%", background: fw.color }} />
        <h3 style={{ fontSize: 20, fontWeight: 700, color: "#e2e8f0", margin: 0 }}>{fw.name}</h3>
        <span style={{ fontSize: 12, color: "#64748b" }}>{fw.org} · {fw.lang}</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* Architecture pipeline */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 10 }}>架构流水线</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {fw.arch.map((a, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 20, fontSize: 10, color: "#475569", textAlign: "center", flexShrink: 0 }}>{i === 0 ? "→" : "↓"}</div>
                <div style={{ flex: 1, padding: "8px 12px", borderRadius: 6, background: `${a.color}10`, border: `1px solid ${a.color}30`, fontSize: 11, color: a.color, fontWeight: 500, whiteSpace: "pre-line", lineHeight: 1.4 }}>
                  {a.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pros & Cons */}
        <div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#34d399", marginBottom: 6 }}>✓ 优势</div>
            {fw.pros.map((p, i) => (
              <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5, display: "flex", gap: 6, marginBottom: 3 }}>
                <span style={{ color: "#34d399", flexShrink: 0 }}>·</span> {p}
              </div>
            ))}
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#f87171", marginBottom: 6 }}>✗ 劣势</div>
            {fw.cons.map((c, i) => (
              <div key={i} style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5, display: "flex", gap: 6, marginBottom: 3 }}>
                <span style={{ color: "#f87171", flexShrink: 0 }}>·</span> {c}
              </div>
            ))}
          </div>
          <div style={{ padding: 10, borderRadius: 6, background: `${fw.color}08`, border: `1px solid ${fw.color}20`, fontSize: 12, color: fw.color }}>
            <strong>最佳场景：</strong>{fw.bestFor}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. RADAR CHART (simplified bar version)
// ============================================================================
function RadarBars({ selected }) {
  const dims = [
    { key: "throughput", label: "吞吐量", desc: "高并发下的请求处理能力" },
    { key: "ttft", label: "首Token延迟", desc: "TTFT响应速度" },
    { key: "easeOfUse", label: "易用性", desc: "部署和配置难度" },
    { key: "modelSupport", label: "模型覆盖", desc: "支持的模型数量和种类" },
    { key: "hwFlex", label: "硬件灵活性", desc: "多GPU厂商支持" },
    { key: "production", label: "生产就绪", desc: "监控、安全、稳定性" },
  ];

  const shown = selected ? [FRAMEWORKS.find(f => f.id === selected)] : FRAMEWORKS;

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 14px" }}>
        {selected ? `${shown[0].name} 能力评分` : "全框架能力对比"}
      </h3>
      <div style={{ fontSize: 11, color: "#475569", marginBottom: 14 }}>基于社区评测和生产反馈的综合评分（满分100）</div>

      {dims.map(d => (
        <div key={d.key} style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 3 }}>
            <span style={{ color: "#94a3b8" }}>{d.label}</span>
            <span style={{ color: "#475569", fontSize: 10 }}>{d.desc}</span>
          </div>
          {shown.map(f => (
            <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
              <span style={{ width: 60, fontSize: 10, color: f.color, textAlign: "right", flexShrink: 0 }}>{f.name}</span>
              <div style={{ flex: 1, height: 10, background: "#0f172a", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ height: "100%", borderRadius: 3, background: f.color, opacity: 0.55, width: `${f[d.key]}%`, transition: "width 0.5s" }} />
              </div>
              <span style={{ width: 24, fontSize: 10, color: "#64748b", textAlign: "right", flexShrink: 0 }}>{f[d.key]}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// 4. BENCHMARK COMPARISON
// ============================================================================
function BenchmarkTable() {
  const benchmarks = [
    { scenario: "短对话 (128 in → 256 out)", metric: "req/sec @ 100并发", vllm: "120-160", tgi: "100-140", trtllm: "180-220", sglang: "110-150", lmdeploy: "140-180" },
    { scenario: "短对话", metric: "TTFT (ms)", vllm: "50-80", tgi: "60-90", trtllm: "35-50", sglang: "55-85", lmdeploy: "45-70" },
    { scenario: "长上下文 (32K+)", metric: "TTFT (ms)", vllm: "2000+", tgi: "150-300", trtllm: "500-800", sglang: "300-600", lmdeploy: "800-1200" },
    { scenario: "长上下文重复前缀", metric: "相对加速", vllm: "1x", tgi: "13x", trtllm: "2-3x", sglang: "8-10x", lmdeploy: "1.5x" },
    { scenario: "Llama-70B Q4", metric: "token/sec @100并发", vllm: "~2400", tgi: "~2300", trtllm: "~2500", sglang: "~2200", lmdeploy: "~3000" },
    { scenario: "部署复杂度", metric: "从拿到模型到上线", vllm: "⭐ 低", tgi: "⭐ 低", trtllm: "⭐⭐⭐ 高", sglang: "⭐⭐ 中", lmdeploy: "⭐⭐ 中" },
  ];

  const cols = [
    { key: "vllm", label: "vLLM", color: "#60a5fa" },
    { key: "tgi", label: "TGI v3", color: "#fbbf24" },
    { key: "trtllm", label: "TRT-LLM", color: "#76b900" },
    { key: "sglang", label: "SGLang", color: "#a78bfa" },
    { key: "lmdeploy", label: "LMDeploy", color: "#f472b6" },
  ];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 14px" }}>性能基准对比</h3>
      <p style={{ fontSize: 11, color: "#475569", margin: "0 0 12px" }}>基于公开评测数据汇总（H100/A100，Llama系列模型），实际性能因配置而异</p>

      <div style={{ overflowX: "auto", borderRadius: 8, border: "1px solid rgba(51,65,85,0.3)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 700 }}>
          <thead>
            <tr style={{ background: "rgba(15,23,42,0.8)" }}>
              <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 10, color: "#64748b", fontWeight: 600, borderBottom: "1px solid rgba(51,65,85,0.4)" }}>场景</th>
              <th style={{ padding: "8px 10px", textAlign: "left", fontSize: 10, color: "#64748b", fontWeight: 600, borderBottom: "1px solid rgba(51,65,85,0.4)" }}>指标</th>
              {cols.map(c => (
                <th key={c.key} style={{ padding: "8px 10px", textAlign: "center", fontSize: 10, color: c.color, fontWeight: 600, borderBottom: "1px solid rgba(51,65,85,0.4)" }}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {benchmarks.map((b, i) => (
              <tr key={i} style={{ background: i % 2 === 0 ? "rgba(15,23,42,0.2)" : "rgba(15,23,42,0.05)" }}>
                <td style={{ padding: "7px 10px", fontSize: 11, color: "#cbd5e1", borderBottom: "1px solid rgba(30,41,59,0.4)", fontWeight: 500 }}>{b.scenario}</td>
                <td style={{ padding: "7px 10px", fontSize: 10, color: "#64748b", borderBottom: "1px solid rgba(30,41,59,0.4)" }}>{b.metric}</td>
                {cols.map(c => (
                  <td key={c.key} style={{ padding: "7px 10px", fontSize: 11, color: "#94a3b8", borderBottom: "1px solid rgba(30,41,59,0.4)", textAlign: "center", fontFamily: "monospace" }}>{b[c.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 5. DECISION TREE
// ============================================================================
function DecisionTree() {
  const [answers, setAnswers] = useState({});
  const questions = [
    { id: "hw", q: "你的GPU是什么？", opts: [{ label: "NVIDIA (A100/H100)", value: "nvidia" }, { label: "多厂商/AMD/CPU", value: "multi" }] },
    { id: "priority", q: "最看重什么？", opts: [{ label: "极致吞吐/延迟", value: "perf" }, { label: "易用/快速上线", value: "ease" }, { label: "长上下文/RAG", value: "long" }, { label: "Agent/工具链", value: "agent" }] },
    { id: "scale", q: "部署规模？", opts: [{ label: "单机/小规模", value: "small" }, { label: "大规模集群", value: "large" }] },
  ];

  const getRecommendation = () => {
    const { hw, priority, scale } = answers;
    if (!hw || !priority || !scale) return null;
    if (priority === "perf" && hw === "nvidia") return { fw: "TensorRT-LLM", reason: "NVIDIA GPU上追求极致性能的首选。通过CUDA Graph和FP8优化，吞吐量和延迟都是最优的。配合Triton Server可管理大规模集群。" };
    if (priority === "long") return { fw: "TGI v3", reason: "v3的Prefix Cache和Chunked Prefill让长上下文延迟降低13倍，3倍token容量。Rust调度层稳定可靠，适合生产环境。" };
    if (priority === "agent") return { fw: "SGLang", reason: "RadixAttention用前缀树管理KV复用，Agent/工具链的重复前缀场景下效率最高。结构化输出也做了专门优化。" };
    if (priority === "ease" && hw === "multi") return { fw: "TGI v3", reason: "支持多硬件后端（NVIDIA/AMD/Intel/TPU），HuggingFace生态集成最好，Docker一键部署，内置生产级监控。" };
    if (priority === "ease") return { fw: "vLLM", reason: "OpenAI兼容API开箱即用，HuggingFace模型直接加载，社区活跃文档丰富。Continuous Batching + PagedAttention给你很好的默认性能。" };
    if (hw === "multi") return { fw: "TGI v3", reason: "多硬件后端支持最好，Rust调度层可靠，适合异构环境。" };
    return { fw: "vLLM", reason: "综合性能好、易用、社区活跃，是大多数场景的安全选择。" };
  };

  const rec = getRecommendation();

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 14px" }}>选型决策树</h3>
      <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 16px" }}>回答三个问题，获得推荐方案：</p>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {questions.map(q => (
          <div key={q.id}>
            <div style={{ fontSize: 13, color: "#cbd5e1", fontWeight: 500, marginBottom: 6 }}>{q.q}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {q.opts.map(o => (
                <button key={o.value} onClick={() => setAnswers(prev => ({ ...prev, [q.id]: o.value }))} style={{
                  padding: "6px 14px", borderRadius: 6, fontSize: 12, cursor: "pointer",
                  background: answers[q.id] === o.value ? "rgba(96,165,250,0.15)" : "rgba(30,41,59,0.4)",
                  border: `1px solid ${answers[q.id] === o.value ? "rgba(96,165,250,0.5)" : "rgba(51,65,85,0.3)"}`,
                  color: answers[q.id] === o.value ? "#93c5fd" : "#64748b",
                  fontWeight: answers[q.id] === o.value ? 600 : 400,
                }}>{o.label}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {rec && (
        <div style={{ marginTop: 18, padding: 16, borderRadius: 8, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.25)" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#34d399", marginBottom: 6 }}>
            推荐：{rec.fw}
          </div>
          <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6 }}>{rec.reason}</div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. KV CACHE STRATEGIES COMPARISON
// ============================================================================
function KVCacheStrategies() {
  const [sel, setSel] = useState("paged");
  const strategies = {
    paged: { name: "PagedAttention (vLLM)", color: "#60a5fa", desc: "KV Cache被分成固定大小的块(page)，通过页表间接索引。像操作系统的虚拟内存一样，按需分配、无碎片。", benefit: "显存利用率提升2-4倍，支持更多并发" },
    prefix: { name: "Prefix Cache (TGI v3)", color: "#fbbf24", desc: "缓存相同前缀的KV，多轮对话只需增量计算新token。用哈希表管理，微秒级查找。", benefit: "长对话延迟降低13倍，显存容量提升3倍" },
    radix: { name: "RadixAttention (SGLang)", color: "#a78bfa", desc: "用前缀树(Radix Tree)管理所有请求的KV Cache。共享前缀的请求自动复用KV节点。", benefit: "Agent/工具链场景KV复用率80%+，吞吐提升5倍" },
    blocked: { name: "Blocked KV (LMDeploy)", color: "#f472b6", desc: "KV Cache按固定大小的block管理，连续分配减少碎片。配合persistent batch实现高吞吐。", benefit: "相比vLLM请求吞吐高1.8倍" },
    fused: { name: "CUDA Graph KV (TRT-LLM)", color: "#76b900", desc: "KV操作融入CUDA Graph，预编译执行路径。配合FP8 KV量化进一步压缩显存。", benefit: "单请求延迟最低，FP8 KV减少50%显存" },
  };
  const cur = strategies[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>
        <Tip t="KV Cache">KV Cache</Tip> 管理策略对比
      </h3>
      <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 14px", lineHeight: 1.5 }}>
        KV Cache管理是各框架的核心差异。不同的管理方式直接影响显存利用率、并发能力和延迟。
      </p>

      <div style={{ display: "flex", gap: 5, marginBottom: 14, flexWrap: "wrap" }}>
        {Object.entries(strategies).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "5px 10px", borderRadius: 6, fontSize: 11, cursor: "pointer",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? v.color + "44" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? v.color : "#64748b", fontWeight: sel === k ? 600 : 400,
          }}>{v.name.split("(")[0].trim()}</button>
        ))}
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 18 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: cur.color, marginBottom: 8 }}>{cur.name}</div>
        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 10 }}>{cur.desc}</div>
        <div style={{ padding: 8, borderRadius: 6, background: `${cur.color}08`, border: `1px solid ${cur.color}18`, fontSize: 12, color: cur.color }}>
          <strong>效果：</strong>{cur.benefit}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 7. WHO USES WHAT - Major Models & Inference Stacks
// ============================================================================
function ModelInfraMap() {
  const [filter, setFilter] = useState("all");

  const models = [
    { name: "ChatGPT / GPT-4o", org: "OpenAI", orgColor: "#10a37f", type: "闭源API", framework: "自研（Triton + 定制优化）", hw: "NVIDIA H100/B200 集群", note: "OpenAI使用自研推理栈，深度定制Triton Inference Server和底层CUDA内核。Continuous Batching和Speculative Decoding均有自研优化版本。", cat: "closed" },
    { name: "Claude", org: "Anthropic", orgColor: "#d4a574", type: "闭源API", framework: "自研推理基础设施", hw: "NVIDIA H100/B200 + Google TPU", note: "Anthropic构建了自研推理基础设施，同时使用NVIDIA GPU和Google Cloud TPU。针对长上下文和安全推理做了深度优化。", cat: "closed" },
    { name: "Gemini", org: "Google", orgColor: "#4285f4", type: "闭源API", framework: "自研（Pathways + JetStream + MaxText）", hw: "Google TPU v5p/v6 + NVIDIA GPU", note: "Google使用自研的Pathways系统跨多个TPU Pod调度推理，JetStream和MaxText是其开源推理组件。也支持NVIDIA GPU上的vLLM部署。", cat: "closed" },
    { name: "Grok", org: "xAI", orgColor: "#1d9bf0", type: "闭源API", framework: "SGLang（官方采用）", hw: "NVIDIA H100 (Memphis集群10万+卡)", note: "xAI是SGLang的重要采用者和贡献者。Grok-2/3使用SGLang作为推理引擎，在全球最大的H100集群之一上运行。", cat: "closed" },
    { name: "DeepSeek V3/R1", org: "DeepSeek", orgColor: "#4d6bfe", type: "开源模型", framework: "SGLang（推荐）+ vLLM / LMDeploy / TRT-LLM", hw: "NVIDIA H800/H100, AMD MI300X", note: "DeepSeek官方强烈推荐SGLang，称其为'DeepSeek系列的事实标准开源推理引擎'。也支持vLLM、LMDeploy、TensorRT-LLM。MoE架构对MLA和FP8优化有专门需求。", cat: "open" },
    { name: "GLM / ChatGLM", org: "智谱AI", orgColor: "#3f68e0", type: "开源/闭源", framework: "vLLM + SGLang + 自研优化", hw: "NVIDIA H800 + 昇腾910B", note: "智谱的GLM系列同时支持vLLM和SGLang部署。国内云服务部分使用华为昇腾硬件，通过MindIE框架适配。", cat: "cn" },
    { name: "千问 Qwen", org: "阿里云", orgColor: "#ff6a00", type: "开源模型", framework: "vLLM（主推）+ SGLang + LMDeploy", hw: "NVIDIA GPU + 阿里含光芯片", note: "Qwen系列在vLLM和SGLang上都有很好的支持。LMDeploy对Qwen的TurboMind优化效果显著（吞吐提升1.8x）。阿里云自有含光800芯片也用于推理。", cat: "cn" },
    { name: "KIMI (Moonshot)", org: "月之暗面", orgColor: "#6c5ce7", type: "闭源API", framework: "自研 + SGLang深度定制", hw: "NVIDIA H100/H800", note: "月之暗面以长上下文能力著称（200K+），推理栈针对长序列KV Cache管理做了大量自研优化。SGLang的RadixAttention对长上下文复用有优势。", cat: "cn" },
    { name: "MiniMax (海螺AI)", org: "MiniMax", orgColor: "#00d4aa", type: "闭源API", framework: "自研推理框架", hw: "NVIDIA H800", note: "MiniMax自研推理优化框架，针对其MoE架构（如abab-6.5s）做了专门的Expert路由和KV Cache优化。", cat: "cn" },
    { name: "Llama 3/4", org: "Meta", orgColor: "#0064e0", type: "开源模型", framework: "vLLM（社区首选）+ SGLang + TRT-LLM", hw: "NVIDIA GPU, AMD GPU, TPU", note: "Meta自己使用vLLM为内部推理服务。作为最流行的开源模型，Llama在所有主流框架上都有一流支持，是各框架Benchmark的标准模型。", cat: "open" },
    { name: "Mistral / Mixtral", org: "Mistral AI", orgColor: "#ff7000", type: "开源/闭源", framework: "vLLM（生产主力）+ TGI", hw: "NVIDIA H100", note: "Mistral AI在生产环境中使用vLLM。作为MoE模型的先驱（Mixtral 8x7B），其Expert并行在vLLM和SGLang上都有专门优化。", cat: "open" },
    { name: "Cohere Command R+", org: "Cohere", orgColor: "#39594d", type: "闭源API", framework: "vLLM（已确认采用）", hw: "NVIDIA GPU", note: "Cohere是vLLM的生产用户之一，使用vLLM为其Command R+系列模型提供高吞吐推理服务。", cat: "closed" },
  ];

  const cats = [
    { id: "all", label: "全部" },
    { id: "closed", label: "闭源API" },
    { id: "open", label: "开源模型" },
    { id: "cn", label: "中国厂商" },
  ];

  const filtered = models.filter(m => filter === "all" || m.cat === filter);

  // Framework usage stats
  const fwCount = {};
  models.forEach(m => {
    const fws = m.framework.match(/(vLLM|SGLang|TGI|TensorRT-LLM|LMDeploy|自研)/g) || [];
    fws.forEach(f => { fwCount[f] = (fwCount[f] || 0) + 1; });
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Framework popularity stats */}
      <div style={card}>
        <h4 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>框架采用率（上述模型中）</h4>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {Object.entries(fwCount).sort((a, b) => b[1] - a[1]).map(([fw, cnt]) => {
            const fwColors = { "自研": "#64748b", vLLM: "#60a5fa", SGLang: "#a78bfa", TGI: "#fbbf24", "TensorRT-LLM": "#76b900", LMDeploy: "#f472b6" };
            return (
              <div key={fw} style={{ padding: "8px 14px", borderRadius: 8, background: `${fwColors[fw] || "#64748b"}10`, border: `1px solid ${fwColors[fw] || "#64748b"}30`, textAlign: "center" }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: fwColors[fw] || "#64748b" }}>{cnt}</div>
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{fw}</div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, color: "#475569", margin: "10px 0 0", lineHeight: 1.5 }}>
          结论：<strong style={{ color: "#60a5fa" }}>vLLM</strong> 和 <strong style={{ color: "#a78bfa" }}>SGLang</strong> 是开源推理的两大赢家。大厂闭源服务多用自研方案，但底层常借鉴开源框架的核心技术。
        </p>
      </div>

      {/* Filter */}
      <div style={{ display: "flex", gap: 6 }}>
        {cats.map(c => (
          <button key={c.id} onClick={() => setFilter(c.id)} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer",
            background: filter === c.id ? "rgba(96,165,250,0.12)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${filter === c.id ? "rgba(96,165,250,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: filter === c.id ? "#93c5fd" : "#64748b", fontWeight: filter === c.id ? 600 : 400,
          }}>{c.label}</button>
        ))}
      </div>

      {/* Model cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {filtered.map(m => (
          <div key={m.name} style={{ padding: 16, borderRadius: 10, background: "rgba(15,23,42,0.6)", border: `1px solid ${m.orgColor}22` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: m.orgColor }} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#e2e8f0" }}>{m.name}</div>
                <div style={{ fontSize: 11, color: m.orgColor }}>{m.org} · {m.type}</div>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
              <div style={{ display: "flex", gap: 6 }}>
                <span style={{ fontSize: 10, color: "#64748b", width: 50, flexShrink: 0, textAlign: "right" }}>框架</span>
                <span style={{ fontSize: 12, color: "#93c5fd", fontWeight: 500 }}>{m.framework}</span>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <span style={{ fontSize: 10, color: "#64748b", width: 50, flexShrink: 0, textAlign: "right" }}>硬件</span>
                <span style={{ fontSize: 11, color: "#94a3b8" }}>{m.hw}</span>
              </div>
            </div>
            <p style={{ fontSize: 11, color: "#64748b", lineHeight: 1.55, margin: 0 }}>{m.note}</p>
          </div>
        ))}
      </div>

      <div style={{ padding: 12, borderRadius: 8, background: "rgba(251,191,36,0.05)", border: "1px solid rgba(251,191,36,0.15)", fontSize: 11, color: "#fbbf24", lineHeight: 1.6 }}>
        ⚠ 说明：闭源服务的推理栈信息来源于公开技术博客、招聘信息和社区讨论，实际可能更复杂。开源模型的部署推荐来自官方文档。信息更新至2025年中。
      </div>
    </div>
  );
}

// ============================================================================
// NAV + HERO + GLOSSARY
// ============================================================================
function Nav({ go }) {
  const [s, setS] = useState(false);
  useEffect(() => { const h = () => setS(window.scrollY > 50); window.addEventListener("scroll", h); return () => window.removeEventListener("scroll", h); }, []);
  return (
    <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, transition: "all 0.3s", background: s ? "rgba(2,6,23,0.92)" : "transparent", backdropFilter: s ? "blur(12px)" : "none", borderBottom: s ? "1px solid rgba(30,41,59,0.5)" : "1px solid transparent" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => go("top")} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#60a5fa", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>推理框架</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["frameworks", "框架对比"], ["benchmark", "性能基准"], ["kv", "KV策略"], ["decision", "选型指南"], ["whouses", "谁在用"], ["glossary", "术语表"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 12, cursor: "pointer" }}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

function Hero({ go }) {
  return (
    <section style={{ position: "relative", minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(rgba(96,165,250,0.15) 1px, transparent 1px)", backgroundSize: "30px 30px" }} />
      <div style={{ position: "absolute", top: "20%", left: "20%", width: 350, height: 350, background: "rgba(96,165,250,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "25%", right: "15%", width: 300, height: 300, background: "rgba(167,139,250,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(96,165,250,0.3)", background: "rgba(96,165,250,0.05)", color: "#93c5fd", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#60a5fa", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 推理框架
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #60a5fa, #a78bfa, #f472b6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>LLM 推理框架</span><br />
          <span style={{ color: "#e2e8f0" }}>深度对比指南</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 580, margin: "0 auto 36px", lineHeight: 1.7 }}>
          <Tip t="vLLM">vLLM</Tip>、<Tip t="TGI">TGI</Tip>、<Tip t="TensorRT-LLM">TensorRT-LLM</Tip>、<Tip t="SGLang">SGLang</Tip>、<Tip t="LMDeploy">LMDeploy</Tip>——五大主流推理引擎的架构、性能和适用场景全面对比。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "框架对比", id: "frameworks", i: "⚡" }, { l: "性能基准", id: "benchmark", i: "📊" }, { l: "选型指南", id: "decision", i: "🧭" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 推理框架</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#93c5fd", fontWeight: 600, fontSize: 14 }}>{k}</span>
              <span style={{ color: "#64748b", fontSize: 11 }}>{v.en}</span>
            </div>
            <p style={{ color: "#94a3b8", fontSize: 12, lineHeight: 1.6, margin: 0 }}>{v.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================================
// MAIN
// ============================================================================
export default function App() {
  const [selected, setSelected] = useState(null);

  const go = useCallback(id => {
    if (id === "top") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const selFw = FRAMEWORKS.find(f => f.id === selected);

  return (
    <div style={{ minHeight: "100vh", background: "#020617", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <Nav go={go} />
      <Hero go={go} />
      <Div />

      <section id="frameworks" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#60a5fa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 框架概览</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>五大推理框架对比</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          点击选择一个框架查看架构详情和优劣势分析，或查看全框架能力雷达图：
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <OverviewCards onSelect={id => setSelected(selected === id ? null : id)} selected={selected} />
          <DetailPanel fw={selFw} />
          <RadarBars selected={selected} />
        </div>
      </section>

      <Div />

      <section id="benchmark" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#60a5fa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 性能基准</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>谁更快？取决于场景</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          没有"最快"的框架，只有"最合适"的框架。短对话、长上下文、量化模型各有冠军：
        </p>
        <BenchmarkTable />
      </section>

      <Div />

      <section id="kv" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#60a5fa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 核心技术</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>KV Cache：推理引擎的灵魂</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          如何管理<Tip t="KV Cache">KV Cache</Tip>是各框架最核心的架构差异，直接决定了并发能力和延迟表现：
        </p>
        <KVCacheStrategies />
      </section>

      <Div />

      <section id="decision" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#60a5fa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>04 · 选型指南</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>选哪个？三问定框架</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          根据你的硬件、优先级和规模，获得个性化推荐：
        </p>
        <DecisionTree />
      </section>

      <Div />

      <section id="whouses" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#60a5fa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>05 · 实战案例</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>主流大模型都用什么推理框架？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          顶级AI公司的推理栈各有选择。闭源服务多用自研方案，开源模型生态则以vLLM/SGLang/TGI为主。
        </p>
        <ModelInfraMap />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: LLM推理框架对比</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据基于公开评测和社区反馈 · 框架迭代快，建议选型前实测</p>
      </footer>
    </div>
  );
}
