import { useState, useEffect, useRef, useCallback } from "react";

const GLOSSARY = {
  GPU: { zh: "图形处理单元", en: "Graphics Processing Unit", desc: "最初为渲染游戏画面设计的芯片，特长是同时做大量简单计算。想象工厂里有几千个工人，每人只会做加减乘除，但同时开工速度惊人。" },
  CPU: { zh: "中央处理器", en: "Central Processing Unit", desc: "电脑的大脑，擅长处理复杂逻辑判断，像一个全能高级工程师，什么都会但只有几个人（核心），不适合大规模重复计算。" },
  SM: { zh: "流式多处理器", en: "Streaming Multiprocessor", desc: "GPU内部的车间。一块GPU由几十到上百个SM组成，每个SM有自己的计算单元和小型缓存。" },
  "CUDA Core": { zh: "CUDA核心", en: "CUDA Core", desc: "NVIDIA GPU中最基础的计算单元，每个可以执行一次简单的加法或乘法，就像车间里的工人。" },
  "Tensor Core": { zh: "张量核心", en: "Tensor Core", desc: "专门加速矩阵乘法的计算单元。如果CUDA Core是拿计算器的工人，Tensor Core就是直接能算整张表格的超级计算机。" },
  HBM: { zh: "高带宽内存", en: "High Bandwidth Memory", desc: "将多层内存芯片垂直堆叠后安装在GPU旁边，好比把仓库建在工厂隔壁，搬运速度极快。" },
  Warp: { zh: "线程束", en: "Warp", desc: "GPU执行指令的最小调度单位，32个线程组成，同一时刻执行相同指令但处理不同数据，像合唱团唱同一首歌的不同声部。" },
  NVLink: { zh: "NVLink高速互联", en: "NVLink", desc: "NVIDIA设计的GPU间高速直连通道，带宽是PCIe的数倍到十几倍，像两个工厂之间的专用高速公路。" },
  FLOPS: { zh: "每秒浮点运算次数", en: "Floating Point Ops/Sec", desc: "衡量芯片算力的单位。TFLOPS=万亿次/秒。AI芯片通常以FP16或INT8的FLOPS衡量。" },
  TDP: { zh: "热设计功耗", en: "Thermal Design Power", desc: "芯片满负载运行时消耗的电力/产生的热量，直接影响散热和电力成本。" },
  Die: { zh: "芯片裸片", en: "Die", desc: "去掉封装外壳后，里面那块指甲盖大小的硅片。Die Shot是用显微镜拍的芯片内部照片。" },
  VRAM: { zh: "显存", en: "Video RAM", desc: "GPU专用内存，存放正在处理的数据。显存大小决定能运行多大的AI模型。" },
  FP16: { zh: "半精度浮点", en: "Half Precision", desc: "用16位存一个小数，精度略低但够AI用，速度比FP32快一倍，是AI训练的主流精度格式。" },
  Chiplet: { zh: "芯粒", en: "Chiplet", desc: "把大芯片拆成几块小芯片分别制造后再封装在一起，良率更高成本更低。" },
};

const CHIPS = [
  { name: "H100 SXM", vendor: "NVIDIA", arch: "Hopper", process: "4nm", fp16: 989, fp8: 1979, mem: "80GB HBM3", bw: "3.35 TB/s", tdp: 700, clr: "#76b900" },
  { name: "H200 SXM", vendor: "NVIDIA", arch: "Hopper", process: "4nm", fp16: 989, fp8: 1979, mem: "141GB HBM3e", bw: "4.8 TB/s", tdp: 700, clr: "#76b900" },
  { name: "B200 SXM", vendor: "NVIDIA", arch: "Blackwell", process: "4nm", fp16: 2250, fp8: 4500, mem: "192GB HBM3e", bw: "8 TB/s", tdp: 1000, clr: "#76b900" },
  { name: "MI300X", vendor: "AMD", arch: "CDNA3", process: "5nm+6nm", fp16: 1307, fp8: 2615, mem: "192GB HBM3", bw: "5.3 TB/s", tdp: 750, clr: "#ed1c24" },
  { name: "Gaudi 3", vendor: "Intel", arch: "Gaudi", process: "5nm", fp16: 1835, fp8: 1835, mem: "128GB HBM2e", bw: "3.7 TB/s", tdp: 900, clr: "#0068b5" },
  { name: "TPU v5p", vendor: "Google", arch: "TPU", process: "-", fp16: 459, fp8: 918, mem: "95GB HBM2e", bw: "2.76 TB/s", tdp: 0, clr: "#4285f4" },
];

function Tip({ term, children }) {
  const [s, setS] = useState(false);
  const d = GLOSSARY[term];
  if (!d) return <span>{children || term}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }}
      onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)} onClick={() => setS(!s)}>
      <span style={{ borderBottom: "1px dashed rgba(34,211,238,0.5)", color: "#67e8f9", cursor: "help" }}>{children || term}</span>
      {s && <span style={{
        position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)",
        width: 272, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)",
        border: "1px solid rgba(6,182,212,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.5)", textAlign: "left",
      }}>
        <span style={{ display: "block", color: "#22d3ee", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{d.zh} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

function Hero({ go }) {
  return (
    <section style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: 0.12, backgroundImage: "linear-gradient(rgba(6,182,212,0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.2) 1px, transparent 1px)", backgroundSize: "60px 60px" }} />
      <div style={{ position: "absolute", top: "20%", left: "20%", width: 350, height: 350, background: "rgba(6,182,212,0.07)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "absolute", bottom: "25%", right: "18%", width: 300, height: 300, background: "rgba(16,185,129,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 780 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(6,182,212,0.3)", background: "rgba(6,182,212,0.05)", color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#22d3ee", borderRadius: "50%", display: "inline-block" }} /> Phase 1 · GPU 基础架构
        </div>
        <h1 style={{ fontSize: "clamp(36px, 7vw, 64px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #67e8f9, #60a5fa, #34d399)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>GPU 与 AI 芯片</span><br />
          <span style={{ color: "#e2e8f0" }}>可视化科普</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 17, maxWidth: 580, margin: "0 auto 40px", lineHeight: 1.7 }}>
          通过交互动画和通俗解释，带你从零理解 <Tip term="GPU">GPU</Tip> 的工作原理、内部架构以及它如何驱动当今的 AI 革命
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
          {[{ l: "CPU vs GPU", id: "cpu-vs-gpu", i: "⚡" }, { l: "GPU 内部结构", id: "gpu-arch", i: "🔬" }, { l: "显存层级", id: "memory", i: "📦" }, { l: "芯片对比", id: "compare", i: "📊" }].map(x => (
            <button key={x.id} onClick={() => go(x.id)} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.6)", color: "#cbd5e1", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>
              <span>{x.i}</span><span>{x.l}</span><span style={{ fontSize: 12, color: "#475569" }}>→</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function CpuVsGpu() {
  const [running, setRunning] = useState(false);
  const [cpuAct, setCpuAct] = useState([]);
  const [gpuAct, setGpuAct] = useState([]);
  const [cpuD, setCpuD] = useState(0);
  const [gpuD, setGpuD] = useState(0);
  const T = 64, CC = 4, GC = 32;
  const ref = useRef(null);

  const reset = () => { clearInterval(ref.current); setRunning(false); setCpuAct([]); setGpuAct([]); setCpuD(0); setGpuD(0); };
  const start = () => {
    reset();
    setTimeout(() => {
      setRunning(true);
      let ci = 0, gi = 0;
      ref.current = setInterval(() => {
        if (ci < T) { const a = []; for (let i = 0; i < Math.min(CC, T - ci); i++) a.push(ci + i); setCpuAct(a); ci += a.length; setCpuD(ci); } else setCpuAct([]);
        if (gi < T) { const a = []; for (let i = 0; i < Math.min(GC, T - gi); i++) a.push(gi + i); setGpuAct(a); gi += a.length; setGpuD(gi); } else setGpuAct([]);
        if (ci >= T && gi >= T) { clearInterval(ref.current); setRunning(false); }
      }, 500);
    }, 30);
  };

  const cell = (i, act, done, gpu) => {
    const on = act.includes(i), dn = i < done && !on;
    const c = gpu ? "#22d3ee" : "#fb923c";
    return { width: 26, height: 26, borderRadius: 3, transition: "all 0.25s", transform: on ? "scale(1.15)" : "scale(1)", background: on ? c : dn ? (gpu ? "rgba(6,182,212,0.22)" : "rgba(251,146,60,0.22)") : "rgba(30,41,59,0.5)", border: on || dn ? "none" : "1px solid rgba(51,65,85,0.35)", boxShadow: on ? `0 0 10px ${c}50` : "none" };
  };

  const Side = ({ label, cores, color, act, done, tag }) => (
    <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: `1px solid ${color}33` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <div style={{ width: 38, height: 38, borderRadius: 8, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", color, fontWeight: 700, fontSize: 15 }}>{tag}</div>
        <div><div style={{ color: `${color}cc`, fontWeight: 600, fontSize: 14 }}>{label} · {cores} 核心</div><div style={{ color: "#64748b", fontSize: 11 }}>每周期 {cores} 个任务</div></div>
        <span style={{ marginLeft: "auto", color, fontFamily: "monospace", fontSize: 13 }}>{done}/{T}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 3 }}>
        {Array.from({ length: T }).map((_, i) => <div key={i} style={cell(i, act, done, tag === "G")} />)}
      </div>
      <div style={{ marginTop: 10, height: 5, background: "#1e293b", borderRadius: 3, overflow: "hidden" }}>
        <div style={{ height: "100%", borderRadius: 3, background: `linear-gradient(90deg, ${color}, ${color}cc)`, transition: "width 0.4s", width: `${(done / T) * 100}%` }} />
      </div>
    </div>
  );

  return (
    <section id="cpu-vs-gpu" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 核心对比</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>
        <Tip term="CPU">CPU</Tip> vs <Tip term="GPU">GPU</Tip>：谁更适合 AI？
      </h2>
      <p style={{ color: "#94a3b8", maxWidth: 580, lineHeight: 1.7, marginBottom: 32 }}>
        CPU 像4个博士——能力全面但人少；GPU 像几千个小学生——只会简单算术但人多力量大。AI 训练的本质是海量简单矩阵运算，正是 GPU 的主场。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 28 }}>
        <Side label="CPU" cores={CC} color="#fb923c" act={cpuAct} done={cpuD} tag="C" />
        <Side label="GPU" cores={GC} color="#22d3ee" act={gpuAct} done={gpuD} tag="G" />
      </div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", marginBottom: 24 }}>
        <button onClick={start} disabled={running} style={{ padding: "10px 24px", borderRadius: 8, background: "rgba(6,182,212,0.1)", border: "1px solid rgba(6,182,212,0.4)", color: "#67e8f9", fontWeight: 500, fontSize: 14, cursor: running ? "not-allowed" : "pointer", opacity: running ? 0.4 : 1 }}>
          ▶ {cpuD > 0 && !running ? "重新运行" : "开始演示"}
        </button>
        <button onClick={reset} style={{ padding: "10px 24px", borderRadius: 8, background: "rgba(30,41,59,0.5)", border: "1px solid rgba(51,65,85,0.4)", color: "#94a3b8", fontWeight: 500, fontSize: 14, cursor: "pointer" }}>↺ 重置</button>
      </div>
      <div style={{ padding: 14, borderRadius: 8, background: "rgba(16,185,129,0.05)", border: "1px solid rgba(16,185,129,0.2)", fontSize: 13, color: "rgba(52,211,153,0.85)", lineHeight: 1.7 }}>
        <strong style={{ color: "#34d399" }}>💡 关键结论：</strong> 完成64个任务，CPU(4核)需要16轮，GPU(32核)只需2轮。真实GPU有数千核心，AI矩阵运算优势成百上千倍。
      </div>
    </section>
  );
}

function GpuArch() {
  const [sel, setSel] = useState(null);
  const units = [
    { id: "cuda", label: "CUDA Cores", n: "128个", c: "#22d3ee", desc: "基础计算单元，执行简单的浮点加法和乘法。一个SM中有128个CUDA Core并行工作。", span: 2 },
    { id: "tensor", label: "Tensor Cores", n: "4个", c: "#34d399", desc: "矩阵运算加速器，一次能完成4x4矩阵的乘加运算，AI训练的关键加速器。", span: 1 },
    { id: "l1", label: "L1/Shared Memory", n: "256KB", c: "#fbbf24", desc: "SM内最快的缓存，线程间共享数据的公告板。可灵活分配为L1缓存或共享内存。", span: 2 },
    { id: "reg", label: "Register File", n: "256KB", c: "#f87171", desc: "每个线程私有的超高速存储，访问延迟仅1个时钟周期，像手边的便签纸。", span: 1 },
    { id: "warp", label: "Warp Scheduler", n: "x4", c: "#a78bfa", desc: "调度器，负责将32个线程组成的Warp分配到执行单元上。", span: 1 },
    { id: "ldst", label: "Load/Store", n: "x32", c: "#60a5fa", desc: "负责从内存读取数据和写回结果的单元，是数据搬运工。", span: 2 },
  ];

  return (
    <section id="gpu-arch" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 内部解剖</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>
        <Tip term="SM">SM</Tip> 流式多处理器：GPU 的"车间"
      </h2>
      <p style={{ color: "#94a3b8", maxWidth: 580, lineHeight: 1.7, marginBottom: 32 }}>
        一块GPU由几十到上百个SM组成。点击区块了解功能（以Hopper架构为例）：
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 24 }}>
        <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.7)", border: "1px solid rgba(51,65,85,0.5)" }}>
          <div style={{ textAlign: "center", fontSize: 11, color: "#64748b", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 14 }}>SM · Streaming Multiprocessor</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            {units.map(u => (
              <button key={u.id} onClick={() => setSel(sel === u.id ? null : u.id)} style={{
                padding: 12, borderRadius: 8, textAlign: "left", cursor: "pointer", gridColumn: `span ${u.span}`,
                background: sel === u.id ? `${u.c}15` : "rgba(30,41,59,0.5)",
                border: `1px solid ${sel === u.id ? u.c + "55" : "rgba(51,65,85,0.35)"}`,
                transition: "all 0.2s", transform: sel === u.id ? "scale(1.02)" : "scale(1)",
              }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: u.c, marginBottom: 6 }} />
                <div style={{ fontSize: 12, fontWeight: 600, color: "#e2e8f0" }}>{u.label}</div>
                <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{u.n}</div>
              </button>
            ))}
          </div>
          <div style={{ marginTop: 18, display: "flex", flexWrap: "wrap", gap: 3, justifyContent: "center", alignItems: "center" }}>
            {Array.from({ length: 18 }).map((_, i) => <div key={i} style={{ width: 12, height: 12, borderRadius: 2, background: "rgba(6,182,212,0.08)", border: "1px solid rgba(6,182,212,0.12)" }} />)}
            <span style={{ color: "#475569", fontSize: 10, marginLeft: 4 }}>...x132 SMs (H100)</span>
          </div>
        </div>
        <div style={{ padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.5)", border: "1px solid rgba(51,65,85,0.4)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          {sel ? (() => { const u = units.find(x => x.id === sel); return (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: u.c }} />
                <h3 style={{ fontSize: 17, fontWeight: 600, color: "#f1f5f9", margin: 0 }}>{u.label}</h3>
              </div>
              <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1.7, margin: "0 0 14px" }}>{u.desc}</p>
              <div style={{ fontSize: 12, color: "#64748b", padding: "6px 10px", borderRadius: 6, background: "rgba(30,41,59,0.5)" }}>数量: {u.n}</div>
            </div>
          ); })() : <div style={{ color: "#475569", fontSize: 14, textAlign: "center" }}>← 点击左侧区块查看详情</div>}
        </div>
      </div>

      <div style={{ marginTop: 40, padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.5)", border: "1px solid rgba(51,65,85,0.4)" }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: "#e2e8f0", marginBottom: 18, marginTop: 0 }}>线程层级：Thread → <Tip term="Warp">Warp</Tip> → Block → Grid</h3>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 20, justifyContent: "center" }}>
          <div style={{ textAlign: "center" }}><div style={{ width: 22, height: 22, background: "rgba(34,211,238,0.8)", borderRadius: 3, margin: "0 auto 6px" }} /><div style={{ fontSize: 12, color: "#94a3b8" }}>Thread</div><div style={{ fontSize: 11, color: "#475569" }}>一个工人</div></div>
          <div style={{ color: "#475569", fontSize: 22, paddingBottom: 14 }}>→</div>
          <div style={{ textAlign: "center" }}><div style={{ display: "flex", flexWrap: "wrap", width: 80, gap: 2, justifyContent: "center", marginBottom: 6 }}>{Array.from({ length: 32 }).map((_, i) => <div key={i} style={{ width: 8, height: 8, background: "rgba(167,139,250,0.65)", borderRadius: 1 }} />)}</div><div style={{ fontSize: 12, color: "#94a3b8" }}>Warp (32)</div><div style={{ fontSize: 11, color: "#475569" }}>一个班组</div></div>
          <div style={{ color: "#475569", fontSize: 22, paddingBottom: 14 }}>→</div>
          <div style={{ textAlign: "center" }}><div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 2, marginBottom: 6 }}>{Array.from({ length: 8 }).map((_, i) => <div key={i} style={{ width: 18, height: 18, background: "rgba(52,211,153,0.2)", borderRadius: 2, border: "1px solid rgba(52,211,153,0.18)" }} />)}</div><div style={{ fontSize: 12, color: "#94a3b8" }}>Block</div><div style={{ fontSize: 11, color: "#475569" }}>一个车间</div></div>
          <div style={{ color: "#475569", fontSize: 22, paddingBottom: 14 }}>→</div>
          <div style={{ textAlign: "center" }}><div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 2, marginBottom: 6 }}>{Array.from({ length: 9 }).map((_, i) => <div key={i} style={{ width: 20, height: 20, background: "rgba(251,191,36,0.12)", borderRadius: 2, border: "1px solid rgba(251,191,36,0.16)" }} />)}</div><div style={{ fontSize: 12, color: "#94a3b8" }}>Grid</div><div style={{ fontSize: 11, color: "#475569" }}>整个工厂</div></div>
        </div>
      </div>
    </section>
  );
}

function MemHier() {
  const [act, setAct] = useState(null);
  const L = [
    { id: "reg", label: "寄存器 Register", sz: "256 KB/SM", lat: "~1 周期", bw: "极高", pct: 2, c: "#f87171", desc: "最快的存储，每个线程私有。就像手边的便签纸，随写随看。" },
    { id: "shared", label: "共享内存", sz: "256 KB/SM", lat: "~20 周期", bw: "~19 TB/s", pct: 10, c: "#fbbf24", desc: "SM内所有线程共享的高速缓存，像车间里的公共黑板。" },
    { id: "l2", label: "L2 缓存", sz: "50 MB", lat: "~200 周期", bw: "~12 TB/s", pct: 50, c: "#60a5fa", desc: "所有SM共享的缓存，相当于楼道里的公共文件柜。" },
    { id: "hbm", label: "HBM 显存", sz: "80-192 GB", lat: "~400 周期", bw: "3.35-8 TB/s", pct: 100, c: "#34d399", desc: "GPU主内存，容量最大但距离最远，像楼下的大仓库。" },
  ];

  return (
    <section id="memory" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 存储层级</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>显存层级：从寄存器到 <Tip term="HBM">HBM</Tip></h2>
      <p style={{ color: "#94a3b8", maxWidth: 580, lineHeight: 1.7, marginBottom: 32 }}>离计算核心越近速度越快、容量越小。性能瓶颈往往在数据搬运而非算力。</p>
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        {L.map((l, i) => {
          const w = 32 + i * 20; const on = act === l.id;
          return (
            <button key={l.id} onClick={() => setAct(on ? null : l.id)} style={{
              display: "block", margin: "0 auto 6px", width: `${w}%`, padding: "11px 14px", borderRadius: 8, cursor: "pointer", textAlign: "left", transition: "all 0.25s",
              background: on ? `${l.c}12` : "rgba(15,23,42,0.5)", border: `1px solid ${on ? l.c + "44" : "rgba(51,65,85,0.35)"}`, transform: on ? "scale(1.03)" : "scale(1)",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div><div style={{ fontSize: 13, fontWeight: 600, color: l.c }}>{l.label}</div><div style={{ fontSize: 11, color: "#64748b", marginTop: 1 }}>{l.sz}</div></div>
                <div style={{ textAlign: "right" }}><div style={{ fontSize: 11, color: "#94a3b8" }}>延迟 {l.lat}</div><div style={{ fontSize: 11, color: "#64748b" }}>{l.bw}</div></div>
              </div>
              {on && <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid rgba(51,65,85,0.35)", fontSize: 12, color: "#cbd5e1", lineHeight: 1.7 }}>{l.desc}</div>}
            </button>
          );
        })}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#475569", marginTop: 10, padding: "0 8px" }}>
          <span>⬆ 速度快、容量小</span><span>⬇ 速度慢、容量大</span>
        </div>
      </div>
      <div style={{ marginTop: 40, maxWidth: 520, margin: "40px auto 0", padding: 20, borderRadius: 12, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(51,65,85,0.3)" }}>
        <h3 style={{ fontSize: 13, fontWeight: 600, color: "#cbd5e1", marginBottom: 14, marginTop: 0 }}>⏱ 访问延迟对比（越短越快）</h3>
        {L.map(l => (
          <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <span style={{ width: 56, fontSize: 11, color: "#94a3b8", textAlign: "right", flexShrink: 0 }}>{l.label.split(" ")[0]}</span>
            <div style={{ flex: 1, height: 14, background: "rgba(30,41,59,0.6)", borderRadius: 3, overflow: "hidden" }}>
              <div style={{ height: "100%", borderRadius: 3, background: l.c, opacity: 0.75, transition: "width 0.8s", width: `${l.pct}%` }} />
            </div>
            <span style={{ fontSize: 11, color: "#64748b", width: 60, flexShrink: 0 }}>{l.lat}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ChipTable() {
  const [sk, setSk] = useState("fp16");
  const [asc, setAsc] = useState(false);
  const [f, setF] = useState("all");

  const tog = k => { if (sk === k) setAsc(!asc); else { setSk(k); setAsc(false); } };
  const data = CHIPS.filter(c => f === "all" || c.vendor === f).sort((a, b) => { const av = a[sk] || 0, bv = b[sk] || 0; return asc ? av - bv : bv - av; });
  const mx16 = Math.max(...CHIPS.map(c => c.fp16));
  const mx8 = Math.max(...CHIPS.map(c => c.fp8));

  const th = (k, label, sortable) => ({
    padding: "11px 12px", textAlign: "left", fontSize: 11, fontWeight: 600, letterSpacing: 0.3,
    color: sk === k ? "#22d3ee" : "#64748b", cursor: sortable ? "pointer" : "default",
    whiteSpace: "nowrap", borderBottom: "1px solid rgba(51,65,85,0.4)", background: "rgba(15,23,42,0.8)",
  });
  const td = { padding: "10px 12px", fontSize: 13, color: "#94a3b8", whiteSpace: "nowrap", borderBottom: "1px solid rgba(30,41,59,0.4)" };

  return (
    <section id="compare" style={{ padding: "80px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>04 · 横向对比</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>主流 AI 芯片参数对比</h2>
      <p style={{ color: "#94a3b8", maxWidth: 580, lineHeight: 1.7, marginBottom: 24 }}>点击列标题排序。<Tip term="FLOPS">FLOPS</Tip> 越高算力越强，<Tip term="HBM">显存带宽</Tip>越高数据吞吐越快。</p>
      <div style={{ display: "flex", gap: 6, marginBottom: 20, flexWrap: "wrap" }}>
        {["all", "NVIDIA", "AMD", "Intel", "Google"].map(v => (
          <button key={v} onClick={() => setF(v)} style={{
            padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: "pointer",
            background: f === v ? "rgba(6,182,212,0.1)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${f === v ? "rgba(6,182,212,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: f === v ? "#67e8f9" : "#64748b",
          }}>{v === "all" ? "全部" : v}</button>
        ))}
      </div>
      <div style={{ overflowX: "auto", borderRadius: 10, border: "1px solid rgba(51,65,85,0.4)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>
            <th style={th("name", "芯片", false)}>芯片</th>
            <th style={th("arch", "架构", false)}>架构</th>
            <th style={th("process", "制程", false)}>制程</th>
            <th style={th("fp16", "FP16", true)} onClick={() => tog("fp16")}>FP16 TFLOPS{sk === "fp16" ? (asc ? " ↑" : " ↓") : ""}</th>
            <th style={th("fp8", "FP8", true)} onClick={() => tog("fp8")}>FP8 TFLOPS{sk === "fp8" ? (asc ? " ↑" : " ↓") : ""}</th>
            <th style={th("mem", "显存", false)}>显存</th>
            <th style={th("bw", "带宽", false)}>带宽</th>
            <th style={th("tdp", "TDP", true)} onClick={() => tog("tdp")}>TDP(W){sk === "tdp" ? (asc ? " ↑" : " ↓") : ""}</th>
          </tr></thead>
          <tbody>{data.map((c, i) => (
            <tr key={c.name} style={{ background: i % 2 === 0 ? "rgba(15,23,42,0.25)" : "rgba(15,23,42,0.08)" }}>
              <td style={{ ...td, fontWeight: 600, color: "#e2e8f0" }}><span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: c.clr, marginRight: 7, verticalAlign: "middle" }} />{c.name}</td>
              <td style={td}>{c.arch}</td>
              <td style={td}>{c.process}</td>
              <td style={td}><div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 60, height: 5, background: "#1e293b", borderRadius: 2, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 2, background: "linear-gradient(90deg,#06b6d4,#22d3ee)", width: `${(c.fp16 / mx16) * 100}%` }} /></div><span style={{ fontFamily: "monospace", fontSize: 12, color: "#67e8f9" }}>{c.fp16}</span></div></td>
              <td style={td}><div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ width: 60, height: 5, background: "#1e293b", borderRadius: 2, overflow: "hidden" }}><div style={{ height: "100%", borderRadius: 2, background: "linear-gradient(90deg,#059669,#34d399)", width: `${(c.fp8 / mx8) * 100}%` }} /></div><span style={{ fontFamily: "monospace", fontSize: 12, color: "#6ee7b7" }}>{c.fp8}</span></div></td>
              <td style={td}>{c.mem}</td>
              <td style={td}>{c.bw}</td>
              <td style={{ ...td, fontFamily: "monospace" }}>{c.tdp || "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p style={{ fontSize: 11, color: "#475569", marginTop: 10 }}>* 数据来源为各厂商公开规格，实际性能因工作负载而异</p>
    </section>
  );
}

function Glossary() {
  const [q, setQ] = useState("");
  const items = Object.entries(GLOSSARY).filter(([k, v]) => { const s = q.toLowerCase(); return k.toLowerCase().includes(s) || v.zh.includes(q) || v.en.toLowerCase().includes(s) || v.desc.includes(q); });
  return (
    <section id="glossary" style={{ padding: "80px 24px", maxWidth: 760, margin: "0 auto" }}>
      <span style={{ color: "#22d3ee", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>附录</span>
      <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>术语表</h2>
      <p style={{ color: "#94a3b8", marginBottom: 18 }}>所有专业名词的通俗解释。正文中高亮词汇悬停也可查看。</p>
      <input type="text" placeholder="搜索术语..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 300, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 20 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 14, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#67e8f9", fontWeight: 600, fontSize: 14 }}>{k}</span>
              <span style={{ color: "#64748b", fontSize: 11 }}>{v.zh} · {v.en}</span>
            </div>
            <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: 0 }}>{v.desc}</p>
          </div>
        ))}
        {items.length === 0 && <p style={{ color: "#475569", fontSize: 13 }}>未找到匹配的术语</p>}
      </div>
    </section>
  );
}

function Nav({ go }) {
  const [s, setS] = useState(false);
  useEffect(() => { const h = () => setS(window.scrollY > 50); window.addEventListener("scroll", h); return () => window.removeEventListener("scroll", h); }, []);
  const lk = { background: "none", border: "none", color: "#64748b", fontSize: 12, cursor: "pointer", padding: "4px 0" };
  return (
    <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, transition: "all 0.3s", background: s ? "rgba(2,6,23,0.92)" : "transparent", backdropFilter: s ? "blur(12px)" : "none", borderBottom: s ? "1px solid rgba(30,41,59,0.5)" : "1px solid transparent" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px", height: 54, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => go("top")} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: "#22d3ee", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {[["cpu-vs-gpu", "CPU vs GPU"], ["gpu-arch", "内部结构"], ["memory", "显存层级"], ["compare", "芯片对比"], ["glossary", "术语表"]].map(([id, lb]) => (
            <button key={id} onClick={() => go(id)} style={lk}>{lb}</button>
          ))}
        </div>
      </div>
    </nav>
  );
}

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
      <CpuVsGpu />
      <Div />
      <GpuArch />
      <Div />
      <MemHier />
      <Div />
      <ChipTable />
      <Div />
      <Glossary />
      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · Phase 1: GPU 基础架构</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>数据来源于各芯片厂商公开资料 · 仅供学习参考</p>
      </footer>
    </div>
  );
}
