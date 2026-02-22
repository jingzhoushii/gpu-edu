import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  "数据并行": { en: "Data Parallelism", desc: "每块GPU放一份完整模型副本，各自处理不同数据，然后同步梯度。像10个学生各读不同的书，再互相分享笔记。" },
  "模型并行": { en: "Model Parallelism", desc: "模型太大一块GPU放不下，拆分到多块GPU上。像一篇长文拆成几段分给不同人看。" },
  "张量并行": { en: "Tensor Parallelism", desc: "把单层的矩阵运算拆到多块GPU同时计算。要求GPU间有极高带宽互联（如NVLink）。" },
  "流水线并行": { en: "Pipeline Parallelism", desc: "按层切分模型，不同层放不同GPU，数据像流水线一样依次经过。减少气泡（空闲）是关键。" },
  "AllReduce": { en: "AllReduce", desc: "所有GPU各有一份数据，先求和（Reduce），再把结果发给每块GPU。训练同步梯度的核心操作。" },
  "AllGather": { en: "AllGather", desc: "每块GPU各有一小块数据，操作完后每块GPU都拥有完整数据。" },
  NVLink: { en: "NVLink", desc: "NVIDIA GPU间高速直连通道，带宽是PCIe的数倍到十几倍，像GPU间的专用高速公路。" },
  InfiniBand: { en: "InfiniBand", desc: "数据中心超高速网络，延迟微秒级，带宽400-800Gbps，大规模AI训练集群首选。" },
  NVSwitch: { en: "NVSwitch", desc: "NVIDIA高速交换芯片，让多块GPU全速互通。没有它GPU间数据要绕路，有了它任意两块直达。" },
  DGX: { en: "DGX", desc: "NVIDIA AI服务器产品线，一台DGX H100含8块H100 GPU通过NVSwitch全互联，是集群的标准积木块。" },
  "3D并行": { en: "3D Parallelism", desc: "同时使用数据并行+张量并行+流水线并行，三个维度组合，训练千亿参数大模型的标准做法。" },
  梯度: { en: "Gradient", desc: "告诉你往哪调参数能让预测更准的数学量。像雾天山上脚下的坡度方向——沿最陡方向走最快到山脚。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(34,211,238,0.5)", color: "#67e8f9", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 268, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(6,182,212,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#22d3ee", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

// ============================================================================
// Shared styles
// ============================================================================
const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const secTitle = (num, label) => (
  <div style={{ marginBottom: 10 }}>
    <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>{num}</span>
  </div>
);

// ============================================================================
// 1. DATA PARALLELISM Animation
// ============================================================================
function DataParallel() {
  const [step, setStep] = useState(0); // 0=idle, 1=distribute, 2=compute, 3=allreduce, 4=sync
  const [running, setRunning] = useState(false);
  const timer = useRef(null);
  const GPUS = 4;
  const colors = ["#22d3ee", "#34d399", "#fbbf24", "#f87171"];
  const dataColors = ["#60a5fa", "#a78bfa", "#f472b6", "#fb923c"];

  const run = () => {
    setStep(0); setRunning(true);
    let s = 0;
    timer.current = setInterval(() => {
      s++;
      setStep(s);
      if (s >= 4) { clearInterval(timer.current); setTimeout(() => setRunning(false), 800); }
    }, 1200);
  };

  const labels = ["等待开始", "① 分发不同数据到各GPU", "② 各GPU独立前向+反向传播", "③ AllReduce 同步梯度", "④ 所有GPU参数一致，进入下一轮"];

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="数据并行">数据并行</Tip> Data Parallelism</h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.35)", color: "#67e8f9", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>
          ▶ 演示
        </button>
      </div>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        每块GPU持有完整模型副本，处理不同的训练数据，然后通过 <Tip t="AllReduce">AllReduce</Tip> 同步<Tip t="梯度">梯度</Tip>。
      </p>

      {/* Animation area */}
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20, minHeight: 200, position: "relative" }}>
        {/* GPU boxes */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${GPUS}, 1fr)`, gap: 12 }}>
          {Array.from({ length: GPUS }).map((_, i) => (
            <div key={i} style={{ borderRadius: 8, border: `1px solid ${colors[i]}44`, background: `${colors[i]}08`, padding: 12, textAlign: "center", transition: "all 0.5s", transform: step >= 2 ? "scale(1.02)" : "scale(1)", boxShadow: step === 2 ? `0 0 20px ${colors[i]}20` : "none" }}>
              <div style={{ fontSize: 11, color: colors[i], fontWeight: 600, marginBottom: 8 }}>GPU {i}</div>
              {/* Model icon */}
              <div style={{ width: 40, height: 28, margin: "0 auto 6px", borderRadius: 4, background: `${colors[i]}25`, border: `1px solid ${colors[i]}40`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: colors[i] }}>模型</div>
              {/* Data block */}
              <div style={{ height: 20, borderRadius: 3, transition: "all 0.6s", background: step >= 1 ? dataColors[i] : "rgba(51,65,85,0.3)", opacity: step >= 1 ? 0.8 : 0.3, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: step >= 1 ? "#fff" : "#475569" }}>
                {step >= 1 ? `数据 ${i + 1}` : "—"}
              </div>
              {/* Gradient */}
              {step >= 2 && (
                <div style={{ marginTop: 6, height: 14, borderRadius: 2, background: `${colors[i]}30`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, color: colors[i], transition: "all 0.4s" }}>
                  ∇ 梯度
                </div>
              )}
            </div>
          ))}
        </div>

        {/* AllReduce arrows */}
        {step >= 3 && (
          <div style={{ position: "relative", height: 40, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 8 }}>
            <div style={{ position: "absolute", width: "80%", height: 2, background: "linear-gradient(90deg, #22d3ee, #34d399, #fbbf24, #f87171)", borderRadius: 1, opacity: 0.6 }} />
            <div style={{ position: "relative", zIndex: 2, background: "rgba(15,23,42,0.9)", border: "1px solid rgba(6,182,212,0.4)", borderRadius: 6, padding: "4px 12px", fontSize: 11, color: "#22d3ee", fontWeight: 600 }}>
              AllReduce ⇄
            </div>
          </div>
        )}

        {/* Sync complete */}
        {step >= 4 && (
          <div style={{ textAlign: "center", marginTop: 8, fontSize: 12, color: "#34d399", fontWeight: 500 }}>
            ✓ 梯度同步完成，所有GPU参数一致
          </div>
        )}
      </div>

      <div style={{ marginTop: 12, fontSize: 12, color: step > 0 ? "#67e8f9" : "#475569", fontWeight: 500, minHeight: 18, transition: "color 0.3s" }}>
        {labels[step]}
      </div>
    </div>
  );
}

// ============================================================================
// 2. PIPELINE PARALLELISM Animation
// ============================================================================
function PipelineParallel() {
  const [tick, setTick] = useState(-1);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);
  const STAGES = 4;
  const MICROBATCHES = 6;
  const stageColors = ["#22d3ee", "#34d399", "#fbbf24", "#f87171"];

  const run = () => {
    setTick(-1); setRunning(true);
    let t = -1;
    timer.current = setInterval(() => {
      t++;
      setTick(t);
      if (t >= MICROBATCHES + STAGES) { clearInterval(timer.current); setTimeout(() => setRunning(false), 600); }
    }, 600);
  };

  // Pipeline schedule: microbatch m enters stage s at tick m+s
  const isActive = (stage, t, mb) => t === mb + stage;
  const getActiveMB = (stage, t) => { for (let mb = 0; mb < MICROBATCHES; mb++) { if (isActive(stage, t, mb)) return mb; } return -1; };

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="流水线并行">流水线并行</Tip> Pipeline Parallelism</h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.35)", color: "#67e8f9", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>
          ▶ 演示
        </button>
      </div>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        模型按层切成4段，数据分成微批次像流水线一样依次经过。灰色区域是"气泡"（GPU空闲）。
      </p>

      {/* Timeline grid */}
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16, overflowX: "auto" }}>
        {/* Header: time ticks */}
        <div style={{ display: "grid", gridTemplateColumns: `80px repeat(${MICROBATCHES + STAGES}, 44px)`, gap: 2, marginBottom: 4 }}>
          <div style={{ fontSize: 10, color: "#475569" }}>时间 →</div>
          {Array.from({ length: MICROBATCHES + STAGES }).map((_, t) => (
            <div key={t} style={{ fontSize: 9, color: tick === t ? "#22d3ee" : "#334155", textAlign: "center", fontWeight: tick === t ? 600 : 400 }}>T{t}</div>
          ))}
        </div>

        {/* Stage rows */}
        {Array.from({ length: STAGES }).map((_, s) => (
          <div key={s} style={{ display: "grid", gridTemplateColumns: `80px repeat(${MICROBATCHES + STAGES}, 44px)`, gap: 2, marginBottom: 2 }}>
            <div style={{ fontSize: 11, color: stageColors[s], fontWeight: 600, display: "flex", alignItems: "center" }}>
              GPU {s} · L{s}
            </div>
            {Array.from({ length: MICROBATCHES + STAGES }).map((_, t) => {
              const mb = getActiveMB(s, t);
              const mbAny = mb >= 0;
              const isPast = tick >= t;
              const isCurrent = tick === t && mbAny;
              const mbColors = ["#60a5fa", "#a78bfa", "#f472b6", "#fb923c", "#34d399", "#22d3ee"];
              return (
                <div key={t} style={{
                  height: 28, borderRadius: 3, transition: "all 0.3s",
                  background: isPast && mbAny ? mbColors[mb] + (isCurrent ? "cc" : "55") : (isPast ? "rgba(51,65,85,0.15)" : "rgba(30,41,59,0.2)"),
                  border: isCurrent ? `1px solid ${mbColors[mb]}` : "1px solid transparent",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 9, color: isPast && mbAny ? "#fff" : "#334155",
                  boxShadow: isCurrent ? `0 0 8px ${mbColors[mb]}40` : "none",
                  transform: isCurrent ? "scale(1.1)" : "scale(1)",
                }}>
                  {mbAny ? `M${mb}` : ""}
                </div>
              );
            })}
          </div>
        ))}

        {/* Legend */}
        <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
          {Array.from({ length: MICROBATCHES }).map((_, i) => {
            const mbColors = ["#60a5fa", "#a78bfa", "#f472b6", "#fb923c", "#34d399", "#22d3ee"];
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{ width: 10, height: 10, borderRadius: 2, background: mbColors[i], opacity: 0.7 }} />
                <span style={{ fontSize: 10, color: "#64748b" }}>微批次 {i}</span>
              </div>
            );
          })}
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, background: "rgba(51,65,85,0.3)" }} />
            <span style={{ fontSize: 10, color: "#64748b" }}>气泡(空闲)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. TENSOR PARALLELISM Animation
// ============================================================================
function TensorParallel() {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);

  const run = () => {
    setStep(0); setRunning(true);
    let s = 0;
    timer.current = setInterval(() => {
      s++;
      setStep(s);
      if (s >= 4) { clearInterval(timer.current); setTimeout(() => setRunning(false), 600); }
    }, 1000);
  };

  const matrixCell = (val, color, active) => ({
    width: 28, height: 28, borderRadius: 3, display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 9, fontWeight: 600, color: active ? "#fff" : "#475569",
    background: active ? color : "rgba(30,41,59,0.4)",
    transition: "all 0.4s", transform: active ? "scale(1.05)" : "scale(1)",
    boxShadow: active ? `0 0 8px ${color}40` : "none",
  });

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: 0 }}><Tip t="张量并行">张量并行</Tip> Tensor Parallelism</h3>
        <button onClick={run} disabled={running} style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.35)", color: "#67e8f9", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>
          ▶ 演示
        </button>
      </div>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        把一个大矩阵乘法按列切分到2块GPU，各算一半，再通过 <Tip t="AllGather">AllGather</Tip> 拼接结果。需要 <Tip t="NVLink">NVLink</Tip> 高速互联。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, flexWrap: "wrap" }}>
          {/* Input matrix */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 6 }}>输入矩阵 X</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 2 }}>
              {Array.from({ length: 16 }).map((_, i) => (
                <div key={i} style={matrixCell("", "#60a5fa", step >= 1)} />
              ))}
            </div>
          </div>

          <div style={{ fontSize: 18, color: "#475569" }}>×</div>

          {/* Weight matrix split */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 6 }}>权重矩阵 W（拆分）</div>
            <div style={{ display: "flex", gap: 6 }}>
              <div>
                <div style={{ fontSize: 9, color: "#22d3ee", marginBottom: 3 }}>GPU 0</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 2 }}>
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} style={matrixCell("", "#22d3ee", step >= 2)} />
                  ))}
                </div>
              </div>
              <div style={{ width: 1, background: "rgba(251,191,36,0.3)" }} />
              <div>
                <div style={{ fontSize: 9, color: "#34d399", marginBottom: 3 }}>GPU 1</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 2 }}>
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} style={matrixCell("", "#34d399", step >= 2)} />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 18, color: "#475569" }}>=</div>

          {/* Output */}
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 10, color: "#94a3b8", marginBottom: 6 }}>
              {step >= 4 ? "AllGather 合并" : "各自计算结果"}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 2, transition: "all 0.4s", opacity: step >= 3 ? 1 : 0.2 }}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} style={matrixCell("", "#22d3ee", step >= 3)} />
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 2, transition: "all 0.4s", opacity: step >= 3 ? 1 : 0.2 }}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} style={matrixCell("", "#34d399", step >= 3)} />
                ))}
              </div>
            </div>
            {step >= 4 && <div style={{ marginTop: 6, fontSize: 10, color: "#fbbf24", fontWeight: 500 }}>⇄ AllGather 完成</div>}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 10, fontSize: 12, color: "#475569" }}>
        {["等待开始", "① 输入矩阵广播到所有GPU", "② 各GPU计算各自的权重列", "③ 各GPU得到部分结果", "④ AllGather合并为完整输出"][step]}
      </div>
    </div>
  );
}

// ============================================================================
// 4. COLLECTIVE COMMUNICATION
// ============================================================================
function CollectiveComm() {
  const [mode, setMode] = useState("allreduce");
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const timer = useRef(null);
  const GPUS = 4;
  const colors = ["#22d3ee", "#34d399", "#fbbf24", "#f87171"];

  const run = () => {
    setStep(0); setRunning(true);
    let s = 0;
    timer.current = setInterval(() => {
      s++; setStep(s);
      if (s >= 3) { clearInterval(timer.current); setTimeout(() => setRunning(false), 600); }
    }, 1000);
  };

  const configs = {
    allreduce: {
      title: "AllReduce",
      desc: "每块GPU有一份梯度 → 全部求和 → 结果发回每块GPU",
      before: (i) => [`G${i}:3`, `G${i}:5`, `G${i}:2`, `G${i}:1`][i],
      mid: () => "Σ = 11",
      after: () => "11",
    },
    allgather: {
      title: "AllGather",
      desc: "每块GPU各有一小块 → 收集后每块GPU都有完整数据",
      before: (i) => `块${i}`,
      mid: () => "收集中...",
      after: () => "块0|块1|块2|块3",
    },
    reducescatter: {
      title: "ReduceScatter",
      desc: "先求和，再把结果的不同部分分发给不同GPU",
      before: (i) => `[${[3, 5, 2, 1][i]}, ${[1, 3, 4, 2][i]}, ${[2, 1, 3, 5][i]}, ${[4, 2, 1, 3][i]}]`,
      mid: () => "Σ → 分片",
      after: (i) => `sum[${i}]=${[10, 11, 10, 11][i]}`,
    },
  };
  const cfg = configs[mode];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>集合通信原语</h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 14px" }}>
        多GPU之间交换数据的标准操作。选择一种查看动画演示：
      </p>

      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {Object.keys(configs).map(k => (
          <button key={k} onClick={() => { setStep(0); setRunning(false); clearInterval(timer.current); setMode(k); }} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: "pointer",
            background: mode === k ? "rgba(6,182,212,0.1)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${mode === k ? "rgba(6,182,212,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: mode === k ? "#67e8f9" : "#64748b",
          }}>{configs[k].title}</button>
        ))}
        <button onClick={run} disabled={running} style={{ marginLeft: "auto", padding: "5px 14px", borderRadius: 6, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.35)", color: "#67e8f9", fontSize: 12, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>▶</button>
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        <div style={{ fontSize: 11, color: "#64748b", textAlign: "center", marginBottom: 12 }}>{cfg.desc}</div>

        {/* GPU nodes in ring */}
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${GPUS}, 1fr)`, gap: 10 }}>
          {Array.from({ length: GPUS }).map((_, i) => (
            <div key={i} style={{ textAlign: "center", padding: 10, borderRadius: 8, border: `1px solid ${colors[i]}33`, background: `${colors[i]}08`, transition: "all 0.4s", boxShadow: step >= 2 ? `0 0 12px ${colors[i]}15` : "none" }}>
              <div style={{ fontSize: 11, color: colors[i], fontWeight: 600, marginBottom: 6 }}>GPU {i}</div>
              <div style={{ padding: "4px 6px", borderRadius: 4, background: "rgba(15,23,42,0.8)", fontSize: 10, color: step === 0 ? "#94a3b8" : step <= 1 ? colors[i] : "#34d399", fontWeight: 500, transition: "all 0.4s", minHeight: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>
                {step === 0 ? cfg.before(i) : step === 1 ? cfg.mid() : cfg.after(i)}
              </div>
            </div>
          ))}
        </div>

        {/* Communication arrows */}
        {step === 1 && (
          <div style={{ display: "flex", justifyContent: "center", margin: "10px 0 0" }}>
            <div style={{ padding: "3px 10px", borderRadius: 4, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.25)", fontSize: 10, color: "#22d3ee" }}>
              ⇄ 通信中...
            </div>
          </div>
        )}
        {step >= 2 && (
          <div style={{ textAlign: "center", marginTop: 8, fontSize: 11, color: "#34d399" }}>✓ {cfg.title} 完成</div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. 3D PARALLELISM OVERVIEW
// ============================================================================
function ThreeDParallel() {
  const [highlight, setHighlight] = useState(null);
  const dims = [
    { id: "dp", label: "数据并行", en: "Data Parallel", color: "#60a5fa", axis: "X轴", desc: "不同GPU组处理不同数据批次", icon: "📊" },
    { id: "tp", label: "张量并行", en: "Tensor Parallel", color: "#34d399", axis: "Y轴", desc: "同一层的矩阵运算拆分到组内GPU", icon: "🧮" },
    { id: "pp", label: "流水线并行", en: "Pipeline Parallel", color: "#fbbf24", axis: "Z轴", desc: "模型按层切分到不同节点", icon: "🔗" },
  ];

  // 3D cube representation as 2x2x2 grid
  const cubeNodes = [];
  for (let pp = 0; pp < 2; pp++) {
    for (let tp = 0; tp < 2; tp++) {
      for (let dp = 0; dp < 2; dp++) {
        cubeNodes.push({ pp, tp, dp, label: `G${pp * 4 + tp * 2 + dp}` });
      }
    }
  }

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}><Tip t="3D并行">3D 并行</Tip>：三维组合</h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        训练千亿参数大模型的标准方案：同时在三个维度上切分工作。悬停查看各维度说明。
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {/* Cube visualization */}
        <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, maxWidth: 220, margin: "0 auto" }}>
            {cubeNodes.map((n, i) => {
              const hl = highlight === "dp" ? (n.dp === 0 ? 0.3 : 1) : highlight === "tp" ? (n.tp === 0 ? 0.3 : 1) : highlight === "pp" ? (n.pp === 0 ? 0.3 : 1) : 0.7;
              const c = highlight === "dp" ? "#60a5fa" : highlight === "tp" ? "#34d399" : highlight === "pp" ? "#fbbf24" : "#94a3b8";
              return (
                <div key={i} style={{
                  padding: 8, borderRadius: 6, textAlign: "center", transition: "all 0.3s",
                  background: `${c}${Math.round(hl * 25).toString(16).padStart(2, "0")}`,
                  border: `1px solid ${c}${Math.round(hl * 60).toString(16).padStart(2, "0")}`,
                  opacity: hl < 0.5 ? 0.35 : 1,
                  transform: hl > 0.8 ? "scale(1.05)" : "scale(1)",
                }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: c }}>{n.label}</div>
                  <div style={{ fontSize: 8, color: "#475569", marginTop: 2 }}>
                    L{n.pp} · T{n.tp}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ textAlign: "center", fontSize: 10, color: "#475569", marginTop: 10 }}>8 GPUs = DP2 × TP2 × PP2</div>
        </div>

        {/* Dimension cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {dims.map(d => (
            <div key={d.id}
              onMouseEnter={() => setHighlight(d.id)}
              onMouseLeave={() => setHighlight(null)}
              style={{
                padding: 12, borderRadius: 8, cursor: "pointer", transition: "all 0.3s",
                background: highlight === d.id ? `${d.color}12` : "rgba(30,41,59,0.3)",
                border: `1px solid ${highlight === d.id ? d.color + "44" : "rgba(51,65,85,0.3)"}`,
              }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 16 }}>{d.icon}</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: d.color }}>{d.label}</div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>{d.en} · {d.axis}</div>
                </div>
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6, lineHeight: 1.5 }}>{d.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. CLUSTER TOPOLOGY
// ============================================================================
function ClusterTopology() {
  const [view, setView] = useState("intra");

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>集群拓扑结构</h3>
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        <button onClick={() => setView("intra")} style={{ padding: "5px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer", background: view === "intra" ? "rgba(6,182,212,0.1)" : "rgba(30,41,59,0.4)", border: `1px solid ${view === "intra" ? "rgba(6,182,212,0.4)" : "rgba(51,65,85,0.3)"}`, color: view === "intra" ? "#67e8f9" : "#64748b" }}>
          机内互联（NVLink + NVSwitch）
        </button>
        <button onClick={() => setView("inter")} style={{ padding: "5px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer", background: view === "inter" ? "rgba(6,182,212,0.1)" : "rgba(30,41,59,0.4)", border: `1px solid ${view === "inter" ? "rgba(6,182,212,0.4)" : "rgba(51,65,85,0.3)"}`, color: view === "inter" ? "#67e8f9" : "#64748b" }}>
          机间互联（InfiniBand）
        </button>
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {view === "intra" ? (
          <div>
            <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", marginBottom: 16 }}>
              <Tip t="DGX">DGX H100</Tip>：8块GPU通过4个 <Tip t="NVSwitch">NVSwitch</Tip> 全互联，任意两块GPU间 900 GB/s
            </div>
            {/* NVSwitch in center, 8 GPUs around */}
            <div style={{ position: "relative", maxWidth: 360, margin: "0 auto", height: 240 }}>
              {/* NVSwitch center */}
              <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 80, height: 36, borderRadius: 6, background: "rgba(251,191,36,0.15)", border: "1px solid rgba(251,191,36,0.4)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fbbf24", fontWeight: 600, zIndex: 2 }}>
                NVSwitch ×4
              </div>
              {/* 8 GPUs */}
              {Array.from({ length: 8 }).map((_, i) => {
                const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
                const rx = 140, ry = 95;
                const x = 50 + Math.cos(angle) * (rx / 360 * 100);
                const y = 50 + Math.sin(angle) * (ry / 240 * 100);
                return (
                  <div key={i} style={{
                    position: "absolute", left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)",
                    width: 48, height: 32, borderRadius: 6,
                    background: "rgba(6,182,212,0.12)", border: "1px solid rgba(6,182,212,0.35)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10, color: "#22d3ee", fontWeight: 600, zIndex: 2,
                  }}>
                    H100 {i}
                  </div>
                );
              })}
              {/* Connection lines (simplified) */}
              <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 1 }}>
                {Array.from({ length: 8 }).map((_, i) => {
                  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
                  const rx = 140, ry = 95;
                  const x = 180 + Math.cos(angle) * rx;
                  const y = 120 + Math.sin(angle) * ry;
                  return <line key={i} x1={180} y1={120} x2={x} y2={y} stroke="rgba(251,191,36,0.2)" strokeWidth={1} />;
                })}
              </svg>
            </div>
            <div style={{ textAlign: "center", marginTop: 8 }}>
              <span style={{ fontSize: 11, color: "#fbbf24", padding: "3px 8px", borderRadius: 4, background: "rgba(251,191,36,0.08)" }}>NVLink: 900 GB/s 双向</span>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", marginBottom: 16 }}>
              SuperPOD：多台DGX通过 <Tip t="InfiniBand">InfiniBand</Tip> 交换机互联
            </div>
            {/* Multi-node topology */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
              {Array.from({ length: 4 }).map((_, n) => (
                <div key={n} style={{ padding: 10, borderRadius: 8, border: "1px solid rgba(51,65,85,0.4)", background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: "#60a5fa", marginBottom: 8 }}>Node {n}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 2 }}>
                    {Array.from({ length: 8 }).map((_, g) => (
                      <div key={g} style={{ width: 14, height: 14, borderRadius: 2, background: "rgba(6,182,212,0.2)", border: "1px solid rgba(6,182,212,0.15)" }} />
                    ))}
                  </div>
                  <div style={{ fontSize: 9, color: "#475569", marginTop: 4 }}>8× H100</div>
                </div>
              ))}
            </div>
            {/* IB switch */}
            <div style={{ display: "flex", justifyContent: "center", margin: "12px 0" }}>
              <div style={{ padding: "6px 16px", borderRadius: 6, background: "rgba(167,139,250,0.1)", border: "1px solid rgba(167,139,250,0.3)", fontSize: 11, color: "#a78bfa", fontWeight: 500 }}>
                InfiniBand Switch · 400 Gbps × 8 ports
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "center", gap: 16, fontSize: 11 }}>
              <span style={{ color: "#a78bfa" }}>IB: 400 Gbps</span>
              <span style={{ color: "#475569" }}>vs</span>
              <span style={{ color: "#fbbf24" }}>NVLink: 900 GB/s</span>
              <span style={{ color: "#475569" }}>vs</span>
              <span style={{ color: "#64748b" }}>PCIe 5.0: 128 GB/s</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 7. DGX SUPERPOD
// ============================================================================
function SuperPod() {
  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>典型集群：DGX SuperPOD</h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        NVIDIA的大规模AI训练集群参考架构。由多台DGX服务器+InfiniBand网络组成。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {/* Rack visualization */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 16 }}>
          {Array.from({ length: 4 }).map((_, r) => (
            <div key={r} style={{ border: "1px solid rgba(51,65,85,0.4)", borderRadius: 8, padding: 8, background: "rgba(15,23,42,0.4)" }}>
              <div style={{ fontSize: 10, color: "#64748b", textAlign: "center", marginBottom: 6 }}>机架 {r}</div>
              {Array.from({ length: 4 }).map((_, s) => (
                <div key={s} style={{ display: "flex", gap: 1, marginBottom: 2, justifyContent: "center" }}>
                  {Array.from({ length: 8 }).map((_, g) => (
                    <div key={g} style={{ width: 8, height: 12, borderRadius: 1, background: `hsl(${190 + r * 30}, 70%, ${40 + g * 3}%)`, opacity: 0.7 }} />
                  ))}
                </div>
              ))}
              <div style={{ fontSize: 8, color: "#475569", textAlign: "center", marginTop: 4 }}>4 × DGX = 32 GPU</div>
            </div>
          ))}
        </div>

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
          {[
            { label: "GPU 总数", value: "128×H100", color: "#22d3ee" },
            { label: "总算力", value: "~127 PFLOPS", color: "#34d399" },
            { label: "总显存", value: "10.2 TB", color: "#fbbf24" },
            { label: "总功耗", value: "~120 kW", color: "#f87171" },
          ].map((s, i) => (
            <div key={i} style={{ textAlign: "center", padding: 10, borderRadius: 6, background: `${s.color}08`, border: `1px solid ${s.color}22` }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// NAVIGATION
// ============================================================================
function Nav({ go }) {
  const [s, setS] = useState(false);
  useEffect(() => { const h = () => setS(window.scrollY > 50); window.addEventListener("scroll", h); return () => window.removeEventListener("scroll", h); }, []);
  return (
    <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, transition: "all 0.3s", background: s ? "rgba(2,6,23,0.92)" : "transparent", backdropFilter: s ? "blur(12px)" : "none", borderBottom: s ? "1px solid rgba(30,41,59,0.5)" : "1px solid transparent" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => go("top")} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#22d3ee", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>Phase 2</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["parallel", "并行策略"], ["collective", "集合通信"], ["topology", "集群拓扑"], ["glossary", "术语表"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={{ background: "none", border: "none", color: "#64748b", fontSize: 12, cursor: "pointer" }}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

// ============================================================================
// HERO
// ============================================================================
function Hero({ go }) {
  return (
    <section style={{ position: "relative", minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(rgba(6,182,212,0.15) 1px, transparent 1px)", backgroundSize: "30px 30px" }} />
      <div style={{ position: "absolute", top: "30%", right: "15%", width: 300, height: 300, background: "rgba(167,139,250,0.06)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 780 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(167,139,250,0.3)", background: "rgba(167,139,250,0.05)", color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#a78bfa", borderRadius: "50%", display: "inline-block" }} /> Phase 2 · 训练集群
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 56px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #a78bfa, #60a5fa, #34d399)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI 训练集群</span><br />
          <span style={{ color: "#e2e8f0" }}>并行策略可视化</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 560, margin: "0 auto 36px", lineHeight: 1.7 }}>
          训练大模型需要成百上千块GPU协同工作。了解数据并行、流水线并行、张量并行如何将一个巨大任务分配给GPU集群。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "并行策略", id: "parallel", i: "⚡" }, { l: "集合通信", id: "collective", i: "🔄" }, { l: "集群拓扑", id: "topology", i: "🖥️" }].map(x => (
            <button key={x.id} onClick={() => go(x.id)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 18px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.6)", color: "#cbd5e1", fontSize: 14, cursor: "pointer" }}>
              <span>{x.i}</span><span>{x.l}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// GLOSSARY
// ============================================================================
function GlossarySection() {
  const [q, setQ] = useState("");
  const items = Object.entries(G).filter(([k, v]) => { const s = q.toLowerCase(); return k.toLowerCase().includes(s) || k.includes(q) || v.en.toLowerCase().includes(s) || v.desc.includes(q); });
  return (
    <section id="glossary" style={{ padding: "60px 24px", maxWidth: 760, margin: "0 auto" }}>
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · Phase 2</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#67e8f9", fontWeight: 600, fontSize: 14 }}>{k}</span>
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
// MAIN
// ============================================================================
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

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

      {/* Parallel Strategies */}
      <section id="parallel" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 并行训练策略</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>如何让上千块 GPU 协同训练？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          单块GPU的显存和算力有限，训练大模型必须将工作分配到多块GPU上。以下是三种主流并行策略，点击"演示"观看动画：
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <DataParallel />
          <PipelineParallel />
          <TensorParallel />
          <ThreeDParallel />
        </div>
      </section>

      <Div />

      {/* Collective Communication */}
      <section id="collective" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 集合通信</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>GPU 之间如何交换数据？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          并行训练的核心挑战是GPU间的高效通信。以下是三种最常用的集合通信操作：
        </p>
        <CollectiveComm />
      </section>

      <Div />

      {/* Cluster Topology */}
      <section id="topology" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 集群架构</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>从单机到超级集群</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          机内用 <Tip t="NVLink">NVLink</Tip> + <Tip t="NVSwitch">NVSwitch</Tip> 高速互联，机间用 <Tip t="InfiniBand">InfiniBand</Tip> 组网：
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <ClusterTopology />
          <SuperPod />
        </div>
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · Phase 2: 训练集群与并行策略</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>← Phase 1: GPU基础架构 | Phase 3: 推理集群 →</p>
      </footer>
    </div>
  );
}
