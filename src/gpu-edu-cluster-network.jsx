import { useState, useEffect, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  NVLink: { en: "NVLink", desc: "NVIDIA专有GPU间高速互联。NVLink 4.0(Hopper)双向900GB/s，NVLink 5.0(Blackwell)双向1.8TB/s。仅用于节点内GPU-GPU直连，带宽是PCIe的7-14倍。" },
  NVSwitch: { en: "NVSwitch", desc: "NVIDIA专有交换芯片，把节点内所有GPU通过NVLink全互联。DGX H100有4颗NVSwitch，实现8卡全对全900GB/s；NVL72用NVSwitch连72块GPU。" },
  InfiniBand: { en: "InfiniBand", desc: "高性能计算专用网络协议，NVIDIA/Mellanox主导。信用制流控+子网管理器，延迟~1-2μs，NDR速率400Gb/s。AI超算的传统首选。" },
  RoCE: { en: "RDMA over Converged Ethernet", desc: "在标准以太网上实现RDMA的协议(v2基于UDP/IP)。延迟~5-10μs，成本比IB低40-50%。需要PFC/ECN精细调优才能接近IB性能。2025年份额已超IB。" },
  RDMA: { en: "Remote Direct Memory Access", desc: "远程直接内存访问：GPU/CPU可直接读写远端机器的内存，绕过操作系统内核。将网络延迟从50μs(TCP)降到1-5μs，是AI集群网络的基础技术。" },
  PCIe: { en: "PCI Express", desc: "标准总线接口，连接GPU与CPU/内存。PCIe 5.0 x16双向128GB/s，PCIe 6.0翻倍。带宽远低于NVLink，但通用性最强。" },
  "Fat-Tree": { en: "Fat-Tree Topology", desc: "胖树拓扑：经典的多层交换网络，叶子-脊柱(Leaf-Spine)结构。任意两点间带宽相等(非阻塞)，是IB和大规模以太网的标准拓扑。" },
  "Leaf-Spine": { en: "Leaf-Spine Architecture", desc: "两层交换架构：Leaf(ToR)交换机连服务器，Spine交换机连所有Leaf。每个Leaf连每个Spine，保证等距低延迟。" },
  Rail: { en: "Rail-Optimized Topology", desc: "轨道优化拓扑：DGX集群中每块GPU连独立的网络'轨道'(Rail)，同一Rail内的GPU直接通信。减少交换机需求和跨Rail流量。" },
  PFC: { en: "Priority Flow Control", desc: "优先级流控：RoCE实现无损以太网的关键。当缓冲区快满时发暂停帧，防止丢包。配置不当会导致'暂停风暴'，是RoCE部署的最大挑战。" },
  ECN: { en: "Explicit Congestion Notification", desc: "显式拥塞通知：交换机在拥塞时给数据包打标记，通知发送端降速。与PFC配合使用，是RoCE网络拥塞控制的核心机制。" },
  NCCL: { en: "NVIDIA Collective Communications Library", desc: "NVIDIA集合通信库：AllReduce/AllGather等操作的GPU优化实现。自动检测NVLink/IB/RoCE拓扑，选择最优通信路径。所有训练框架底层都用NCCL。" },
  "ConnectX-7": { en: "ConnectX-7", desc: "NVIDIA/Mellanox最新网卡(NIC/HCA)，支持400Gb/s NDR InfiniBand和400GbE RoCE，内置硬件RDMA引擎和GPUDirect加速。" },
  GPUDirect: { en: "GPUDirect RDMA", desc: "GPU显存与远端GPU/NIC之间直接DMA传输，不经过CPU和系统内存。减少一次数据拷贝，降低延迟并提高带宽利用率。" },
  NDR: { en: "NDR (Next Data Rate)", desc: "InfiniBand最新速率标准：单端口400Gb/s(50GB/s)，比前代HDR(200Gb/s)翻倍。下一代XDR将达800Gb/s。" },
  UEC: { en: "Ultra Ethernet Consortium", desc: "超以太网联盟：由AMD/Broadcom/Cisco/Intel/Meta等推动，制定AI优化的以太网标准。目标是让以太网在AI训练场景达到IB级性能。" },
  UBoE: { en: "UnifiedBus over Ethernet", desc: "华为自研互联协议，基于以太网物理层但使用自研传输协议。延迟~2.1μs（低于RoCE），全光互联，比RoCE需要更少交换机和光模块。Atlas 950的核心互联技术。" },
  "Atlas 950": { en: "Atlas 950 SuperPoD", desc: "华为2026年Q4上市的AI超级节点：8192颗昇腾950 NPU，160机柜，16PB/s互联带宽，8 EFLOPS FP8。64个SuperPoD组成SuperCluster(52万NPU，524 EFLOPS)。" },
  "昇腾": { en: "Ascend NPU", desc: "华为自研AI处理器。910C对标A100/H100水平，950DT(2026)目标对标H100，960(2027)目标对标Blackwell。受制程限制单芯片弱于NVIDIA，但靠系统架构和互联弥补。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(14,165,233,0.5)", color: "#7dd3fc", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(14,165,233,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#0ea5e9", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. THREE-LAYER NETWORK ARCHITECTURE
// ============================================================================
function ThreeLayerArch() {
  const [sel, setSel] = useState("l1");
  const layers = {
    l1: {
      name: "Layer 1 · 节点内互联", sub: "GPU ↔ GPU（同一台服务器）",
      color: "#22d3ee", icon: "⚡",
      techs: [
        { name: "NVLink 5.0 (Blackwell)", bw: "1,800 GB/s", lat: "<100ns", note: "GPU直连最高带宽，NVSwitch实现全互联" },
        { name: "NVLink 4.0 (Hopper)", bw: "900 GB/s", lat: "<100ns", note: "DGX H100标配，8卡全对全互联" },
        { name: "PCIe 5.0 x16", bw: "128 GB/s", lat: "~1μs", note: "通用总线，无NVLink时的退路" },
        { name: "PCIe 6.0 x16", bw: "256 GB/s", lat: "~1μs", note: "Blackwell起支持，带宽翻倍" },
      ],
      desc: "节点内互联决定了张量并行(TP)的效率。NVLink带宽是PCIe的7-14倍，所以TP必须在NVLink连接的GPU之间做。NVSwitch让节点内所有GPU全对全互联。"
    },
    l2: {
      name: "Layer 2 · 节点间互联", sub: "Server ↔ Server（同一集群）",
      color: "#a78bfa", icon: "🔗",
      techs: [
        { name: "InfiniBand NDR 400G", bw: "50 GB/s/端口", lat: "1-2μs", note: "AI超算标配，信用制流控无丢包" },
        { name: "InfiniBand XDR 800G", bw: "100 GB/s/端口", lat: "<1.5μs", note: "下一代，2025年底量产" },
        { name: "RoCE v2 400GbE", bw: "50 GB/s/端口", lat: "5-10μs", note: "以太网RDMA，成本低40-50%" },
        { name: "RoCE v2 800GbE", bw: "100 GB/s/端口", lat: "3-7μs", note: "2025主流，超大规模首选" },
      ],
      desc: "节点间互联决定了数据并行(DP)梯度同步和流水线并行(PP)激活值传递的速度。InfiniBand延迟最低但贵，RoCE成本低但需精细调优。2025年RoCE份额已超IB。"
    },
    l3: {
      name: "Layer 3 · 集群外连接", sub: "Cluster ↔ Storage / Internet",
      color: "#fb923c", icon: "🌐",
      techs: [
        { name: "100/400GbE 以太网", bw: "12.5-50 GB/s", lat: "~10-50μs", note: "连接存储/管理网络" },
        { name: "NFS / Lustre / GPFS", bw: "按配置", lat: "变化大", note: "分布式文件系统，数据加载" },
        { name: "VPC / Transit Gateway", bw: "按云厂商", lat: "变化大", note: "云环境的网络隔离和路由" },
      ],
      desc: "集群外网络负责数据加载、Checkpoint存储和管理通信。通常用标准以太网，带宽需求远低于训练通信。但数据加载速度不够会让GPU空等。"
    },
  };
  const cur = layers[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 14px" }}>AI集群三层网络架构</h3>
      <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 14px", lineHeight: 1.5 }}>
        GPU集群网络分三层，每层使用不同技术，带宽和延迟需求差异巨大：
      </p>

      {/* Layer selector */}
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {Object.entries(layers).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            flex: 1, padding: "10px 8px", borderRadius: 8, cursor: "pointer", textAlign: "center", transition: "all 0.25s",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1.5px solid ${sel === k ? v.color + "55" : "rgba(51,65,85,0.3)"}`,
          }}>
            <div style={{ fontSize: 16 }}>{v.icon}</div>
            <div style={{ fontSize: 11, fontWeight: 600, color: sel === k ? v.color : "#94a3b8", marginTop: 2 }}>{v.name.split("·")[0].trim()}</div>
            <div style={{ fontSize: 9, color: "#64748b", marginTop: 1 }}>{v.sub}</div>
          </button>
        ))}
      </div>

      {/* Detail */}
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: cur.color, marginBottom: 4 }}>{cur.name}</div>
        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 12 }}>{cur.desc}</div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {cur.techs.map((t, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "180px 110px 80px 1fr", gap: 8, alignItems: "center", padding: "8px 10px", borderRadius: 6, background: `${cur.color}06`, border: `1px solid ${cur.color}12` }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#e2e8f0" }}>{t.name}</span>
              <span style={{ fontSize: 11, color: cur.color, fontFamily: "monospace" }}>{t.bw}</span>
              <span style={{ fontSize: 11, color: "#64748b", fontFamily: "monospace" }}>{t.lat}</span>
              <span style={{ fontSize: 10, color: "#64748b" }}>{t.note}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. PROTOCOL DEEP COMPARE
// ============================================================================
function ProtocolCompare() {
  const [sel, setSel] = useState("ib");
  const protos = {
    nvlink: {
      name: "NVLink + NVSwitch", color: "#76b900", scope: "节点内",
      bw: "900-1800 GB/s", lat: "<100 ns", cost: "含在GPU/DGX价格中",
      how: "NVIDIA专有协议，通过NVSwitch芯片实现全互联。每对GPU之间都有专用高速通道，无需经过PCIe或网络。",
      flow: "硬件级流控", routing: "NVSwitch硬件路由", vendor: "NVIDIA独家",
      pros: ["带宽最高（PCIe的7-14倍）", "延迟最低（纳秒级）", "GPU全互联无瓶颈", "NVL72可跨机箱连72卡"],
      cons: ["仅NVIDIA GPU", "仅节点内（NVL72除外）", "不可单独采购"],
    },
    ib: {
      name: "InfiniBand (NDR/XDR)", color: "#0ea5e9", scope: "节点间",
      bw: "400-800 Gb/s/端口", lat: "1-2 μs", cost: "高（交换机$200K+/台）",
      how: "完整的专有网络栈：信用制流控保证零丢包，子网管理器(SM)集中式路由，自适应路由(AR)动态避拥塞。协议栈与硬件深度耦合。",
      flow: "信用制（Credit-based）", routing: "子网管理器集中计算", vendor: "NVIDIA/Mellanox主导(70%+份额)",
      pros: ["延迟最低最稳定", "原生无损，零丢包", "自适应路由成熟", "大规模集群验证充分"],
      cons: ["成本高（比RoCE贵1.5-2.5x）", "NVIDIA单一供应商", "封闭生态", "运维需专业人员"],
    },
    roce: {
      name: "RoCE v2 (RDMA/Ethernet)", color: "#34d399", scope: "节点间",
      bw: "400-800 Gb/s/端口", lat: "5-10 μs", cost: "中（比IB低40-50%）",
      how: "在标准以太网上传输RDMA数据包（封装在UDP/IP中）。需要PFC实现无损+ECN实现拥塞控制。可用标准以太网交换机。",
      flow: "PFC + ECN（需精细调优）", routing: "标准IP/ECMP路由", vendor: "Broadcom/Cisco/Arista等多厂商",
      pros: ["成本低（节省40-50%）", "多供应商选择", "复用以太网基础设施", "2025份额已超IB", "UEC联盟推动标准化"],
      cons: ["调优复杂（PFC暂停风暴）", "延迟比IB高3-5x", "抖动较大", "大规模部署经验较少"],
    },
    pcie: {
      name: "PCIe 5.0/6.0", color: "#64748b", scope: "节点内",
      bw: "128-256 GB/s", lat: "~1 μs", cost: "含在主板价格中",
      how: "标准总线接口。GPU通过PCIe Switch或直连CPU。无NVLink时是GPU-CPU和GPU间的默认通道。",
      flow: "硬件流控", routing: "PCIe Switch", vendor: "通用标准",
      pros: ["通用标准，所有GPU支持", "CPU↔GPU必经之路", "PCIe 6.0带宽翻倍"],
      cons: ["带宽远低于NVLink", "非GPU间最优通道", "多GPU时需Switch增加延迟"],
    },
  };
  const cur = protos[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>四大互联协议深度对比</h3>

      <div style={{ display: "flex", gap: 5, marginBottom: 14 }}>
        {Object.entries(protos).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "6px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? v.color + "44" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? v.color : "#64748b", fontWeight: sel === k ? 600 : 400,
          }}>{v.name.split("(")[0].trim()}</button>
        ))}
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: cur.color }}>{cur.name}</div>
          <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, background: `${cur.color}12`, border: `1px solid ${cur.color}30`, color: cur.color }}>{cur.scope}</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
          {[{ l: "带宽", v: cur.bw }, { l: "延迟", v: cur.lat }, { l: "成本", v: cur.cost }].map((x, i) => (
            <div key={i} style={{ padding: 10, borderRadius: 6, background: `${cur.color}06`, border: `1px solid ${cur.color}15`, textAlign: "center" }}>
              <div style={{ fontSize: 10, color: "#64748b" }}>{x.l}</div>
              <div style={{ fontSize: 12, color: cur.color, fontWeight: 600, marginTop: 3 }}>{x.v}</div>
            </div>
          ))}
        </div>

        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 12 }}>{cur.how}</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
          {[{ l: "流控", v: cur.flow, c: "#22d3ee" }, { l: "路由", v: cur.routing, c: "#fbbf24" }, { l: "供应商", v: cur.vendor, c: "#a78bfa" }].map((x, i) => (
            <div key={i} style={{ padding: 6, borderRadius: 4, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.4)", fontSize: 11 }}>
              <span style={{ color: "#64748b" }}>{x.l}: </span><span style={{ color: x.c }}>{x.v}</span>
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#34d399", marginBottom: 4 }}>✓ 优势</div>
            {cur.pros.map((p, i) => <div key={i} style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}><span style={{ color: "#34d399" }}>·</span> {p}</div>)}
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#f87171", marginBottom: 4 }}>✗ 劣势</div>
            {cur.cons.map((c, i) => <div key={i} style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}><span style={{ color: "#f87171" }}>·</span> {c}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. TOPOLOGY INTERACTIVE
// ============================================================================
function TopoSVG({ id }) {
  const W = 520, H = 200;
  const box = (x,y,w,h,c,t,fs=8) => (<g key={t}><rect x={x} y={y} width={w} height={h} rx={3} fill={c+"18"} stroke={c+"55"} strokeWidth={0.8}/><text x={x+w/2} y={y+h/2+fs/3} textAnchor="middle" fill={c} fontSize={fs} fontWeight="600">{t}</text></g>);
  const line = (x1,y1,x2,y2,c,d) => <line key={`${x1}${y1}${x2}${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c+"55"} strokeWidth={0.7} strokeDasharray={d||""}/>;
  const label = (x,y,t,c="#64748b",fs=7) => <text key={t+x} x={x} y={y} textAnchor="middle" fill={c} fontSize={fs}>{t}</text>;

  if (id === "fattree") {
    const spines = [130,195,260,325]; const leaves = [80,145,210,275,340,405]; const servers = [];
    for(let i=0;i<8;i++) servers.push(60+i*55);
    return (<svg viewBox={`0 0 ${W} ${H+20}`} style={{width:"100%"}}><rect width={W} height={H+20} fill="#020617" rx={8}/>
      {label(260,16,"Spine层 (核心交换机)","#f87171",8)}
      {spines.map(x => box(x-20,22,40,20,"#f87171","Spine",7))}
      {label(260,62,"Leaf层 (ToR交换机)","#fbbf24",8)}
      {leaves.map(x => box(x-22,68,44,20,"#fbbf24","Leaf",7))}
      {label(260,108,"GPU Server (8卡/台)","#34d399",8)}
      {servers.map(x => box(x-20,114,40,22,"#34d399","8×GPU",6))}
      {/* Spine-Leaf connections */}
      {spines.map(sx => leaves.map(lx => line(sx,42,lx,68,"#475569")))}
      {/* Leaf-Server connections */}
      {leaves.map((lx,li) => { const s1 = servers[li] || servers[0]; const s2 = servers[li+1] || servers[servers.length-1]; return [line(lx,88,s1,114,"#34d399"),line(lx,88,s2,114,"#34d399")]; })}
      {label(260,152,"任意两台Server等带宽(非阻塞) · 400/800G IB 或 Ethernet","#475569",7)}
      {/* Scale indicator */}
      {box(170,162,180,24,"#0ea5e9","512 → 10,000+ GPU",8)}
    </svg>);
  }
  if (id === "rail") {
    const rails = ["Rail 0","Rail 1","Rail 2","Rail 3","Rail 4","Rail 5","Rail 6","Rail 7"];
    const colors = ["#f87171","#fb923c","#fbbf24","#a3e635","#34d399","#22d3ee","#60a5fa","#a78bfa"];
    return (<svg viewBox={`0 0 ${W} ${H+30}`} style={{width:"100%"}}><rect width={W} height={H+30} fill="#020617" rx={8}/>
      {label(260,14,"每块GPU连独立Rail网络 · 同Rail GPU直接通信","#94a3b8",8)}
      {/* DGX nodes */}
      {[0,1,2,3].map(ni => {
        const nx = 40 + ni*125;
        return (<g key={ni}>
          <rect x={nx} y={25} width={110} height={80} rx={4} fill="#1e293b" stroke="#334155" strokeWidth={0.6}/>
          <text x={nx+55} y={37} textAnchor="middle" fill="#94a3b8" fontSize={7}>DGX节点 #{ni}</text>
          {[0,1,2,3,4,5,6,7].map(gi => {
            const gx = nx+5+gi*13; const gy = 42;
            return <rect key={gi} x={gx} y={gy} width={11} height={14} rx={1.5} fill={colors[gi]+"30"} stroke={colors[gi]+"66"} strokeWidth={0.5}/>;
          })}
          <text x={nx+55} y={70} textAnchor="middle" fill="#64748b" fontSize={6}>GPU 0-7 → Rail 0-7</text>
          {/* Rail lines going down */}
          {[0,1,2,3,4,5,6,7].map(gi => <line key={gi} x1={nx+10+gi*13} y1={56} x2={nx+10+gi*13} y2={108} stroke={colors[gi]+"44"} strokeWidth={0.6}/>)}
        </g>);
      })}
      {/* Spine per rail */}
      {[0,1,2,3,4,5,6,7].map(ri => {
        const rx = 30+ri*62;
        return <g key={ri}><rect x={rx} y={112} width={52} height={16} rx={2} fill={colors[ri]+"15"} stroke={colors[ri]+"40"} strokeWidth={0.6}/><text x={rx+26} y={123} textAnchor="middle" fill={colors[ri]} fontSize={6}>{rails[ri]} Spine</text></g>;
      })}
      {label(260,145,"同Rail GPU通过专用Spine直连 · 跨Rail通过NVLink节点内转发","#475569",7)}
      {box(170,155,180,24,"#a78bfa","256 → 2,048 GPU · IB NDR",8)}
    </svg>);
  }
  if (id === "torus") {
    const grid = []; const S=32, OX=140, OY=30;
    for(let r=0;r<4;r++) for(let c=0;c<5;c++) grid.push({x:OX+c*S*1.6, y:OY+r*S*1.2, r, c});
    return (<svg viewBox={`0 0 ${W} ${H+10}`} style={{width:"100%"}}><rect width={W} height={H+10} fill="#020617" rx={8}/>
      {label(260,14,"3D Torus: 每节点连6个邻居(上下左右前后)，边缘绕回","#94a3b8",8)}
      {/* Horizontal links */}
      {grid.map(g => { const right = grid.find(n=>n.r===g.r && n.c===g.c+1); return right ? line(g.x+12,g.y+8,right.x-2,right.y+8,"#f87171") : null; })}
      {/* Vertical links */}
      {grid.map(g => { const down = grid.find(n=>n.c===g.c && n.r===g.r+1); return down ? line(g.x+6,g.y+14,down.x+6,down.y-2,"#fbbf24") : null; })}
      {/* Wraparound hints */}
      {[0,1,2,3].map(r => { const first = grid.find(n=>n.r===r&&n.c===0); const last = grid.find(n=>n.r===r&&n.c===4); return [<path key={`wr${r}`} d={`M${last.x+14},${last.y+8} Q${last.x+30},${last.y+8} ${last.x+30},${(last.y+first.y)/2+8}`} fill="none" stroke="#f8717133" strokeWidth={0.5} strokeDasharray="2"/>]; })}
      {/* Nodes */}
      {grid.map((g,i) => <rect key={i} x={g.x-2} y={g.y-2} width={16} height={16} rx={2} fill="#34d39920" stroke="#34d39955" strokeWidth={0.6}/>)}
      {grid.map((g,i) => <text key={`t${i}`} x={g.x+6} y={g.y+9} textAnchor="middle" fill="#34d399" fontSize={5}>TPU</text>)}
      {label(400,50,"X维","#f87171",7)}{label(OX-20,100,"Y维","#fbbf24",7)}
      {label(260,180,"无需集中交换机 · 路由复杂 · Google TPU Pod / 超算","#475569",7)}
      {box(170,188,180,20,"#fb923c","1,000 → 10,000+ 芯片",7)}
    </svg>);
  }
  if (id === "nvl72") {
    return (<svg viewBox={`0 0 ${W} ${H+30}`} style={{width:"100%"}}><rect width={W} height={H+30} fill="#020617" rx={8}/>
      {label(260,14,"GB200 NVL72: 一个机柜 = 一个超级节点","#94a3b8",8)}
      {/* Rack outline */}
      <rect x={60} y={22} width={400} height={130} rx={6} fill="#0f172a" stroke="#76b90044" strokeWidth={1}/>
      <text x={260} y={35} textAnchor="middle" fill="#76b900" fontSize={8} fontWeight="600">NVL72 机柜 (1个超级节点)</text>
      {/* NVSwitch layer */}
      <rect x={80} y={40} width={360} height={18} rx={3} fill="#f8717115" stroke="#f8717140" strokeWidth={0.6}/>
      <text x={260} y={52} textAnchor="middle" fill="#f87171" fontSize={7}>9× NVLink Switch (全互联交换层)</text>
      {/* GPU rows */}
      {[0,1,2,3].map(row => (<g key={row}>
        {Array.from({length:18}).map((_,i) => <rect key={i} x={82+i*20} y={64+row*22} width={17} height={16} rx={1.5} fill={row<2?"#fbbf2418":"#34d39918"} stroke={row<2?"#fbbf2440":"#34d39940"} strokeWidth={0.5}/>)}
      </g>))}
      <text x={260} y={78} textAnchor="middle" fill="#fbbf24" fontSize={5.5}>72× B200 GPU (NVLink 5.0 全对全互联 · 1.8TB/s)</text>
      <text x={260} y={132} textAnchor="middle" fill="#34d399" fontSize={5.5}>36× Grace ARM CPU (每2 GPU配1 CPU)</text>
      {/* External connections */}
      <line x1={460} y1={80} x2={500} y2={60} stroke="#0ea5e955" strokeWidth={0.8}/>
      <line x1={460} y1={100} x2={500} y2={120} stroke="#0ea5e955" strokeWidth={0.8}/>
      <text x={505} y={58} fill="#0ea5e9" fontSize={6}>IB XDR / RoCE</text>
      <text x={505} y={68} fill="#64748b" fontSize={5}>→ 其他NVL72节点</text>
      <text x={505} y={122} fill="#0ea5e9" fontSize={6}>400/800GbE</text>
      <text x={505} y={132} fill="#64748b" fontSize={5}>→ 存储网络</text>
      {label(260,168,"节点内: NVLink 5.0 全速 · 节点间: IB XDR/RoCE","#475569",7)}
      {box(170,178,180,24,"#76b900","72 GPU/柜 · 对外=1个超级节点",8)}
    </svg>);
  }
  if (id === "atlas950") {
    return (<svg viewBox={`0 0 ${W} ${H+40}`} style={{width:"100%"}}><rect width={W} height={H+40} fill="#020617" rx={8}/>
      {label(260,14,"华为 Atlas 950 SuperPoD: 8192颗昇腾 · 160机柜 · UB-Mesh全光互联","#94a3b8",8)}
      {/* SuperPod outline */}
      <rect x={30} y={22} width={460} height={145} rx={6} fill="#0f172a" stroke="#cf0a2c44" strokeWidth={1}/>
      <text x={260} y={35} textAnchor="middle" fill="#cf0a2c" fontSize={8} fontWeight="600">Atlas 950 SuperPoD (8,192 NPU · 1,000m²)</text>
      {/* UB-Mesh network layer */}
      <rect x={50} y={40} width={420} height={20} rx={3} fill="#cf0a2c12" stroke="#cf0a2c35" strokeWidth={0.6}/>
      <text x={260} y={53} textAnchor="middle" fill="#cf0a2c" fontSize={7}>UB-Mesh 全光网络交换层 (32网络机柜 · 16 PB/s 总带宽)</text>
      {/* Compute racks */}
      {Array.from({length:16}).map((_,i) => (<g key={i}>
        <rect x={52+i*26} y={66} width={23} height={30} rx={2} fill="#fb923c15" stroke="#fb923c35" strokeWidth={0.5}/>
        <text x={63+i*26} y={83} textAnchor="middle" fill="#fb923c" fontSize={4.5}>×8机柜</text>
      </g>))}
      <text x={260} y={110} textAnchor="middle" fill="#fb923c" fontSize={6.5}>128个计算机柜 (每柜64颗昇腾950 NPU)</text>
      {/* Interconnect details */}
      <rect x={50} y={118} width={200} height={40} rx={3} fill="#4285f412" stroke="#4285f430" strokeWidth={0.5}/>
      <text x={150} y={132} textAnchor="middle" fill="#4285f4" fontSize={6.5}>UBoE (UnifiedBus over Ethernet)</text>
      <text x={150} y={142} textAnchor="middle" fill="#64748b" fontSize={5.5}>延迟~2.1μs · 全光互联 · 开放标准</text>
      <text x={150} y={152} textAnchor="middle" fill="#64748b" fontSize={5}>比RoCE更少交换机+光模块</text>
      <rect x={270} y={118} width={200} height={40} rx={3} fill="#34d39912" stroke="#34d39930" strokeWidth={0.5}/>
      <text x={370} y={132} textAnchor="middle" fill="#34d399" fontSize={6.5}>也支持 RoCE 组网</text>
      <text x={370} y={142} textAnchor="middle" fill="#64748b" fontSize={5.5}>兼容标准以太网基础设施</text>
      <text x={370} y={152} textAnchor="middle" fill="#64748b" fontSize={5}>延迟稍高 · 需更多交换机</text>
      {label(260,180,"64个SuperPoD → Atlas 950 SuperCluster (52万NPU · 524 EFLOPS FP8)","#475569",7)}
      {box(140,190,240,24,"#cf0a2c","8,192 NPU/Pod · 16PB/s带宽 · Q4 2026",8)}
    </svg>);
  }
  return null;
}

function TopologyExplorer() {
  const [sel, setSel] = useState("fattree");
  const topos = {
    fattree: {
      name: "Fat-Tree / Leaf-Spine", color: "#0ea5e9",
      desc: "最经典的AI集群拓扑。两层或三层交换机，任意两节点间等带宽(非阻塞)。InfiniBand和大规模以太网都用这种结构。",
      scale: "512-10,000+ GPU", proto: "InfiniBand NDR 或 400/800GbE", use: "NVIDIA DGX SuperPOD, 大部分AI超算",
    },
    rail: {
      name: "Rail-Optimized", color: "#a78bfa",
      desc: "NVIDIA DGX集群的优化拓扑。每块GPU连自己的独立'轨道'(Rail)网络，同Rail内GPU直接通信。减少交叉流量，降低交换机需求和成本。",
      scale: "256-2048 GPU", proto: "InfiniBand NDR + NVLink内部", use: "DGX H100/B200 SuperPOD标配",
    },
    torus: {
      name: "3D Torus", color: "#fb923c",
      desc: "网格拓扑：每个节点直连6个邻居(上下前后左右)，边缘绕回。无需集中交换机，但路由复杂。Google TPU Pod和部分超算使用。",
      scale: "1000-10,000+ 芯片", proto: "Google ICI (TPU专用) 或定制链路", use: "Google TPU v4/v5 Pod, 部分超算",
    },
    nvl72: {
      name: "NVL72 超级节点", color: "#76b900",
      desc: "Blackwell架构的革命性设计：72块GPU通过NVSwitch全互联在一个机柜内，对外看作一个超级节点。内部NVLink 5.0全速互联，消除了节点间带宽瓶颈。",
      scale: "72 GPU/机柜", proto: "NVLink 5.0 (1.8TB/s) + IB/RoCE对外", use: "GB200 NVL72, DGX GB200",
    },
    atlas950: {
      name: "华为 Atlas 950", color: "#cf0a2c",
      desc: "华为的超级节点方案：8192颗昇腾950 NPU通过UB-Mesh全光网络互联在160个机柜中，总带宽16PB/s，延迟~2.1μs。支持UBoE和RoCE两种协议。64个SuperPoD组成SuperCluster(52万NPU)。",
      scale: "8,192 NPU/Pod · 52万/Cluster", proto: "UBoE (UnifiedBus) / RoCE", use: "华为云 · 国内AI基础设施 · Q4 2026",
    },
  };
  const cur = topos[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>集群拓扑结构（含互联示意图）</h3>

      <div style={{ display: "flex", gap: 5, marginBottom: 14, flexWrap: "wrap" }}>
        {Object.entries(topos).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "6px 12px", borderRadius: 6, fontSize: 11, cursor: "pointer",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? v.color + "44" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? v.color : "#64748b", fontWeight: sel === k ? 600 : 400,
          }}>{v.name}</button>
        ))}
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: cur.color, marginBottom: 6 }}>{cur.name}</div>
        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 12 }}>{cur.desc}</div>

        {/* SVG Topology Diagram - key forces full remount on switch */}
        <div key={sel} style={{ marginBottom: 14, borderRadius: 8, overflow: "hidden", border: `1px solid ${cur.color}15` }}>
          <TopoSVG id={sel} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
          {[{ l: "适用规模", v: cur.scale }, { l: "网络协议", v: cur.proto }, { l: "典型应用", v: cur.use }].map((x, i) => (
            <div key={i} style={{ padding: 8, borderRadius: 6, background: `${cur.color}06`, border: `1px solid ${cur.color}12`, textAlign: "center" }}>
              <div style={{ fontSize: 10, color: "#64748b" }}>{x.l}</div>
              <div style={{ fontSize: 11, color: cur.color, fontWeight: 500, marginTop: 2 }}>{x.v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. COST & LATENCY COMPARISON
// ============================================================================
function CostLatencyCompare() {
  const data = [
    { name: "NVLink 5.0", scope: "节点内", bw: 1800, lat: 0.1, costRel: 0, color: "#76b900", note: "含在GPU中" },
    { name: "NVLink 4.0", scope: "节点内", bw: 900, lat: 0.1, costRel: 0, color: "#22d3ee", note: "含在GPU中" },
    { name: "PCIe 5.0", scope: "节点内", bw: 128, lat: 1, costRel: 0, color: "#64748b", note: "含在主板中" },
    { name: "IB NDR 400G", scope: "节点间", bw: 50, lat: 1.5, costRel: 100, color: "#0ea5e9", note: "$250万/512卡" },
    { name: "IB XDR 800G", scope: "节点间", bw: 100, lat: 1.2, costRel: 130, color: "#3b82f6", note: "下一代" },
    { name: "RoCE 400GbE", scope: "节点间", bw: 50, lat: 7, costRel: 55, color: "#34d399", note: "$131万/512卡" },
    { name: "RoCE 800GbE", scope: "节点间", bw: 100, lat: 5, costRel: 75, color: "#10b981", note: "2025主流" },
    { name: "TCP/IP 100G", scope: "存储网", bw: 12.5, lat: 50, costRel: 20, color: "#94a3b8", note: "管理/存储" },
  ];
  const maxBw = Math.max(...data.map(d => d.bw));

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>带宽 · 延迟 · 成本 一目了然</h3>
      <p style={{ fontSize: 11, color: "#475569", margin: "0 0 12px" }}>512卡集群网络硬件成本对比（基于公开报价）</p>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {data.map((d, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "120px 55px 1fr 55px 40px 90px", gap: 6, alignItems: "center", padding: "6px 8px", borderRadius: 5, background: i % 2 === 0 ? "rgba(15,23,42,0.25)" : "rgba(15,23,42,0.05)" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: d.color }}>{d.name}</span>
            <span style={{ fontSize: 10, color: "#475569" }}>{d.scope}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ flex: 1, height: 8, background: "#0f172a", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ height: "100%", borderRadius: 3, background: d.color, opacity: 0.5, width: `${Math.min((d.bw / maxBw) * 100, 100)}%` }} />
              </div>
              <span style={{ fontSize: 10, color: d.color, fontFamily: "monospace", width: 60, flexShrink: 0, textAlign: "right" }}>{d.bw} GB/s</span>
            </div>
            <span style={{ fontSize: 10, color: d.lat < 1 ? "#34d399" : d.lat < 5 ? "#fbbf24" : "#f87171", fontFamily: "monospace" }}>{d.lat < 1 ? "<0.1" : d.lat}μs</span>
            <span style={{ fontSize: 10, color: "#64748b" }}>{d.costRel > 0 ? `$${d.costRel}%` : "—"}</span>
            <span style={{ fontSize: 9, color: "#475569" }}>{d.note}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        <div style={{ padding: 10, borderRadius: 6, background: "rgba(14,165,233,0.06)", border: "1px solid rgba(14,165,233,0.15)", textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#0ea5e9" }}>36x</div>
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>NVLink vs PCIe 带宽差</div>
        </div>
        <div style={{ padding: 10, borderRadius: 6, background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.15)", textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#fbbf24" }}>3-5x</div>
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>IB vs RoCE 延迟差</div>
        </div>
        <div style={{ padding: 10, borderRadius: 6, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.15)", textAlign: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#34d399" }}>40-50%</div>
          <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>RoCE vs IB 成本节省</div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. WHO USES WHAT NETWORK
// ============================================================================
function WhoUsesWhat() {
  const clusters = [
    { name: "xAI Colossus", org: "xAI", gpus: "100,000+ H100", net: "InfiniBand NDR", topo: "Fat-Tree", color: "#1d9bf0", note: "全球最大单体GPU集群之一，IB NDR全连接" },
    { name: "Meta RSC / Grand Teton", org: "Meta", gpus: "24,576 H100", net: "RoCE 400GbE", topo: "Rail-Optimized", color: "#0064e0", note: "Meta是RoCE大规模训练的先驱，推动UEC联盟" },
    { name: "Google TPU v5p Pod", org: "Google", gpus: "8,960 TPU chips", net: "Google ICI", topo: "3D Torus", color: "#4285f4", note: "自研ICI互联+3D Torus拓扑，训练Gemini" },
    { name: "Microsoft Azure ND H100", org: "Microsoft", gpus: "万卡级 H100", net: "InfiniBand NDR", topo: "Fat-Tree", color: "#0078d4", note: "Azure云上最大IB集群，支撑GPT-4训练" },
    { name: "DGX SuperPOD (H100)", org: "NVIDIA", gpus: "256-1024 H100", net: "IB NDR + NVLink 4.0", topo: "Rail-Optimized", color: "#76b900", note: "NVIDIA参考架构，Rail拓扑+NVSwitch内部" },
    { name: "DGX GB200 NVL72", org: "NVIDIA", gpus: "72 B200/机柜", net: "NVLink 5.0 + IB XDR", topo: "NVL72超级节点", color: "#76b900", note: "Blackwell新架构，72卡NVLink全互联" },
    { name: "DeepSeek 集群", org: "DeepSeek", gpus: "~2,000 H800", net: "InfiniBand HDR/NDR", topo: "Fat-Tree", color: "#4d6bfe", note: "受出口限制用H800，IB互联" },
    { name: "阿里云 PAI 集群", org: "阿里云", gpus: "万卡级 H800/A800", net: "RoCE 400GbE", topo: "Leaf-Spine", color: "#ff6a00", note: "国内最大RoCE AI集群之一，训练Qwen系列" },
    { name: "字节 MegaScale", org: "字节跳动", gpus: "10,000+ H800", net: "RoCE 400GbE + IB混合", topo: "Fat-Tree", color: "#fe2c55", note: "MegaScale论文详述万卡RoCE集群工程优化" },
    { name: "华为 Atlas 900 A3", org: "华为", gpus: "384颗昇腾910C", net: "UBoE (UnifiedBus)", topo: "UB-Mesh全光", color: "#cf0a2c", note: "已交付300+套，目前全球最强AI超节点。UB-Mesh全光互联。" },
    { name: "华为 Atlas 950 (2026)", org: "华为", gpus: "8,192颗昇腾950", net: "UBoE / RoCE", topo: "UB-Mesh全光", color: "#cf0a2c", note: "SuperPoD 16PB/s带宽，2.1μs延迟。64个组成SuperCluster(52万NPU,524 EFLOPS)" },
  ];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>全球主要AI集群网络方案</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {clusters.map(c => (
          <div key={c.name} style={{ padding: 14, borderRadius: 8, background: "rgba(15,23,42,0.5)", border: `1px solid ${c.color}20` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: c.color }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0" }}>{c.name}</span>
            </div>
            <div style={{ fontSize: 10, color: c.color, marginBottom: 4 }}>{c.org} · {c.gpus}</div>
            <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
              {[c.net, c.topo].map((tag, i) => (
                <span key={i} style={{ fontSize: 10, padding: "2px 6px", borderRadius: 3, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.3)", color: "#94a3b8" }}>{tag}</span>
              ))}
            </div>
            <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{c.note}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, fontSize: 11, color: "#475569", lineHeight: 1.5 }}>
        趋势：海外超算多用 <strong style={{ color: "#0ea5e9" }}>IB</strong>，Meta等超大规模厂商转向 <strong style={{ color: "#34d399" }}>RoCE</strong>，中国厂商因供应链因素更多采用 <strong style={{ color: "#34d399" }}>RoCE</strong>。NVL72模糊了节点内外边界。
      </div>
    </div>
  );
}

// ============================================================================
// 6. DECISION TREE
// ============================================================================
function DecisionTree() {
  const [ans, setAns] = useState({});
  const qs = [
    { id: "scale", q: "集群规模？", opts: [{ l: "< 256 GPU", v: "small" }, { l: "256-2048 GPU", v: "mid" }, { l: "2000+ GPU", v: "large" }] },
    { id: "budget", q: "预算敏感度？", opts: [{ l: "不差钱(极致性能)", v: "perf" }, { l: "性价比优先", v: "value" }] },
    { id: "workload", q: "主要负载？", opts: [{ l: "大模型训练(TP/PP)", v: "train" }, { l: "推理/微调", v: "infer" }, { l: "混合", v: "mixed" }] },
  ];

  const getRec = () => {
    const { scale, budget, workload } = ans;
    if (!scale || !budget || !workload) return null;
    if (scale === "small" && workload === "infer") return { rec: "RoCE 400GbE + NVLink节点", reason: "小规模推理集群不需要IB。400GbE RoCE足够，成本低很多。节点内用NVLink的DGX/HGX即可。" };
    if (scale === "small") return { rec: "InfiniBand NDR 或 RoCE 400GbE", reason: "256卡以下两者都合适。IB简单可靠，RoCE省钱但需调优。如果团队没有网络专家，IB更省心。" };
    if (budget === "perf" && workload === "train") return { rec: "InfiniBand NDR/XDR + NVLink", reason: "追求极致训练性能选IB。1-2μs延迟对AllReduce效率影响巨大。配合NVLink节点内全互联是工业标准。" };
    if (budget === "value" && scale === "large") return { rec: "RoCE 800GbE + Rail-Optimized拓扑", reason: "大规模+高性价比 = RoCE。Meta/字节/阿里已验证万卡级RoCE集群。Rail拓扑减少交叉流量。节省的$200万+可以多买GPU。" };
    if (scale === "large") return { rec: "RoCE 800GbE 或 IB NDR（取决于预算）", reason: "万卡级以上RoCE成本优势巨大。但如果是训练最大的模型且预算允许，IB的低延迟和稳定性仍然值得。也可以Rail混合架构。" };
    return { rec: "RoCE 400/800GbE + NVLink节点", reason: "综合考虑，RoCE是2025年大多数场景的默认选择。多厂商、成本低、够用。关键是投入精力调优PFC/ECN。" };
  };
  const rec = getRec();

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>网络选型决策树</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {qs.map(q => (
          <div key={q.id}>
            <div style={{ fontSize: 13, color: "#cbd5e1", fontWeight: 500, marginBottom: 5 }}>{q.q}</div>
            <div style={{ display: "flex", gap: 6 }}>
              {q.opts.map(o => (
                <button key={o.v} onClick={() => setAns(p => ({ ...p, [q.id]: o.v }))} style={{
                  padding: "6px 14px", borderRadius: 6, fontSize: 12, cursor: "pointer",
                  background: ans[q.id] === o.v ? "rgba(14,165,233,0.12)" : "rgba(30,41,59,0.4)",
                  border: `1px solid ${ans[q.id] === o.v ? "rgba(14,165,233,0.5)" : "rgba(51,65,85,0.3)"}`,
                  color: ans[q.id] === o.v ? "#7dd3fc" : "#64748b", fontWeight: ans[q.id] === o.v ? 600 : 400,
                }}>{o.l}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {rec && (
        <div style={{ marginTop: 16, padding: 14, borderRadius: 8, background: "rgba(52,211,153,0.06)", border: "1px solid rgba(52,211,153,0.25)" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#34d399", marginBottom: 4 }}>推荐：{rec.rec}</div>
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
          <span style={{ color: "#0ea5e9", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>集群网络</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[["arch", "三层架构"], ["proto", "协议对比"], ["topo", "拓扑结构"], ["cost", "带宽成本"], ["cluster", "谁在用"], ["decide", "选型"], ["glossary", "术语"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "radial-gradient(rgba(14,165,233,0.2) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "20%", left: "15%", width: 320, height: 320, background: "rgba(14,165,233,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "20%", right: "20%", width: 260, height: 260, background: "rgba(52,211,153,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(14,165,233,0.3)", background: "rgba(14,165,233,0.05)", color: "#7dd3fc", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#0ea5e9", borderRadius: "50%", display: "inline-block" }} /> 新模块 · 集群网络
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #0ea5e9, #22d3ee, #34d399)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI 集群网络拓扑</span><br />
          <span style={{ color: "#e2e8f0" }}>深度解析指南</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 600, margin: "0 auto 36px", lineHeight: 1.7 }}>
          <Tip t="NVLink">NVLink</Tip> · <Tip t="InfiniBand">InfiniBand</Tip> · <Tip t="RoCE">RoCE</Tip>——
          从纳秒级GPU直连到万卡集群组网，全面理解驱动AI训练的网络基础设施。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "三层架构", id: "arch", i: "🏗" }, { l: "协议对比", id: "proto", i: "⚡" }, { l: "拓扑结构", id: "topo", i: "🔗" }, { l: "选型指南", id: "decide", i: "🧭" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · 集群网络</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#7dd3fc", fontWeight: 600, fontSize: 14 }}>{k}</span>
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

      <section id="arch" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 网络分层</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>三层网络，各司其职</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          AI集群网络分为节点内(GPU↔GPU)、节点间(Server↔Server)、集群外(Storage/Internet)三层，每层技术选择完全不同：
        </p>
        <ThreeLayerArch />
      </section>

      <Div />

      <section id="proto" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 协议深度对比</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>NVLink vs InfiniBand vs RoCE vs PCIe</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          四种互联技术在带宽、延迟、成本、流控机制上的全面对比：
        </p>
        <ProtocolCompare />
      </section>

      <Div />

      <section id="topo" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 拓扑结构</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>怎么连？四种主流拓扑</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从经典Fat-Tree到NVL72超级节点，不同拓扑适配不同规模和硬件：
        </p>
        <TopologyExplorer />
      </section>

      <Div />

      <section id="cost" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>04 · 性能与成本</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>带宽、延迟、成本全景图</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从纳秒到微秒，从GB/s到TB/s，一张图看懂所有互联技术的量级差异：
        </p>
        <CostLatencyCompare />
      </section>

      <Div />

      <section id="cluster" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>05 · 实战案例</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>全球主要AI集群网络方案</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从xAI十万卡集群到DeepSeek两千卡精简方案，9个顶级集群的网络选择：
        </p>
        <WhoUsesWhat />
      </section>

      <Div />

      <section id="decide" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#0ea5e9", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>06 · 选型指南</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>IB 还是 RoCE？三问决定</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          根据集群规模、预算和工作负载，获取网络方案推荐：
        </p>
        <DecisionTree />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: AI集群网络拓扑</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>2025趋势：RoCE份额超越IB · NVL72模糊节点边界 · UEC推动以太网标准化</p>
      </footer>
    </div>
  );
}
