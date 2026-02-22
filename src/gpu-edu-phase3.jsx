import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  "推理": { en: "Inference", desc: "训练好的模型实际工作的过程。你向ChatGPT提问，模型根据学到的参数生成回答，就是推理。计算量远小于训练，但对延迟要求更高。" },
  "训练": { en: "Training", desc: "让AI模型学习的过程：喂数据→预测→比较误差→调参数，重复几十亿次。消耗巨量算力。" },
  "KV Cache": { en: "Key-Value Cache", desc: "大模型生成文本时的优化：把之前计算过的中间结果存起来避免重复计算。对话越长，KV Cache越大，显存占用越多。" },
  "Prefill": { en: "Prefill/预填充", desc: "推理的第一阶段：处理你输入的提示词，一次并行处理所有token，计算量大但速度快，是计算密集型。" },
  "Decode": { en: "Decode/解码", desc: "推理的第二阶段：逐字生成回答，每次只产生一个token，计算量小但串行执行，是内存带宽密集型。" },
  "Token": { en: "Token/词元", desc: "AI模型处理文本的基本单位，大致相当于一个英文词或2-3个汉字。模型先把文字切成token再处理。" },
  "量化": { en: "Quantization", desc: "把模型参数从高精度（FP16/16位）压缩到低精度（INT8/INT4）。像高清照片压缩成缩略图——体积缩小，质量略降但通常可接受。" },
  "稀疏化": { en: "Sparsity", desc: "模型中很多参数接近零，实际不起作用。稀疏化把这些去掉，减少计算量。NVIDIA支持2:4结构化稀疏——每4个数只保留2个。" },
  "投机解码": { en: "Speculative Decoding", desc: "用小而快的草稿模型先猜几个token，再让大模型一次性验证。像助理先拟答案选项，老板只需批阅。猜对直接用，猜错再重来。" },
  "MoE": { en: "Mixture of Experts", desc: "混合专家模型：分成多个专家子网络，每次只激活少数几个。总参数量大但每次实际计算量小。GPT-4和Mixtral都用了这种架构。" },
  "Batching": { en: "Batching/批处理", desc: "把多个用户请求合并处理，提高GPU利用率。从静态批处理到连续批处理，效率逐步提升。" },
  "TTFT": { en: "Time To First Token", desc: "从用户发送请求到收到第一个回复字符的时间。主要由Prefill阶段决定，是推理延迟的关键指标。" },
  "TPS": { en: "Tokens Per Second", desc: "每秒生成的token数量，衡量推理吞吐量。Decode阶段的速度直接决定用户感受到的打字速度。" },
  "显存": { en: "VRAM", desc: "GPU专用内存。推理时显存需要装下模型参数+KV Cache+激活值，显存大小决定能服务多大模型和多少并发用户。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(251,146,60,0.5)", color: "#fdba74", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 272, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(251,146,60,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#fb923c", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. INFERENCE vs TRAINING
// ============================================================================
function InferVsTrain() {
  const rows = [
    { dim: "目标", train: "学习模型参数", infer: "用参数生成预测", icon: "🎯" },
    { dim: "计算方向", train: "前向 + 反向传播", infer: "仅前向传播", icon: "↔️" },
    { dim: "计算量", train: "极大（数周到数月）", infer: "较小（毫秒到秒级）", icon: "⚡" },
    { dim: "瓶颈", train: "算力（Compute-bound）", infer: "带宽（Memory-bound）", icon: "🔥" },
    { dim: "精度", train: "FP16 / BF16 / FP8", infer: "INT8 / INT4 / FP8", icon: "🔢" },
    { dim: "显存用途", train: "参数+梯度+优化器+激活值", infer: "参数+KV Cache", icon: "💾" },
    { dim: "批大小", train: "越大越好（提高利用率）", infer: "受延迟约束", icon: "📦" },
    { dim: "关键指标", train: "吞吐量（tokens/sec/GPU）", infer: "延迟TTFT + 吞吐TPS", icon: "📊" },
  ];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>
        <Tip t="推理">推理</Tip> vs <Tip t="训练">训练</Tip>：有什么不同？
      </h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        训练是"教AI学习"，推理是"让AI工作"。两者对硬件的需求截然不同：
      </p>
      <div style={{ overflowX: "auto", borderRadius: 8, border: "1px solid rgba(51,65,85,0.3)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "rgba(15,23,42,0.8)" }}>
              <th style={{ padding: "10px 12px", textAlign: "left", fontSize: 11, fontWeight: 600, color: "#64748b", borderBottom: "1px solid rgba(51,65,85,0.4)" }}></th>
              <th style={{ padding: "10px 12px", textAlign: "left", fontSize: 11, fontWeight: 600, color: "#a78bfa", borderBottom: "1px solid rgba(51,65,85,0.4)" }}>🏋️ 训练 Training</th>
              <th style={{ padding: "10px 12px", textAlign: "left", fontSize: 11, fontWeight: 600, color: "#fb923c", borderBottom: "1px solid rgba(51,65,85,0.4)" }}>🚀 推理 Inference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ background: i % 2 === 0 ? "rgba(15,23,42,0.25)" : "rgba(15,23,42,0.08)" }}>
                <td style={{ padding: "9px 12px", fontSize: 12, color: "#cbd5e1", fontWeight: 500, borderBottom: "1px solid rgba(30,41,59,0.4)", whiteSpace: "nowrap" }}>{r.icon} {r.dim}</td>
                <td style={{ padding: "9px 12px", fontSize: 12, color: "#c4b5fd", borderBottom: "1px solid rgba(30,41,59,0.4)" }}>{r.train}</td>
                <td style={{ padding: "9px 12px", fontSize: 12, color: "#fdba74", borderBottom: "1px solid rgba(30,41,59,0.4)" }}>{r.infer}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 2. PREFILL vs DECODE Animation
// ============================================================================
function PrefillDecode() {
  const [phase, setPhase] = useState(0); // 0=idle, 1=prefill, 2=decode running, 3=done
  const [decoded, setDecoded] = useState([]);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);
  const prompt = ["用", "户", "：", "什", "么", "是", "G", "P", "U", "？"];
  const answer = ["G", "P", "U", "是", "一", "种", "专", "门", "用", "于", "并", "行", "计", "算", "的", "芯", "片", "。"];

  const run = () => {
    setPhase(0); setDecoded([]); setRunning(true);
    setTimeout(() => {
      setPhase(1); // prefill
      setTimeout(() => {
        setPhase(2); // start decode
        let idx = 0;
        timer.current = setInterval(() => {
          idx++;
          setDecoded(answer.slice(0, idx));
          if (idx >= answer.length) {
            clearInterval(timer.current);
            setPhase(3);
            setTimeout(() => setRunning(false), 400);
          }
        }, 200);
      }, 1500);
    }, 300);
  };

  const tokenStyle = (active, color) => ({
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    padding: "3px 6px", borderRadius: 4, margin: 2, fontSize: 12, fontWeight: 500,
    transition: "all 0.25s",
    background: active ? `${color}22` : "rgba(30,41,59,0.3)",
    border: `1px solid ${active ? color + "55" : "rgba(51,65,85,0.3)"}`,
    color: active ? color : "#475569",
    transform: active ? "scale(1.05)" : "scale(1)",
    boxShadow: active ? `0 0 8px ${color}20` : "none",
  });

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}>
          <Tip t="Prefill">Prefill</Tip> vs <Tip t="Decode">Decode</Tip>：推理的两个阶段
        </h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(251,146,60,0.1)", border: "1px solid rgba(251,146,60,0.35)", color: "#fdba74", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>▶ 演示</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
        <div style={{ padding: 12, borderRadius: 8, background: phase === 1 ? "rgba(96,165,250,0.08)" : "rgba(15,23,42,0.4)", border: `1px solid ${phase === 1 ? "rgba(96,165,250,0.3)" : "rgba(51,65,85,0.3)"}`, transition: "all 0.4s" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#60a5fa", marginBottom: 6 }}>⚡ Prefill 预填充</div>
          <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.6, marginBottom: 8 }}>一次性并行处理所有输入token，计算密集型（Compute-bound），决定 <Tip t="TTFT">TTFT</Tip></div>
          <div style={{ display: "flex", flexWrap: "wrap" }}>
            {prompt.map((t, i) => <span key={i} style={tokenStyle(phase >= 1, "#60a5fa")}>{t}</span>)}
          </div>
          {phase >= 1 && <div style={{ marginTop: 6, fontSize: 10, color: "#60a5fa" }}>→ 同时处理 {prompt.length} 个token，生成KV Cache</div>}
        </div>

        <div style={{ padding: 12, borderRadius: 8, background: phase >= 2 ? "rgba(251,146,60,0.08)" : "rgba(15,23,42,0.4)", border: `1px solid ${phase >= 2 ? "rgba(251,146,60,0.3)" : "rgba(51,65,85,0.3)"}`, transition: "all 0.4s" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#fb923c", marginBottom: 6 }}>🔄 Decode 解码</div>
          <div style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.6, marginBottom: 8 }}>逐个生成token，带宽密集型（Memory-bound），决定 <Tip t="TPS">TPS</Tip></div>
          <div style={{ display: "flex", flexWrap: "wrap", minHeight: 30 }}>
            {decoded.map((t, i) => <span key={i} style={tokenStyle(true, "#fb923c")}>{t}</span>)}
            {phase === 2 && <span style={{ ...tokenStyle(true, "#fbbf24"), animation: "none" }}>▊</span>}
          </div>
          {phase >= 2 && <div style={{ marginTop: 6, fontSize: 10, color: "#fb923c" }}>→ 每步生成1个token，读取KV Cache</div>}
        </div>
      </div>

      {/* GPU utilization comparison */}
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 8, padding: 14 }}>
        <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8 }}>GPU 资源利用对比：</div>
        <div style={{ display: "flex", gap: 16 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: "#60a5fa" }}>Prefill 算力利用率</span><span style={{ color: "#60a5fa" }}>~85%</span>
            </div>
            <div style={{ height: 8, background: "#1e293b", borderRadius: 4, overflow: "hidden" }}>
              <div style={{ height: "100%", width: phase >= 1 ? "85%" : "0%", background: "linear-gradient(90deg, #3b82f6, #60a5fa)", borderRadius: 4, transition: "width 1s" }} />
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: "#fb923c" }}>Decode 算力利用率</span><span style={{ color: "#fb923c" }}>~15%</span>
            </div>
            <div style={{ height: 8, background: "#1e293b", borderRadius: 4, overflow: "hidden" }}>
              <div style={{ height: "100%", width: phase >= 2 ? "15%" : "0%", background: "linear-gradient(90deg, #ea580c, #fb923c)", borderRadius: 4, transition: "width 1s" }} />
            </div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: "#475569", marginTop: 8 }}>Decode阶段GPU大部分时间在等待显存读取，算力严重浪费——这就是为什么推理优化如此重要。</div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. KV CACHE Visualization
// ============================================================================
function KVCacheViz() {
  const [len, setLen] = useState(1);
  const [playing, setPlaying] = useState(false);
  const timer = useRef(null);
  const MAX = 20;

  const play = () => {
    setLen(1); setPlaying(true);
    let l = 1;
    timer.current = setInterval(() => {
      l++;
      setLen(l);
      if (l >= MAX) { clearInterval(timer.current); setPlaying(false); }
    }, 300);
  };

  const kvSize = (n) => (n * 2 * 32 * 128 * 2 / 1024 / 1024).toFixed(1); // simplified: n_tokens * 2(K+V) * n_heads * head_dim * 2bytes / MB
  const modelSize = 14; // GB for a 7B model in FP16
  const kvGB = (len * 2 * 32 * 128 * 2 / 1024 / 1024 / 1024 * 100); // scaled for visualization

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="KV Cache">KV Cache</Tip>：推理的显存杀手</h3>
        <button onClick={play} disabled={playing} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(251,146,60,0.1)", border: "1px solid rgba(251,146,60,0.35)", color: "#fdba74", fontSize: 12, fontWeight: 500, cursor: playing ? "not-allowed" : "pointer", opacity: playing ? 0.4 : 1 }}>▶ 模拟生成</button>
      </div>

      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        模型生成每个新<Tip t="Token">token</Tip>时需要回顾之前所有内容。KV Cache缓存历史计算结果避免重复计算，但代价是显存持续增长。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {/* Token sequence */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>已生成 {len} 个 token：</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
            {Array.from({ length: len }).map((_, i) => (
              <div key={i} style={{
                width: 22, height: 22, borderRadius: 3, display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 8, fontWeight: 600, transition: "all 0.2s",
                background: i === len - 1 ? "#fb923c" : "rgba(251,146,60,0.2)",
                color: i === len - 1 ? "#fff" : "#fb923c",
                border: i === len - 1 ? "1px solid #fb923c" : "1px solid rgba(251,146,60,0.15)",
                boxShadow: i === len - 1 ? "0 0 8px rgba(251,146,60,0.3)" : "none",
              }}>
                {i + 1}
              </div>
            ))}
            {len < MAX && <div style={{ width: 22, height: 22, borderRadius: 3, border: "1px dashed rgba(251,146,60,0.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#475569" }}>?</div>}
          </div>
        </div>

        {/* KV Cache growth */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>KV Cache 注意力范围（生成第 {len} 个token时需要回看所有历史）：</div>
          <div style={{ display: "flex", gap: 1 }}>
            {Array.from({ length: len }).map((_, i) => (
              <div key={i} style={{
                flex: 1, height: 20, maxWidth: 20, borderRadius: 2,
                background: `rgba(251,146,60,${0.15 + (i / len) * 0.6})`,
                transition: "all 0.2s",
              }} />
            ))}
          </div>
          <div style={{ fontSize: 10, color: "#475569", marginTop: 4 }}>每个新token都要与所有历史token做注意力计算 → 长对话越来越慢</div>
        </div>

        {/* Memory bar */}
        <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>显存占用示意（7B模型 FP16）：</div>
        <div style={{ height: 28, background: "#0f172a", borderRadius: 4, overflow: "hidden", display: "flex", position: "relative" }}>
          <div style={{ width: "55%", background: "linear-gradient(90deg, #3b82f6, #60a5fa)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", fontWeight: 500 }}>
            模型参数 ~14GB
          </div>
          <div style={{ width: `${Math.min(40, len * 2)}%`, background: "linear-gradient(90deg, #ea580c, #fb923c)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", fontWeight: 500, transition: "width 0.3s" }}>
            KV Cache
          </div>
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#475569" }}>
            剩余
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#475569", marginTop: 4 }}>
          <span>0 GB</span><span>80 GB (H100)</span>
        </div>

        <div style={{ marginTop: 12, padding: 10, borderRadius: 6, background: "rgba(251,146,60,0.05)", border: "1px solid rgba(251,146,60,0.15)", fontSize: 12, color: "rgba(251,191,36,0.8)", lineHeight: 1.6 }}>
          💡 以128K上下文的70B模型为例，单用户的KV Cache就可能占用数十GB显存。这就是为什么同时服务多用户时显存会成为瓶颈。
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. BATCHING STRATEGIES
// ============================================================================
function BatchingStrategies() {
  const [mode, setMode] = useState("static");
  const [tick, setTick] = useState(-1);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);

  const run = () => {
    setTick(-1); setRunning(true);
    let t = -1;
    timer.current = setInterval(() => {
      t++; setTick(t);
      if (t >= 11) { clearInterval(timer.current); setRunning(false); }
    }, 400);
  };

  const reset = () => { clearInterval(timer.current); setTick(-1); setRunning(false); };

  // Request arrivals and lengths
  const reqs = [
    { id: "A", arrive: 0, len: 4, color: "#60a5fa" },
    { id: "B", arrive: 1, len: 6, color: "#34d399" },
    { id: "C", arrive: 3, len: 3, color: "#fbbf24" },
    { id: "D", arrive: 5, len: 5, color: "#f87171" },
    { id: "E", arrive: 7, len: 4, color: "#a78bfa" },
  ];

  // Static: waits for batch window, processes together, all wait for longest
  const staticSchedule = (req, t) => {
    if (t < 2) return "wait"; // batch window
    if (t >= 2 && t < 2 + 6) return "run"; // all run for max length (6)
    return "done";
  };

  // Dynamic: small window, then run
  const dynamicSchedule = (req, t) => {
    if (req.arrive <= 1) {
      if (t < 1) return "wait";
      if (t >= 1 && t < 1 + req.len) return "run";
      return "done";
    }
    if (req.arrive <= 4) {
      if (t < req.arrive) return "none";
      if (t < 4) return "wait";
      if (t >= 4 && t < 4 + req.len) return "run";
      return "done";
    }
    if (t < req.arrive) return "none";
    if (t < 7) return "wait";
    if (t >= 7 && t < 7 + req.len) return "run";
    return "done";
  };

  // Continuous: start immediately, finish when done, new reqs join anytime
  const contSchedule = (req, t) => {
    if (t < req.arrive) return "none";
    if (t >= req.arrive && t < req.arrive + req.len) return "run";
    return "done";
  };

  const getSchedule = mode === "static" ? staticSchedule : mode === "dynamic" ? dynamicSchedule : contSchedule;

  const modeInfo = {
    static: { title: "Static Batching", desc: "凑齐一批请求后一起处理。所有请求同时开始、同时结束（按最长的等）。简单但浪费严重——短请求被迫等长请求。" },
    dynamic: { title: "Dynamic Batching", desc: "设短暂等待窗口，窗口内请求合成一批。比静态好，但仍有空闲浪费。" },
    continuous: { title: "Continuous Batching", desc: "最先进：已完成的请求随时退出，新请求随时加入，GPU永远不闲着。vLLM/TGI等框架均采用。" },
  };

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>
        <Tip t="Batching">Batching</Tip> 批处理策略对比
      </h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 14px" }}>
        如何安排多个用户请求以最大化GPU利用率？选择策略查看时间线：
      </p>

      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {Object.keys(modeInfo).map(k => (
          <button key={k} onClick={() => { reset(); setMode(k); }} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: "pointer",
            background: mode === k ? "rgba(251,146,60,0.1)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${mode === k ? "rgba(251,146,60,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: mode === k ? "#fdba74" : "#64748b",
          }}>{modeInfo[k].title}</button>
        ))}
        <button onClick={run} disabled={running} style={{ marginLeft: "auto", padding: "5px 14px", borderRadius: 6, background: "rgba(251,146,60,0.1)", border: "1px solid rgba(251,146,60,0.35)", color: "#fdba74", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>▶</button>
      </div>

      <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12, lineHeight: 1.5 }}>{modeInfo[mode].desc}</div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16, overflowX: "auto" }}>
        {/* Time header */}
        <div style={{ display: "grid", gridTemplateColumns: "50px repeat(12, 36px)", gap: 2, marginBottom: 4 }}>
          <div style={{ fontSize: 10, color: "#475569" }}>时间→</div>
          {Array.from({ length: 12 }).map((_, t) => (
            <div key={t} style={{ fontSize: 9, color: tick === t ? "#fb923c" : "#334155", textAlign: "center", fontWeight: tick === t ? 600 : 400 }}>T{t}</div>
          ))}
        </div>

        {/* Request rows */}
        {reqs.map(req => (
          <div key={req.id} style={{ display: "grid", gridTemplateColumns: "50px repeat(12, 36px)", gap: 2, marginBottom: 2 }}>
            <div style={{ fontSize: 11, color: req.color, fontWeight: 600, display: "flex", alignItems: "center" }}>
              请求 {req.id}
            </div>
            {Array.from({ length: 12 }).map((_, t) => {
              const st = getSchedule(req, t);
              const isPast = tick >= t;
              const isCurrent = tick === t;
              const bg = st === "run" && isPast ? req.color + (isCurrent ? "cc" : "55")
                : st === "wait" && isPast ? "rgba(251,191,36,0.15)"
                : st === "done" && isPast ? "rgba(51,65,85,0.1)"
                : "rgba(30,41,59,0.15)";
              return (
                <div key={t} style={{
                  height: 24, borderRadius: 3, transition: "all 0.2s",
                  background: bg,
                  border: isCurrent && st === "run" ? `1px solid ${req.color}` : "1px solid transparent",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 8, color: st === "run" && isPast ? "#fff" : st === "wait" && isPast ? "#fbbf24" : "#334155",
                }}>
                  {st === "run" ? "▪" : st === "wait" ? "⏳" : st === "done" && isPast ? "✓" : ""}
                </div>
              );
            })}
          </div>
        ))}

        <div style={{ display: "flex", gap: 12, marginTop: 10, fontSize: 10 }}>
          <span style={{ color: "#64748b" }}>▪ 执行中</span>
          <span style={{ color: "#fbbf24" }}>⏳ 等待</span>
          <span style={{ color: "#475569" }}>✓ 完成</span>
          <span style={{ color: "#334155" }}>□ 空闲</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. QUANTIZATION
// ============================================================================
function Quantization() {
  const [sel, setSel] = useState("fp16");
  const formats = [
    { id: "fp32", label: "FP32", bits: 32, size: "100%", quality: 100, speed: 1, color: "#60a5fa", desc: "全精度，训练原始格式。精度最高但体积最大速度最慢。" },
    { id: "fp16", label: "FP16/BF16", bits: 16, size: "50%", quality: 99, speed: 2, color: "#34d399", desc: "半精度，AI训练主流格式。精度几乎无损，速度翻倍。" },
    { id: "int8", label: "INT8", bits: 8, size: "25%", quality: 96, speed: 4, color: "#fbbf24", desc: "8位整数量化，推理常用。模型缩小4倍，精度轻微下降。" },
    { id: "int4", label: "INT4", bits: 4, size: "12.5%", quality: 90, speed: 6, color: "#fb923c", desc: "4位量化，激进压缩。体积缩小8倍，精度有可感知下降但通常可接受。GGUF/GPTQ常用。" },
  ];

  const cur = formats.find(f => f.id === sel);

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}><Tip t="量化">量化</Tip> Quantization</h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        用更少的位数表示参数，像把高清照片压缩成缩略图。选择精度格式查看对比：
      </p>

      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {formats.map(f => (
          <button key={f.id} onClick={() => setSel(f.id)} style={{
            padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: "pointer",
            background: sel === f.id ? `${f.color}15` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === f.id ? f.color + "55" : "rgba(51,65,85,0.3)"}`,
            color: sel === f.id ? f.color : "#64748b",
          }}>{f.label} ({f.bits}bit)</button>
        ))}
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {/* Bit representation */}
        <div style={{ marginBottom: 16, textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "#64748b", marginBottom: 6 }}>一个参数占用的位数：</div>
          <div style={{ display: "flex", justifyContent: "center", gap: 2, flexWrap: "wrap" }}>
            {Array.from({ length: 32 }).map((_, i) => (
              <div key={i} style={{
                width: 14, height: 20, borderRadius: 2, transition: "all 0.3s",
                background: i < cur.bits ? cur.color : "rgba(51,65,85,0.2)",
                opacity: i < cur.bits ? 0.7 : 0.15,
              }} />
            ))}
          </div>
          <div style={{ fontSize: 11, color: cur.color, marginTop: 4 }}>{cur.bits} bits → 模型体积 {cur.size}</div>
        </div>

        {/* Metrics bars */}
        {[
          { label: "模型体积", value: cur.bits / 32 * 100, unit: cur.size },
          { label: "推理精度", value: cur.quality, unit: `${cur.quality}%` },
          { label: "推理速度", value: cur.speed / 6 * 100, unit: `${cur.speed}x` },
        ].map((m, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <span style={{ width: 60, fontSize: 11, color: "#94a3b8", textAlign: "right", flexShrink: 0 }}>{m.label}</span>
            <div style={{ flex: 1, height: 12, background: "#0f172a", borderRadius: 3, overflow: "hidden" }}>
              <div style={{ height: "100%", borderRadius: 3, background: cur.color, opacity: 0.6, transition: "width 0.5s", width: `${m.value}%` }} />
            </div>
            <span style={{ fontSize: 11, color: cur.color, width: 40, flexShrink: 0 }}>{m.unit}</span>
          </div>
        ))}

        <div style={{ marginTop: 12, fontSize: 12, color: "#94a3b8", lineHeight: 1.6, padding: 10, borderRadius: 6, background: `${cur.color}08`, border: `1px solid ${cur.color}18` }}>
          {cur.desc}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. SPECULATIVE DECODING
// ============================================================================
function SpecDecode() {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);

  const run = () => {
    setStep(0); setRunning(true);
    let s = 0;
    timer.current = setInterval(() => {
      s++; setStep(s);
      if (s >= 5) { clearInterval(timer.current); setTimeout(() => setRunning(false), 500); }
    }, 900);
  };

  const draft = ["GPU", "是", "用", "于", "并"];
  const verify = [true, true, true, false, false]; // 前3个对了，后2个错了
  const correct = ["GPU", "是", "用", "来", "做"];

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="投机解码">投机解码</Tip> Speculative Decoding</h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(251,146,60,0.1)", border: "1px solid rgba(251,146,60,0.35)", color: "#fdba74", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>▶ 演示</button>
      </div>

      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        小模型快速猜多个token → 大模型一次性验证 → 猜对的直接用，猜错的重来。总体速度提升1.5-3倍。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {/* Step 1: Draft model generates */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
          <div style={{ padding: 12, borderRadius: 8, background: step >= 1 ? "rgba(167,139,250,0.06)" : "rgba(15,23,42,0.4)", border: `1px solid ${step >= 1 ? "rgba(167,139,250,0.25)" : "rgba(51,65,85,0.3)"}`, transition: "all 0.4s" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#a78bfa", marginBottom: 8 }}>🐇 草稿模型（小而快）</div>
            <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8 }}>快速猜 5 个 token：</div>
            <div style={{ display: "flex", gap: 4 }}>
              {draft.map((t, i) => (
                <div key={i} style={{
                  padding: "4px 8px", borderRadius: 4, fontSize: 12, fontWeight: 500, transition: "all 0.3s",
                  background: step >= 1 ? "rgba(167,139,250,0.15)" : "rgba(30,41,59,0.3)",
                  color: step >= 1 ? "#c4b5fd" : "#475569",
                  border: step >= 1 ? "1px solid rgba(167,139,250,0.3)" : "1px solid transparent",
                  opacity: step >= 1 ? 1 : 0.3,
                }}>{t}</div>
              ))}
            </div>
            {step >= 1 && <div style={{ fontSize: 10, color: "#a78bfa", marginTop: 6 }}>⚡ 5个token一步完成（小模型很快）</div>}
          </div>

          <div style={{ padding: 12, borderRadius: 8, background: step >= 2 ? "rgba(251,146,60,0.06)" : "rgba(15,23,42,0.4)", border: `1px solid ${step >= 2 ? "rgba(251,146,60,0.25)" : "rgba(51,65,85,0.3)"}`, transition: "all 0.4s" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#fb923c", marginBottom: 8 }}>🐘 目标模型（大而准）</div>
            <div style={{ fontSize: 11, color: "#64748b", marginBottom: 8 }}>一次性验证所有猜测：</div>
            <div style={{ display: "flex", gap: 4 }}>
              {draft.map((t, i) => (
                <div key={i} style={{
                  padding: "4px 8px", borderRadius: 4, fontSize: 12, fontWeight: 500, transition: "all 0.3s",
                  background: step >= 3 ? (verify[i] ? "rgba(52,211,153,0.2)" : "rgba(248,113,113,0.2)") : (step >= 2 ? "rgba(251,146,60,0.1)" : "rgba(30,41,59,0.3)"),
                  color: step >= 3 ? (verify[i] ? "#34d399" : "#f87171") : (step >= 2 ? "#fdba74" : "#475569"),
                  border: step >= 3 ? `1px solid ${verify[i] ? "rgba(52,211,153,0.4)" : "rgba(248,113,113,0.4)"}` : "1px solid transparent",
                  opacity: step >= 2 ? 1 : 0.3,
                }}>{step >= 3 ? (verify[i] ? "✓" : "✗") : t}</div>
              ))}
            </div>
            {step >= 3 && <div style={{ fontSize: 10, color: "#fb923c", marginTop: 6 }}>前3个正确 ✓，后2个需要重新生成</div>}
          </div>
        </div>

        {/* Final result */}
        {step >= 4 && (
          <div style={{ padding: 12, borderRadius: 8, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.2)" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#34d399", marginBottom: 6 }}>最终输出：</div>
            <div style={{ display: "flex", gap: 4 }}>
              {correct.map((t, i) => (
                <div key={i} style={{ padding: "4px 8px", borderRadius: 4, fontSize: 13, fontWeight: 600, background: "rgba(52,211,153,0.15)", color: "#34d399", border: "1px solid rgba(52,211,153,0.3)" }}>{t}</div>
              ))}
              <span style={{ color: "#475569", fontSize: 12, display: "flex", alignItems: "center" }}>...</span>
            </div>
            <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 8, lineHeight: 1.5 }}>
              传统方式需要5步生成5个token；投机解码只用了2步（草稿1步+验证1步）就确认了3个token，加速约 <span style={{ color: "#34d399", fontWeight: 600 }}>1.5x</span>
            </div>
          </div>
        )}

        {step >= 5 && (
          <div style={{ marginTop: 10, fontSize: 11, color: "#475569", lineHeight: 1.5 }}>
            实际场景中草稿模型准确率可达60-80%，整体加速1.5-3倍。关键：大模型验证是并行的，不比正常生成1个token慢。
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 7. MoE Architecture
// ============================================================================
function MoEViz() {
  const [activeExperts, setActiveExperts] = useState([]);
  const [tok, setTok] = useState(0);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);
  const EXPERTS = 8;
  const ACTIVE = 2;
  const TOKENS = 5;
  const colors = ["#22d3ee", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#f472b6", "#60a5fa", "#fb923c"];

  const run = () => {
    setTok(0); setActiveExperts([]); setRunning(true);
    let t = 0;
    timer.current = setInterval(() => {
      // Random 2 experts per token
      const exps = [];
      while (exps.length < ACTIVE) {
        const e = Math.floor(Math.random() * EXPERTS);
        if (!exps.includes(e)) exps.push(e);
      }
      setActiveExperts(exps);
      setTok(t + 1);
      t++;
      if (t >= TOKENS) { clearInterval(timer.current); setTimeout(() => setRunning(false), 600); }
    }, 800);
  };

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="MoE">MoE</Tip> 混合专家模型</h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(251,146,60,0.1)", border: "1px solid rgba(251,146,60,0.35)", color: "#fdba74", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>▶ 演示</button>
      </div>

      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        8个专家子网络，每个token只激活其中2个。总参数大（如1.8T）但每次实际计算量小（相当于一个中等模型）。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {/* Router */}
        <div style={{ textAlign: "center", marginBottom: 12 }}>
          <div style={{ display: "inline-block", padding: "6px 16px", borderRadius: 6, background: "rgba(251,191,36,0.1)", border: "1px solid rgba(251,191,36,0.3)", fontSize: 12, color: "#fbbf24", fontWeight: 500 }}>
            🧭 Router 路由器 {tok > 0 && `· Token ${tok}`}
          </div>
          {tok > 0 && <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>选中专家: {activeExperts.map(e => `E${e}`).join(" + ")}</div>}
        </div>

        {/* Experts grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {Array.from({ length: EXPERTS }).map((_, i) => {
            const active = activeExperts.includes(i);
            return (
              <div key={i} style={{
                padding: 12, borderRadius: 8, textAlign: "center", transition: "all 0.3s",
                background: active ? `${colors[i]}15` : "rgba(30,41,59,0.3)",
                border: `1px solid ${active ? colors[i] + "55" : "rgba(51,65,85,0.25)"}`,
                transform: active ? "scale(1.05)" : "scale(0.97)",
                boxShadow: active ? `0 0 16px ${colors[i]}20` : "none",
                opacity: active ? 1 : 0.4,
              }}>
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: `${colors[i]}${active ? "55" : "20"}`, margin: "0 auto 6px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: colors[i], fontWeight: 600 }}>
                  E{i}
                </div>
                <div style={{ fontSize: 10, color: active ? colors[i] : "#475569" }}>
                  {active ? "🔥 激活" : "💤 休眠"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#fb923c" }}>8</div>
            <div style={{ fontSize: 11, color: "#64748b" }}>总专家数</div>
          </div>
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#34d399" }}>2</div>
            <div style={{ fontSize: 11, color: "#64748b" }}>每次激活数</div>
          </div>
        </div>

        <div style={{ marginTop: 12, fontSize: 11, color: "#475569", lineHeight: 1.6 }}>
          举例：Mixtral 8x7B 总共有8个7B专家（约46.7B参数），但每次只用2个（约12.9B活跃参数），兼顾大容量和低计算量。推理时的挑战是所有专家权重都需要装进显存。
        </div>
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
          <span style={{ color: "#fb923c", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>Phase 3</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["basics", "推理基础"], ["optimize", "优化技术"], ["arch", "模型架构"], ["glossary", "术语表"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(rgba(251,146,60,0.15) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "25%", left: "15%", width: 320, height: 320, background: "rgba(251,146,60,0.06)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "20%", width: 280, height: 280, background: "rgba(52,211,153,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 780 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(251,146,60,0.3)", background: "rgba(251,146,60,0.05)", color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#fb923c", borderRadius: "50%", display: "inline-block" }} /> Phase 3 · 推理集群
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 56px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #fb923c, #fbbf24, #34d399)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI 推理集群</span><br />
          <span style={{ color: "#e2e8f0" }}>与优化技术</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 560, margin: "0 auto 36px", lineHeight: 1.7 }}>
          当你和ChatGPT对话时，背后的GPU集群如何高效地为你生成回答？了解KV Cache、批处理、量化和投机解码等核心推理技术。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "推理基础", id: "basics", i: "🔬" }, { l: "优化技术", id: "optimize", i: "⚡" }, { l: "模型架构", id: "arch", i: "🧠" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · Phase 3</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#fdba74", fontWeight: 600, fontSize: 14 }}>{k}</span>
              <span style={{ color: "#64748b", fontSize: 11 }}>{v.en}</span>
            </div>
            <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: 0 }}>{v.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ============================================================================
// MAIN APP
// ============================================================================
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

      <section id="basics" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 推理基础</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>AI 推理是怎么工作的？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          你每次向大模型提问，背后经历了 Prefill（理解问题）和 Decode（生成回答）两个阶段。KV Cache 是加速推理的关键但也是显存的最大消耗者。
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <InferVsTrain />
          <PrefillDecode />
          <KVCacheViz />
          <BatchingStrategies />
        </div>
      </section>

      <Div />

      <section id="optimize" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 优化技术</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>如何让推理更快更省？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          量化压缩模型体积、投机解码加速生成——这些技术让大模型推理在实际部署中变得可行：
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Quantization />
          <SpecDecode />
        </div>
      </section>

      <Div />

      <section id="arch" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#fb923c", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 模型架构</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>MoE：大参数，小计算</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          混合专家模型让大模型可以在不成比例增加计算量的情况下扩展参数规模：
        </p>
        <MoEViz />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · Phase 3: 推理集群与优化技术</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>← Phase 2: 训练集群 | Phase 4: 芯片Die Map拆解 →</p>
      </footer>
    </div>
  );
}
