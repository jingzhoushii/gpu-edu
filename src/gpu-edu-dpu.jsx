import { useState, useEffect, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  DPU: { en: "Data Processing Unit", desc: "数据处理单元：集成ARM CPU + 网络接口 + 硬件加速器的SoC芯片。安装在网卡(NIC)上，以线速处理网络/存储/安全任务，把CPU从基础设施工作中解放出来。被称为数据中心'第三支柱'(CPU/GPU/DPU)。" },
  SmartNIC: { en: "Smart Network Interface Card", desc: "智能网卡：比传统NIC多了可编程处理能力的网卡。DPU是SmartNIC的进阶版本——除了网络加速，还能运行完整OS、做存储控制和安全隔离。" },
  IPU: { en: "Infrastructure Processing Unit", desc: "基础设施处理单元：Intel对DPU的称呼。功能类似但强调基础设施虚拟化卸载。Intel IPU E2100/E2200是代表产品，被Google云采用。" },
  BlueField: { en: "NVIDIA BlueField DPU", desc: "NVIDIA/Mellanox的DPU产品线。BF-3是400Gb/s+16核ARM A78+PCIe Gen5 Switch；BF-4升级到800Gb/s+64核Grace CPU+PCIe Gen6，性能提升6倍。" },
  DOCA: { en: "Data-Center Infrastructure On-a-Chip Architecture", desc: "NVIDIA DPU的软件开发框架，类似于GPU领域的CUDA。提供API和工具让开发者构建容器化的DPU加速服务（网络/存储/安全）。" },
  Pensando: { en: "AMD Pensando DPU", desc: "AMD以$19亿收购的DPU公司。Elba(200G)/Salina(400G)系列，P4可编程，已大规模部署在Goldman Sachs、Azure、Oracle Cloud。Pollara 400是其AI NIC。" },
  "AWS Nitro": { en: "AWS Nitro System", desc: "DPU的先驱：AWS自研的SoC，把虚拟化、网络、存储、安全全部从主CPU卸载到专用芯片。是AWS能提供裸金属级性能的秘密武器，启发了整个DPU行业。" },
  NVMeoF: { en: "NVMe over Fabrics", desc: "通过网络访问NVMe SSD的协议。DPU内置NVMeoF加速器，让远端存储像本地SSD一样快速访问。是AI集群数据加载的关键技术。" },
  GPUDirect: { en: "GPUDirect Storage / RDMA", desc: "NVIDIA技术：数据直接在GPU显存和网络/存储之间传输，不经过CPU和系统内存。DPU通过GPUDirect实现GPU和远端存储的直通，减少拷贝。" },
  RDMA: { en: "Remote Direct Memory Access", desc: "远程直接内存访问：绕过操作系统内核，GPU/CPU直接读写远端内存。DPU内置RDMA硬件引擎，是实现低延迟网络通信的基础。" },
  "P4可编程": { en: "P4 Programmable Pipeline", desc: "P4是一种网络编程语言，让用户自定义数据包的解析/匹配/动作逻辑。AMD Pensando和Intel IPU都支持P4，提供比固定功能加速器更高的灵活性。" },
  "零信任": { en: "Zero-Trust Security", desc: "零信任安全架构：DPU作为信任根(Root of Trust)，在数据进出服务器时强制执行安全策略（防火墙/加密/隔离），即使主机被入侵也无法绕过DPU的安全检查。" },
  "虚拟化卸载": { en: "Virtualization Offload", desc: "把vSwitch、防火墙、负载均衡等虚拟化基础设施从CPU卸载到DPU。AWS Nitro首创此模式，节省了~30%的CPU算力用于实际业务。" },
  "KV Cache卸载": { en: "KV Cache Offload", desc: "AI推理新场景：把GPU HBM中的KV Cache转移到DPU连接的NVMe存储上。NVIDIA Dynamo + BlueField-4实现GPU→DPU→NVMe的KV Cache分层存储。" },
  ConnectX: { en: "ConnectX NIC", desc: "NVIDIA/Mellanox的高性能网卡系列。ConnectX-7(400G)/ConnectX-8(800G)/ConnectX-9(BF-4内置)。支持InfiniBand和以太网双模，内置RDMA引擎。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(168,85,247,0.5)", color: "#c4b5fd", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 280, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(168,85,247,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#a78bfa", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// 1. WHAT IS DPU - THREE PILLARS + ARCHITECTURE
// ============================================================================
function WhatIsDPU() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Three pillars */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>数据中心三大支柱</h3>
        <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 14px", lineHeight: 1.6 }}>
          CPU负责通用计算，GPU负责并行加速，<Tip t="DPU">DPU</Tip>负责数据搬运和基础设施——三者构成现代AI数据中心的"铁三角"。
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          {[
            { name: "CPU", role: "通用计算", color: "#60a5fa", tasks: ["操作系统/调度", "控制平面逻辑", "应用业务代码", "模型编排"] },
            { name: "GPU / NPU", role: "并行加速", color: "#34d399", tasks: ["矩阵运算(GEMM)", "模型训练/推理", "图像/视频处理", "科学模拟"] },
            { name: "DPU", role: "数据搬运+基础设施", color: "#a78bfa", tasks: ["网络收发/路由/加密", "存储虚拟化(NVMeoF)", "安全隔离/防火墙", "虚拟交换机(vSwitch)"] },
          ].map(p => (
            <div key={p.name} style={{ padding: 16, borderRadius: 10, background: `${p.color}06`, border: `1.5px solid ${p.color}25`, textAlign: "center" }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: p.color }}>{p.name}</div>
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2, marginBottom: 10 }}>{p.role}</div>
              {p.tasks.map((t, i) => <div key={i} style={{ fontSize: 11, color: "#64748b", lineHeight: 1.6 }}><span style={{ color: p.color }}>·</span> {t}</div>)}
            </div>
          ))}
        </div>
      </div>

      {/* DPU internal architecture SVG */}
      <div style={card}>
        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>DPU芯片内部架构</h3>
        <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 12px", lineHeight: 1.5 }}>
          DPU = <Tip t="ConnectX">高速网卡</Tip> + ARM CPU + 硬件加速器 + PCIe Switch，集成在一块PCIe卡上：
        </p>
        <svg viewBox="0 0 560 180" style={{ width: "100%" }}>
          <rect width="560" height="180" fill="#020617" rx={8}/>
          {/* Card outline */}
          <rect x={30} y={12} width={500} height={155} rx={6} fill="#0f172a" stroke="#a78bfa33" strokeWidth={1}/>
          <text x={280} y={26} textAnchor="middle" fill="#a78bfa" fontSize={8} fontWeight="600">DPU PCIe Card (如 BlueField-3/4)</text>
          {/* ARM CPU */}
          <rect x={45} y={35} width={110} height={55} rx={4} fill="#60a5fa10" stroke="#60a5fa35" strokeWidth={0.7}/>
          <text x={100} y={50} textAnchor="middle" fill="#60a5fa" fontSize={7.5} fontWeight="600">ARM CPU</text>
          <text x={100} y={62} textAnchor="middle" fill="#64748b" fontSize={6}>16-64核 Neoverse</text>
          <text x={100} y={72} textAnchor="middle" fill="#64748b" fontSize={6}>DDR5 16-128GB</text>
          <text x={100} y={82} textAnchor="middle" fill="#64748b" fontSize={5.5}>运行Linux/DOCA/容器</text>
          {/* Network Engine */}
          <rect x={170} y={35} width={110} height={55} rx={4} fill="#34d39910" stroke="#34d39935" strokeWidth={0.7}/>
          <text x={225} y={50} textAnchor="middle" fill="#34d399" fontSize={7.5} fontWeight="600">网络引擎</text>
          <text x={225} y={62} textAnchor="middle" fill="#64748b" fontSize={6}>ConnectX NIC核心</text>
          <text x={225} y={72} textAnchor="middle" fill="#64748b" fontSize={6}>RDMA / RoCE / IB</text>
          <text x={225} y={82} textAnchor="middle" fill="#64748b" fontSize={5.5}>400-800 Gb/s线速</text>
          {/* Hardware Accelerators */}
          <rect x={295} y={35} width={110} height={55} rx={4} fill="#fbbf2410" stroke="#fbbf2435" strokeWidth={0.7}/>
          <text x={350} y={50} textAnchor="middle" fill="#fbbf24" fontSize={7.5} fontWeight="600">硬件加速器</text>
          <text x={350} y={62} textAnchor="middle" fill="#64748b" fontSize={6}>加密/解密(AES/TLS)</text>
          <text x={350} y={72} textAnchor="middle" fill="#64748b" fontSize={6}>正则/压缩/CRC</text>
          <text x={350} y={82} textAnchor="middle" fill="#64748b" fontSize={5.5}>vSwitch / 防火墙</text>
          {/* PCIe Switch */}
          <rect x={420} y={35} width={95} height={55} rx={4} fill="#f8717110" stroke="#f8717135" strokeWidth={0.7}/>
          <text x={467} y={50} textAnchor="middle" fill="#f87171" fontSize={7.5} fontWeight="600">PCIe Switch</text>
          <text x={467} y={62} textAnchor="middle" fill="#64748b" fontSize={6}>Gen5/Gen6 x16</text>
          <text x={467} y={72} textAnchor="middle" fill="#64748b" fontSize={6}>连接Host CPU/GPU</text>
          <text x={467} y={82} textAnchor="middle" fill="#64748b" fontSize={5.5}>NVMe SSD直通</text>
          {/* Internal bus */}
          <rect x={45} y={97} width={470} height={8} rx={2} fill="#a78bfa08" stroke="#a78bfa22" strokeWidth={0.5}/>
          <text x={280} y={103} textAnchor="middle" fill="#a78bfa" fontSize={5}>片内高速总线 (ARM ↔ 网络引擎 ↔ 加速器 ↔ PCIe)</text>
          {/* External ports */}
          <rect x={45} y={115} width={110} height={18} rx={3} fill="#34d39908" stroke="#34d39920" strokeWidth={0.5}/>
          <text x={100} y={127} textAnchor="middle" fill="#34d399" fontSize={6}>↕ 网络端口 (QSFP 400/800G)</text>
          <rect x={170} y={115} width={110} height={18} rx={3} fill="#f8717108" stroke="#f8717120" strokeWidth={0.5}/>
          <text x={225} y={127} textAnchor="middle" fill="#f87171" fontSize={6}>↕ PCIe 连主机 (CPU/GPU)</text>
          <rect x={295} y={115} width={110} height={18} rx={3} fill="#fbbf2408" stroke="#fbbf2420" strokeWidth={0.5}/>
          <text x={350} y={127} textAnchor="middle" fill="#fbbf24" fontSize={6}>↕ NVMe SSD (存储)</text>
          <rect x={420} y={115} width={95} height={18} rx={3} fill="#64748b08" stroke="#64748b20" strokeWidth={0.5}/>
          <text x={467} y={127} textAnchor="middle" fill="#64748b" fontSize={6}>↕ 管理口 (1GbE)</text>
          {/* Bottom note */}
          <text x={280} y={150} textAnchor="middle" fill="#475569" fontSize={7}>DPU同时面向网络(外部)和主机(内部)，是数据进出服务器的"安检门+高速公路"</text>
          <text x={280} y={162} textAnchor="middle" fill="#64748b" fontSize={6}>BF-3: 22B晶体管 ≤150W · BF-4: 64B晶体管 800Gb/s · 功耗等效300个CPU核</text>
        </svg>
      </div>
    </div>
  );
}

// ============================================================================
// 2. DPU IN AI CLUSTER - DATA FLOW
// ============================================================================
function DPUDataFlow() {
  const [sel, setSel] = useState("train");
  const flows = {
    train: {
      name: "训练集群", color: "#34d399",
      desc: "训练时DPU主要做：① RDMA网络加速(AllReduce梯度同步) ② 多租户GPU隔离 ③ 存储数据加载加速 ④ 网络安全策略执行",
      steps: [
        { from: "GPU", to: "DPU", label: "梯度数据 → RDMA发送", color: "#34d399" },
        { from: "DPU", to: "网络", label: "线速转发 (加密+流控)", color: "#60a5fa" },
        { from: "网络", to: "DPU'", label: "远端节点接收", color: "#60a5fa" },
        { from: "DPU'", to: "GPU'", label: "GPUDirect RDMA写入显存", color: "#34d399" },
        { from: "存储", to: "DPU", label: "训练数据NVMeoF加载", color: "#fbbf24" },
        { from: "DPU", to: "GPU", label: "GPUDirect Storage直通", color: "#fbbf24" },
      ],
    },
    infer: {
      name: "推理集群", color: "#a78bfa",
      desc: "推理时DPU新角色：① KV Cache卸载到NVMe ② 请求路由/负载均衡 ③ API安全/限流 ④ 多模型多租户隔离",
      steps: [
        { from: "客户端", to: "DPU", label: "API请求 → 安全检查+限流", color: "#a78bfa" },
        { from: "DPU", to: "GPU", label: "路由到对应模型/实例", color: "#34d399" },
        { from: "GPU", to: "DPU", label: "KV Cache溢出 → NVMe卸载", color: "#fbbf24" },
        { from: "DPU", to: "NVMe", label: "NVIDIA Dynamo KV Block管理", color: "#fbbf24" },
        { from: "NVMe", to: "DPU", label: "KV Cache召回 → GPU HBM", color: "#fb923c" },
        { from: "GPU", to: "DPU", label: "推理结果 → 加密 → 响应", color: "#60a5fa" },
      ],
    },
    cloud: {
      name: "云基础设施", color: "#0ea5e9",
      desc: "云场景下DPU是虚拟化引擎：① vSwitch卸载 ② 虚拟存储控制器 ③ 零信任安全 ④ 裸金属级性能（无虚拟化税）",
      steps: [
        { from: "租户VM", to: "DPU", label: "网络流量 → vSwitch(OVS卸载)", color: "#0ea5e9" },
        { from: "DPU", to: "物理网络", label: "VXLAN封装/解封+加密", color: "#60a5fa" },
        { from: "租户VM", to: "DPU", label: "存储I/O → NVMe虚拟化", color: "#fbbf24" },
        { from: "DPU", to: "存储集群", label: "NVMeoF远端SSD透传", color: "#fbbf24" },
        { from: "管理面", to: "DPU", label: "安全策略/微分段下发", color: "#f87171" },
        { from: "DPU", to: "—", label: "L4防火墙 + Root of Trust", color: "#f87171" },
      ],
    },
  };
  const cur = flows[sel];

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>DPU在AI集群中的数据流</h3>
      <div style={{ display: "flex", gap: 5, marginBottom: 14 }}>
        {Object.entries(flows).map(([k, v]) => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "6px 14px", borderRadius: 6, fontSize: 12, cursor: "pointer",
            background: sel === k ? `${v.color}12` : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? v.color + "44" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? v.color : "#64748b", fontWeight: sel === k ? 600 : 400,
          }}>{v.name}</button>
        ))}
      </div>
      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: cur.color, marginBottom: 6 }}>{cur.name}中的DPU</div>
        <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.6, marginBottom: 12 }}>{cur.desc}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {cur.steps.map((s, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "70px 20px 70px 1fr", gap: 6, alignItems: "center", padding: "6px 10px", borderRadius: 5, background: `${s.color}05`, border: `1px solid ${s.color}12` }}>
              <span style={{ fontSize: 10, fontWeight: 600, color: "#e2e8f0", textAlign: "center" }}>{s.from}</span>
              <span style={{ fontSize: 10, color: s.color, textAlign: "center" }}>→</span>
              <span style={{ fontSize: 10, fontWeight: 600, color: "#e2e8f0", textAlign: "center" }}>{s.to}</span>
              <span style={{ fontSize: 11, color: s.color }}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. PRODUCT COMPARISON
// ============================================================================
function ProductCompare() {
  const [sel, setSel] = useState(null);
  const products = [
    {
      id: "bf4", name: "NVIDIA BlueField-4", gen: "2026", color: "#76b900",
      net: "800 Gb/s (CX-9)", cpu: "64核 Grace (Neoverse V2)", mem: "128GB LPDDR5",
      pcie: "Gen6 x16", sw: "DOCA 3.x", power: "~200W",
      pros: ["最强性能(6x BF-3)", "Grace CPU算力极高", "NVIDIA全栈生态(CUDA+DOCA)", "KV Cache卸载(Dynamo)", "Vera Rubin NVL144内置"],
      cons: ["价格最高", "NVIDIA锁定", "2026才量产"],
      deploy: "NVIDIA DGX/HGX/GB系列, 超算, VAST Data存储",
    },
    {
      id: "bf3", name: "NVIDIA BlueField-3", gen: "2023", color: "#0ea5e9",
      net: "400 Gb/s (CX-7)", cpu: "16核 ARM A78", mem: "16GB DDR5",
      pcie: "Gen5 x16+Switch", sw: "DOCA 2.x", power: "≤150W",
      pros: ["当前最成熟的DPU", "IB+以太网双模", "Spectrum-X核心组件", "VAST/WEKA存储验证", "等效300 CPU核卸载"],
      cons: ["BF-4发布后将过时", "ARM侧内存带宽有限"],
      deploy: "云厂商AI集群, Spectrum-X以太网, 存储JBOF",
    },
    {
      id: "pensando", name: "AMD Pensando Salina", gen: "2025", color: "#ed1c24",
      net: "400 Gb/s", cpu: "16核 ARM A72", mem: "16GB DDR5",
      pcie: "Gen5", sw: "P4可编程 + DSC SDK", power: "~100W",
      pros: ["P4可编程灵活性最强", "超大规模验证(Azure/Oracle)", "功耗较低", "Pollara 400 AI NIC配套", "UEC联盟核心成员"],
      cons: ["无InfiniBand支持", "生态不如NVIDIA", "AI专属功能较少"],
      deploy: "Azure, Oracle Cloud, Goldman Sachs, 企业私有云",
    },
    {
      id: "intel", name: "Intel IPU E2200", gen: "2025", color: "#0071c5",
      net: "400 Gb/s", cpu: "24核 ARM Neoverse N2", mem: "LPDDR5",
      pcie: "Gen5 x32+Switch", sw: "P4可编程 + IPDK", power: "75-150W",
      pros: ["Google Cloud已采用(E2100)", "PCIe Gen5 x32高带宽", "P4可编程", "NVMe存储透传", "Nitro架构启发"],
      cons: ["市场份额最小", "Intel DPU路线图不确定", "生态成熟度低"],
      deploy: "Google Cloud, 部分中国超算客户",
    },
    {
      id: "marvell", name: "Marvell OCTEON 10", gen: "2024", color: "#cc0000",
      net: "400 Gb/s", cpu: "36核 ARM Neoverse N2", mem: "DDR5",
      pcie: "Gen5", sw: "Marvell SDK + DPDK", power: "~75W",
      pros: ["业界首个5nm DPU", "3倍计算性能提升", "50%功耗降低", "内联ML/AI加速(100x)", "电信5G验证"],
      cons: ["AI集群部署案例较少", "生态需要发展", "知名度低于NVIDIA/AMD"],
      deploy: "电信运营商, 企业网络, 边缘计算",
    },
    {
      id: "nitro", name: "AWS Nitro System", gen: "2017→", color: "#ff9900",
      net: "100-400 Gb/s", cpu: "自研ARM SoC", mem: "集成",
      pcie: "Gen4/5", sw: "AWS专用固件", power: "~25W(低功耗)",
      pros: ["DPU先驱(2017年)", "AWS全部EC2实例内置", "裸金属级性能", "最低虚拟化开销", "安全隔离标杆"],
      cons: ["不对外销售", "仅AWS内部使用", "功能定制化(非通用)"],
      deploy: "AWS所有EC2实例 · 启发了整个DPU行业",
    },
  ];
  const cur = sel ? products.find(p => p.id === sel) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6 }}>
        {products.map(p => (
          <button key={p.id} onClick={() => setSel(sel === p.id ? null : p.id)} style={{
            padding: 10, borderRadius: 8, textAlign: "center", cursor: "pointer", transition: "all 0.2s",
            background: sel === p.id ? `${p.color}12` : "rgba(15,23,42,0.5)",
            border: `1.5px solid ${sel === p.id ? p.color + "55" : "rgba(51,65,85,0.35)"}`,
          }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: p.color, margin: "0 auto 4px" }} />
            <div style={{ fontSize: 10, fontWeight: 700, color: "#e2e8f0", lineHeight: 1.2 }}>{p.name.split(" ").slice(-1)}</div>
            <div style={{ fontSize: 8, color: p.color, marginTop: 2 }}>{p.net}</div>
            <div style={{ fontSize: 8, color: "#475569" }}>{p.gen}</div>
          </button>
        ))}
      </div>

      {cur ? (
        <div style={{ ...card, borderColor: `${cur.color}30` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: cur.color }} />
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "#e2e8f0", margin: 0 }}>{cur.name}</h3>
            <span style={{ fontSize: 11, color: "#64748b" }}>{cur.gen}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 12 }}>
                {[{ l: "网络", v: cur.net }, { l: "CPU", v: cur.cpu }, { l: "内存", v: cur.mem }, { l: "PCIe", v: cur.pcie }, { l: "软件栈", v: cur.sw }, { l: "功耗", v: cur.power }].map((x, i) => (
                  <div key={i} style={{ padding: 6, borderRadius: 4, background: `${cur.color}06`, border: `1px solid ${cur.color}12` }}>
                    <div style={{ fontSize: 9, color: "#64748b" }}>{x.l}</div>
                    <div style={{ fontSize: 11, color: cur.color, fontWeight: 500, marginTop: 1 }}>{x.v}</div>
                  </div>
                ))}
              </div>
              <div style={{ padding: 8, borderRadius: 5, background: "rgba(251,191,36,0.05)", border: "1px solid rgba(251,191,36,0.15)", fontSize: 11, color: "#fbbf24" }}>
                <strong>部署：</strong>{cur.deploy}
              </div>
            </div>
            <div>
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "#34d399", marginBottom: 3 }}>✓ 优势</div>
                {cur.pros.map((p, i) => <div key={i} style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}><span style={{ color: "#34d399" }}>·</span> {p}</div>)}
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: "#f87171", marginBottom: 3 }}>✗ 劣势</div>
                {cur.cons.map((c, i) => <div key={i} style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5 }}><span style={{ color: "#f87171" }}>·</span> {c}</div>)}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ ...card, textAlign: "center", color: "#475569", padding: 24, fontSize: 13 }}>↑ 点击上方产品查看详细对比</div>
      )}

      {/* Quick compare table */}
      <div style={card}>
        <h4 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>关键参数速览</h4>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
            <thead>
              <tr>{["", "BF-4", "BF-3", "Pensando", "Intel IPU", "OCTEON 10", "Nitro"].map((h, i) => (
                <th key={i} style={{ padding: "6px 4px", borderBottom: "1px solid #1e293b", color: i === 0 ? "#64748b" : products[i - 1]?.color, textAlign: i === 0 ? "left" : "center", fontWeight: 600, fontSize: 10 }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {[
                ["网络速率", "800G", "400G", "400G", "400G", "400G", "100-400G"],
                ["CPU核心", "64 V2", "16 A78", "16 A72", "24 N2", "36 N2", "自研ARM"],
                ["PCIe", "Gen6", "Gen5", "Gen5", "Gen5", "Gen5", "Gen4/5"],
                ["P4可编程", "✗", "✗", "✓", "✓", "✗", "✗"],
                ["InfiniBand", "✓", "✓", "✗", "✗", "✗", "✗"],
                ["AI专属功能", "KV卸载", "GPUDirect", "AI NIC", "—", "内联ML", "—"],
              ].map((row, ri) => (
                <tr key={ri}>{row.map((cell, ci) => (
                  <td key={ci} style={{ padding: "5px 4px", borderBottom: "1px solid #0f172a", color: ci === 0 ? "#94a3b8" : cell === "✓" ? "#34d399" : cell === "✗" ? "#64748b" : "#cbd5e1", textAlign: ci === 0 ? "left" : "center", fontFamily: ci > 0 ? "monospace" : "inherit" }}>{cell}</td>
                ))}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. MARKET & ECOSYSTEM
// ============================================================================
function MarketEco() {
  const stats = [
    { label: "2024年DPU市场", value: "$11亿", color: "#a78bfa" },
    { label: "2034年预测", value: "$44亿", color: "#34d399" },
    { label: "年增长率", value: "15%", color: "#fbbf24" },
    { label: "云厂商采用率", value: "~50%", color: "#0ea5e9" },
  ];
  const eco = [
    { vendor: "NVIDIA", color: "#76b900", stack: "BlueField + ConnectX + Spectrum-X + DOCA", share: "DPU市场主导", note: "全栈AI生态：GPU+DPU+交换机+软件，Spectrum-X定义以太网AI网络标准" },
    { vendor: "AMD", color: "#ed1c24", stack: "Pensando + Pollara AI NIC + UEC标准", share: "超大规模主力", note: "P4可编程优势，超大规模客户验证。推动UEC开放以太网标准对抗NVIDIA封闭生态" },
    { vendor: "Intel", color: "#0071c5", stack: "IPU E2100/E2200 + IPDK + P4", share: "Google为主", note: "Google Cloud战略合作。IPU路线图受Intel整体战略影响，市场前景不确定" },
    { vendor: "AWS", color: "#ff9900", stack: "Nitro SoC + EFA + Trainium/Inferentia", share: "自用(不外卖)", note: "DPU概念先驱。Nitro让AWS EC2实现裸金属性能，每一代Nitro都推动行业标准" },
    { vendor: "Azure", color: "#0078d4", stack: "Azure Boost DPU + FPGA加速 + (AMD Pensando)", share: "自用+Pensando", note: "2024年推出自研Azure Boost DPU。同时大量采用AMD Pensando做网络卸载" },
    { vendor: "华为", color: "#cf0a2c", stack: "鲲鹏DPU + Atlas集群 + UnifiedBus", share: "中国市场", note: "自研DPU配合昇腾NPU和鲲鹏CPU。Atlas 950 SuperPoD中DPU负责UB-Mesh互联管理" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
        {stats.map(s => (
          <div key={s.label} style={{ ...card, padding: 14, textAlign: "center" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>
      <div style={card}>
        <h4 style={{ fontSize: 14, fontWeight: 600, color: "#e2e8f0", margin: "0 0 10px" }}>生态格局</h4>
        {eco.map(e => (
          <div key={e.vendor} style={{ display: "grid", gridTemplateColumns: "80px 1fr 90px", gap: 10, alignItems: "center", padding: "10px 0", borderBottom: "1px solid rgba(30,41,59,0.4)" }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: e.color }}>{e.vendor}</span>
            <div>
              <div style={{ fontSize: 11, color: "#cbd5e1", marginBottom: 2 }}>{e.stack}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>{e.note}</div>
            </div>
            <span style={{ fontSize: 10, color: e.color, textAlign: "right" }}>{e.share}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 5. DECISION GUIDE
// ============================================================================
function DecisionGuide() {
  const [ans, setAns] = useState({});
  const qs = [
    { id: "scene", q: "主要场景？", opts: [{ l: "AI训练集群", v: "train" }, { l: "AI推理/服务", v: "infer" }, { l: "云虚拟化", v: "cloud" }] },
    { id: "net", q: "网络类型？", opts: [{ l: "InfiniBand", v: "ib" }, { l: "以太网(RoCE)", v: "eth" }, { l: "都要", v: "both" }] },
    { id: "flex", q: "更看重？", opts: [{ l: "极致性能/全栈集成", v: "perf" }, { l: "灵活性/开放标准", v: "flex" }, { l: "成本优先", v: "cost" }] },
  ];
  const getRec = () => {
    const { scene, net, flex } = ans;
    if (!scene || !net || !flex) return null;
    if (net === "ib") return { rec: "NVIDIA BlueField-3/4", reason: "InfiniBand场景只有NVIDIA提供DPU方案(BlueField是唯一支持IB的DPU)。BF-3现在可用，BF-4在2026年随Vera Rubin上市。配合DOCA生态使用。" };
    if (scene === "infer" && flex === "perf") return { rec: "NVIDIA BlueField-4 + Dynamo", reason: "推理场景BF-4的KV Cache卸载功能是独家优势。NVIDIA Dynamo框架+BlueField-4实现GPU HBM → DPU → NVMe的KV Cache分层存储。" };
    if (scene === "train" && flex === "perf") return { rec: "NVIDIA BlueField-3 (当前) / BF-4 (2026)", reason: "训练集群追求极致性能选NVIDIA全栈：BlueField + Spectrum-X + GPUDirect。生态最完整，但成本最高。" };
    if (flex === "flex") return { rec: "AMD Pensando Salina / Pollara 400", reason: "P4可编程提供最高灵活性，可自定义数据包处理逻辑。超大规模验证充分（Azure/Oracle），UEC开放标准避免供应商锁定。" };
    if (flex === "cost") return { rec: "Marvell OCTEON 10 或 Intel IPU E2200", reason: "5nm的OCTEON 10功耗低(~75W)性能强，Intel IPU有Google背书。两者价格都低于NVIDIA/AMD，适合预算敏感场景。" };
    if (scene === "cloud") return { rec: "AMD Pensando + 自研方案参考", reason: "云虚拟化场景Pensando部署量最大。也可以参考AWS Nitro和Azure Boost的自研思路，用DPU消除虚拟化税。" };
    return { rec: "NVIDIA BlueField-3", reason: "不确定时选BF-3最稳妥——市场主导、生态最全、IB/以太网双模。" };
  };
  const rec = getRec();

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>DPU选型指南</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {qs.map(q => (
          <div key={q.id}>
            <div style={{ fontSize: 13, color: "#cbd5e1", fontWeight: 500, marginBottom: 5 }}>{q.q}</div>
            <div style={{ display: "flex", gap: 6 }}>
              {q.opts.map(o => (
                <button key={o.v} onClick={() => setAns(p => ({ ...p, [q.id]: o.v }))} style={{
                  padding: "6px 14px", borderRadius: 6, fontSize: 12, cursor: "pointer",
                  background: ans[q.id] === o.v ? "rgba(168,85,247,0.12)" : "rgba(30,41,59,0.4)",
                  border: `1px solid ${ans[q.id] === o.v ? "rgba(168,85,247,0.5)" : "rgba(51,65,85,0.3)"}`,
                  color: ans[q.id] === o.v ? "#c4b5fd" : "#64748b", fontWeight: ans[q.id] === o.v ? 600 : 400,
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
          <span style={{ color: "#a78bfa", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>DPU芯片</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {[["what", "什么是DPU"], ["flow", "数据流"], ["products", "产品对比"], ["market", "市场格局"], ["decide", "选型"], ["glossary", "术语"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "radial-gradient(rgba(168,85,247,0.2) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div style={{ position: "absolute", top: "22%", right: "18%", width: 300, height: 300, background: "rgba(168,85,247,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "20%", left: "15%", width: 260, height: 260, background: "rgba(96,165,250,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 800 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(168,85,247,0.3)", background: "rgba(168,85,247,0.05)", color: "#c4b5fd", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#a78bfa", borderRadius: "50%", display: "inline-block" }} /> 新模块 · DPU
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #a78bfa, #c084fc, #60a5fa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>DPU 芯片</span><br />
          <span style={{ color: "#e2e8f0" }}>数据中心第三支柱</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 600, margin: "0 auto 36px", lineHeight: 1.7 }}>
          <Tip t="BlueField">BlueField</Tip> · <Tip t="Pensando">Pensando</Tip> · <Tip t="IPU">Intel IPU</Tip> · <Tip t="AWS Nitro">Nitro</Tip>——
          从网络卸载到KV Cache管理，全面解读AI集群的"数据管家"。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "什么是DPU", id: "what", i: "🧩" }, { l: "数据流", id: "flow", i: "⚡" }, { l: "产品对比", id: "products", i: "🔬" }, { l: "选型指南", id: "decide", i: "🧭" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · DPU芯片</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#c4b5fd", fontWeight: 600, fontSize: 14 }}>{k}</span>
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

      <section id="what" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 认识DPU</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>CPU · GPU · DPU：数据中心铁三角</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          DPU把网络、存储、安全等"脏活累活"从CPU上接过来，让CPU和GPU专注计算：
        </p>
        <WhatIsDPU />
      </section>

      <Div />

      <section id="flow" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 集群角色</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>DPU在AI集群里做什么？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从训练梯度同步到推理KV Cache卸载，DPU是数据进出每台服务器的"安检门+高速公路"：
        </p>
        <DPUDataFlow />
      </section>

      <Div />

      <section id="products" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 产品对比</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>六大DPU方案全面对比</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          从NVIDIA BlueField到AWS Nitro，每款DPU的架构、性能、生态和适用场景：
        </p>
        <ProductCompare />
      </section>

      <Div />

      <section id="market" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>04 · 市场格局</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>$44亿市场，谁在角逐？</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          DPU市场15%年增长，NVIDIA/AMD/Intel/云厂商四方角力：
        </p>
        <MarketEco />
      </section>

      <Div />

      <section id="decide" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#a78bfa", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>05 · 选型指南</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>选哪个DPU？三问决定</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 24 }}>
          根据场景、网络类型和优先级，获取个性化推荐：
        </p>
        <DecisionGuide />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · 新模块: DPU芯片深度解析</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>2025趋势：DPU从网络卸载进化为AI推理基础设施(KV Cache) · BlueField-4定义下一代标准</p>
      </footer>
    </div>
  );
}
