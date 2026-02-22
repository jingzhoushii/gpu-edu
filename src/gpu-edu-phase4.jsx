import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================================
// GLOSSARY
// ============================================================================
const G = {
  "Die": { en: "Die/裸片", desc: "去掉封装外壳后的硅片，Die Shot是显微镜拍的芯片内部照片，可以看到各功能区域布局。" },
  "SM": { en: "Streaming Multiprocessor", desc: "GPU的基本计算车间，包含CUDA Core、Tensor Core、缓存等。SM数量直接决定GPU算力。" },
  "GPC": { en: "Graphics Processing Cluster", desc: "图形处理簇，多个SM组成一个GPC，GPC内共享光栅化引擎等资源。H100有8个GPC。" },
  "HBM": { en: "High Bandwidth Memory", desc: "高带宽内存，垂直堆叠的内存芯片，通过硅中介层与GPU相连，提供TB/s级带宽。" },
  "L2 Cache": { en: "L2缓存", desc: "所有SM共享的二级缓存。容量越大，命中率越高，减少对HBM的访问。H100有50MB，B200增至???。" },
  "NVLink": { en: "NVLink", desc: "GPU间高速互联接口，布局在Die边缘，通过SerDes收发器实现高速信号传输。" },
  "PCIe": { en: "PCIe接口", desc: "连接CPU和其他设备的通用接口，位于Die边缘，带宽低于NVLink但兼容性好。" },
  "Tensor Core": { en: "张量核心", desc: "矩阵运算加速单元，每代架构都在升级支持的精度和吞吐。Hopper支持FP8，Blackwell进一步提升。" },
  "TMA": { en: "Tensor Memory Accelerator", desc: "Hopper新增的张量内存加速器，硬件级异步数据搬运，减轻SM的数据加载负担。" },
  "Transformer Engine": { en: "Transformer引擎", desc: "NVIDIA从Hopper开始引入的专用硬件，自动在FP8和FP16之间切换精度，加速Transformer模型。" },
  "Chiplet": { en: "芯粒", desc: "把大芯片拆成小芯片分别制造再封装。B200用双Die封装，MI300X用多个芯粒组合。" },
  "CoWoS": { en: "CoWoS封装", desc: "台积电先进封装技术，用硅中介层把GPU Die和HBM连接，是当前AI芯片产能瓶颈之一。" },
  "IOD": { en: "I/O Die", desc: "AMD MI300X中的I/O芯粒，集成内存控制器和互联接口，与计算芯粒分离制造。" },
  "XCD": { en: "Accelerator Complex Die", desc: "AMD MI300X的计算芯粒，基于CDNA3架构，每个XCD包含多个计算单元(CU)。" },
  "CU": { en: "Compute Unit", desc: "AMD GPU的基本计算单元，类似NVIDIA的SM。MI300X共有304个CU。" },
  "Infinity Fabric": { en: "Infinity Fabric", desc: "AMD的芯片间互联技术，连接XCD芯粒与IOD，也用于多GPU和CPU-GPU互联。" },
  "制程": { en: "Process Node", desc: "芯片制造工艺，数字越小晶体管越小密度越高。4nm/5nm是当前AI芯片主流，3nm正在导入。" },
};

function Tip({ t, children }) {
  const [s, setS] = useState(false);
  const d = G[t];
  if (!d) return <span>{children || t}</span>;
  return (
    <span style={{ position: "relative", display: "inline-block" }} onMouseEnter={() => setS(true)} onMouseLeave={() => setS(false)}>
      <span style={{ borderBottom: "1px dashed rgba(52,211,153,0.5)", color: "#6ee7b7", cursor: "help" }}>{children || t}</span>
      {s && <span style={{ position: "absolute", zIndex: 999, bottom: "calc(100% + 8px)", left: "50%", transform: "translateX(-50%)", width: 272, padding: "10px 12px", borderRadius: 8, background: "rgba(15,23,42,0.97)", border: "1px solid rgba(52,211,153,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.6)", textAlign: "left" }}>
        <span style={{ display: "block", color: "#34d399", fontWeight: 600, fontSize: 11, marginBottom: 4 }}>{t} · {d.en}</span>
        <span style={{ display: "block", color: "#94a3b8", fontSize: 12, lineHeight: 1.6 }}>{d.desc}</span>
      </span>}
    </span>
  );
}

const card = { padding: 22, borderRadius: 12, background: "rgba(15,23,42,0.6)", border: "1px solid rgba(51,65,85,0.4)" };
const Div = () => <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}><div style={{ height: 1, background: "linear-gradient(90deg, transparent, rgba(51,65,85,0.5), transparent)" }} /></div>;

// ============================================================================
// H100 DIE MAP
// ============================================================================
const H100_BLOCKS = [
  { id: "gpc0", label: "GPC 0", sub: "16 SM · 2048 CUDA · 64 Tensor", x: 5, y: 12, w: 20, h: 35, color: "#22d3ee", desc: "图形处理簇0：包含16个SM，每个SM有128个CUDA Core和4个第四代Tensor Core（支持FP8）。" },
  { id: "gpc1", label: "GPC 1", sub: "16 SM", x: 27, y: 12, w: 20, h: 35, color: "#22d3ee", desc: "图形处理簇1：结构与GPC0相同。H100共8个GPC但实际启用7个（部分屏蔽提高良率）。" },
  { id: "gpc2", label: "GPC 2", sub: "16 SM", x: 49, y: 12, w: 20, h: 35, color: "#22d3ee", desc: "图形处理簇2：GPC内的SM共享纹理处理簇(TPC)和光栅引擎资源。" },
  { id: "gpc3", label: "GPC 3", sub: "18 SM", x: 71, y: 12, w: 24, h: 35, color: "#22d3ee", desc: "图形处理簇3：部分GPC包含更多SM以达到总计132个SM的规格。" },
  { id: "l2", label: "L2 Cache", sub: "50 MB", x: 5, y: 49, w: 90, h: 8, color: "#fbbf24", desc: "二级缓存，50MB容量被所有SM共享。相比A100的40MB增加了25%，减少HBM访问次数。" },
  { id: "gpc4", label: "GPC 4-7", sub: "4× GPC · 66 SM", x: 5, y: 59, w: 90, h: 18, color: "#60a5fa", desc: "剩余4个GPC分布在Die下半部分，结构与上方GPC相同。总计提供剩余的约66个SM。" },
  { id: "hbm_l", label: "HBM3", sub: "左侧3组", x: 0, y: 0, w: 4, h: 100, color: "#34d399", desc: "左侧3组HBM3堆栈，通过CoWoS硅中介层连接。每组由多层DRAM芯片垂直堆叠而成。" },
  { id: "hbm_r", label: "HBM3", sub: "右侧3组", x: 96, y: 0, w: 4, h: 100, color: "#34d399", desc: "右侧3组HBM3堆栈。共6组HBM3提供80GB容量和3.35TB/s带宽。H200升级为HBM3e达141GB。" },
  { id: "nvlink", label: "NVLink 4.0", sub: "18 links · 900GB/s", x: 5, y: 80, w: 60, h: 8, color: "#a78bfa", desc: "第四代NVLink接口，18条链路提供900GB/s双向带宽，通过Die底部的SerDes PHY实现。" },
  { id: "pcie", label: "PCIe 5.0", sub: "x16", x: 67, y: 80, w: 28, h: 8, color: "#64748b", desc: "PCIe Gen5 x16接口，128GB/s带宽，连接CPU和其他设备。" },
  { id: "tma", label: "TMA", sub: "×132", x: 5, y: 90, w: 40, h: 8, color: "#f472b6", desc: "Tensor Memory Accelerator：Hopper新增的异步数据搬运引擎，每个SM一个，硬件级管理复杂数据布局。" },
  { id: "te", label: "Transformer Engine", sub: "FP8动态精度", x: 47, y: 90, w: 48, h: 8, color: "#fb923c", desc: "Transformer引擎：自动在FP8和FP16之间切换精度，针对Transformer模型优化。FP8模式下吞吐翻倍。" },
];

// ============================================================================
// B200 DIE MAP (Blackwell dual-die)
// ============================================================================
const B200_BLOCKS = [
  // Die 0 internals (left half: x 5-46)
  { id: "sm_0", label: "SM ×80", sub: "5th Gen Tensor Core · Die 0", x: 5, y: 6, w: 38, h: 26, color: "#22d3ee", desc: "Die 0的SM阵列：第五代Tensor Core支持FP4精度，单Die约80个SM包含10240个CUDA Core。Blackwell双Die共160个SM。" },
  { id: "l2_0", label: "L2 Cache", sub: "Die 0", x: 5, y: 34, w: 38, h: 7, color: "#fbbf24", desc: "Die 0的L2缓存，Blackwell的L2总容量大幅增加，减少对HBM的访问压力。" },
  { id: "te_0", label: "Transformer Engine", sub: "FP4 · Die 0", x: 5, y: 43, w: 38, h: 7, color: "#fb923c", desc: "第二代Transformer Engine（Die 0部分），新增FP4精度支持，将推理吞吐在FP8基础上再翻倍。" },
  { id: "nvlink_0", label: "NVLink 5.0", sub: "Die 0 · 900GB/s", x: 5, y: 52, w: 38, h: 7, color: "#a78bfa", desc: "Die 0的NVLink 5.0接口，单Die 900GB/s，双Die合计1800GB/s双向带宽（H100的2倍）。" },
  // NV-HBI bridge (center: x 44-54)
  { id: "interlink", label: "NV-HBI", sub: "10 TB/s 桥接", x: 44, y: 6, w: 10, h: 53, color: "#fbbf24", desc: "NV-HBI（High Bandwidth Interface）：两个Die之间的超高速桥接互联，10TB/s带宽，使双Die对软件表现为单一GPU。NVIDIA为此投入约100亿美元研发。" },
  // Die 1 internals (right half: x 55-95)
  { id: "sm_1", label: "SM ×80", sub: "5th Gen Tensor Core · Die 1", x: 55, y: 6, w: 38, h: 26, color: "#60a5fa", desc: "Die 1的SM阵列：与Die 0完全对称。总计160个SM使B200算力达到H100的2.5倍以上，20480 CUDA Core + 640 Tensor Core。" },
  { id: "l2_1", label: "L2 Cache", sub: "Die 1", x: 55, y: 34, w: 38, h: 7, color: "#fbbf24", desc: "Die 1的L2缓存，两个Die的L2通过NV-HBI互联形成统一的缓存空间，实现全缓存一致性。" },
  { id: "te_1", label: "Transformer Engine", sub: "FP4 · Die 1", x: 55, y: 43, w: 38, h: 7, color: "#fb923c", desc: "第二代Transformer Engine（Die 1部分），与Die 0对称工作。" },
  { id: "nvlink_1", label: "NVLink 5.0", sub: "Die 1 · 900GB/s", x: 55, y: 52, w: 38, h: 7, color: "#a78bfa", desc: "Die 1的NVLink 5.0接口。支持NVLink网络直连最多576块GPU。" },
  // Bottom shared
  { id: "pcie_b", label: "PCIe Gen6 + RAS", sub: "接口 + 可靠性引擎", x: 5, y: 62, w: 88, h: 7, color: "#64748b", desc: "PCIe Gen6接口连接CPU，RAS（可靠性/可用性/可维护性）引擎和硬件安全模块对大规模集群至关重要。" },
  // HBM on sides
  { id: "hbm_b_l", label: "HBM3e", sub: "左侧4组", x: 0, y: 0, w: 4, h: 75, color: "#34d399", desc: "左侧4组HBM3e堆栈，采用12层堆叠技术，由Die 0的内存控制器管理。" },
  { id: "hbm_b_r", label: "HBM3e", sub: "右侧4组", x: 96, y: 0, w: 4, h: 75, color: "#34d399", desc: "右侧4组HBM3e，由Die 1管理。共8组HBM3e提供192GB容量和8TB/s带宽（H100的2.4倍）。" },
];

// ============================================================================
// MI300X DIE MAP
// ============================================================================
const MI300X_BLOCKS = [
  { id: "xcd0", label: "XCD 0", sub: "38 CU · CDNA3", x: 4, y: 6, w: 20, h: 28, color: "#ed1c24", desc: "加速器计算芯粒0，基于5nm工艺CDNA3架构，38个CU（Compute Unit），每个CU含64个流处理器。" },
  { id: "xcd1", label: "XCD 1", sub: "38 CU", x: 26, y: 6, w: 20, h: 28, color: "#ed1c24", desc: "加速器计算芯粒1，结构与XCD 0相同。" },
  { id: "xcd2", label: "XCD 2", sub: "38 CU", x: 48, y: 6, w: 20, h: 28, color: "#ed1c24", desc: "加速器计算芯粒2。MI300X共8个XCD，总计304个CU。" },
  { id: "xcd3", label: "XCD 3", sub: "38 CU", x: 70, y: 6, w: 22, h: 28, color: "#ed1c24", desc: "加速器计算芯粒3。8个XCD分为上下两层排列。" },
  { id: "xcd4", label: "XCD 4-7", sub: "4× XCD · 152 CU", x: 4, y: 36, w: 88, h: 16, color: "#ff6b6b", desc: "下层4个XCD（4-7），结构与上层相同。8个XCD采用5nm工艺，通过Infinity Fabric连接IOD。" },
  { id: "iod0", label: "IOD 0", sub: "I/O · 6nm", x: 4, y: 55, w: 42, h: 14, color: "#fbbf24", desc: "I/O芯粒0，采用6nm工艺（不同于XCD的5nm）。集成4个HBM3控制器和Infinity Fabric交换机。" },
  { id: "iod1", label: "IOD 1", sub: "I/O · 6nm", x: 50, y: 55, w: 42, h: 14, color: "#fbbf24", desc: "I/O芯粒1，与IOD 0对称。两个IOD共管理8个HBM3堆栈和所有对外互联接口。" },
  { id: "if", label: "Infinity Fabric", sub: "芯粒间互联", x: 4, y: 71, w: 88, h: 6, color: "#a78bfa", desc: "AMD的芯片间互联网络，连接8个XCD和2个IOD。总带宽约896GB/s，支持XGMI多GPU互联。" },
  { id: "hbm_mi_l", label: "HBM3", sub: "左4组", x: 0, y: 0, w: 3, h: 80, color: "#34d399", desc: "左侧4组HBM3堆栈，由IOD 0管理。" },
  { id: "hbm_mi_r", label: "HBM3", sub: "右4组", x: 97, y: 0, w: 3, h: 80, color: "#34d399", desc: "右侧4组HBM3。共8组HBM3提供192GB容量和5.3TB/s带宽。" },
  { id: "pcie_mi", label: "PCIe 5.0 + XGMI", sub: "互联接口", x: 4, y: 79, w: 88, h: 6, color: "#64748b", desc: "PCIe Gen5 x16用于CPU连接，XGMI（基于Infinity Fabric）用于多GPU互联，每方向896GB/s。" },
];

// ============================================================================
// DIE MAP COMPONENT
// ============================================================================
function DieMap({ blocks, title, subtitle, chipColor, stats }) {
  const [sel, setSel] = useState(null);
  const cur = blocks.find(b => b.id === sel);

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <div style={{ width: 10, height: 10, borderRadius: "50%", background: chipColor }} />
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#e2e8f0", margin: 0 }}>{title}</h3>
          <div style={{ fontSize: 12, color: "#64748b" }}>{subtitle}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 16 }}>
        {/* Die map */}
        <div style={{ position: "relative", background: "rgba(2,6,23,0.7)", borderRadius: 10, overflow: "hidden", paddingBottom: "100%" }}>
          <div style={{ position: "absolute", inset: 0 }}>
            {/* Die background grid */}
            <div style={{ position: "absolute", inset: 0, opacity: 0.06, backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)", backgroundSize: "10% 10%" }} />
            {/* Blocks */}
            {blocks.map(b => {
              const isSel = sel === b.id;
              return (
                <button key={b.id} onClick={() => setSel(isSel ? null : b.id)} style={{
                  position: "absolute", left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`,
                  borderRadius: 4, cursor: "pointer", transition: "all 0.25s", padding: 0,
                  background: `${b.color}${isSel ? "30" : "12"}`,
                  border: `1.5px solid ${b.color}${isSel ? "88" : "40"}`,
                  boxShadow: isSel ? `0 0 16px ${b.color}25, inset 0 0 20px ${b.color}10` : "none",
                  transform: isSel ? "scale(1.02)" : "scale(1)",
                  zIndex: isSel ? 10 : 1,
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  overflow: "hidden",
                }}>
                  <div style={{ fontSize: b.w > 15 ? 10 : 8, fontWeight: 600, color: b.color, lineHeight: 1.2, textAlign: "center" }}>{b.label}</div>
                  {b.w > 12 && <div style={{ fontSize: 7, color: `${b.color}88`, marginTop: 1, textAlign: "center" }}>{b.sub}</div>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Info card */}
          <div style={{ padding: 14, borderRadius: 8, background: "rgba(15,23,42,0.5)", border: "1px solid rgba(51,65,85,0.3)", flex: 1 }}>
            {cur ? (
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: cur.color }} />
                  <span style={{ fontSize: 15, fontWeight: 600, color: "#e2e8f0" }}>{cur.label}</span>
                  <span style={{ fontSize: 11, color: "#64748b" }}>{cur.sub}</span>
                </div>
                <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.7, margin: 0 }}>{cur.desc}</p>
              </div>
            ) : (
              <div style={{ color: "#475569", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
                ← 点击Die Map上的功能区块<br />查看详细说明
              </div>
            )}
          </div>

          {/* Quick stats */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {stats.map((s, i) => (
              <div key={i} style={{ padding: 8, borderRadius: 6, background: `${chipColor}08`, border: `1px solid ${chipColor}18`, textAlign: "center" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: chipColor }}>{s.value}</div>
                <div style={{ fontSize: 10, color: "#64748b", marginTop: 1 }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Legend */}
          <div style={{ padding: 10, borderRadius: 6, background: "rgba(15,23,42,0.4)" }}>
            <div style={{ fontSize: 10, color: "#475569", marginBottom: 6 }}>图例：</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {[...new Map(blocks.map(b => [b.color, b])).values()].slice(0, 6).map((b, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: b.color, opacity: 0.6 }} />
                  <span style={{ fontSize: 9, color: "#64748b" }}>{b.label.split(" ")[0]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// ARCHITECTURE EVOLUTION TIMELINE
// ============================================================================
function ArchTimeline() {
  const [sel, setSel] = useState("hopper");

  const arches = [
    { id: "volta", year: "2017", name: "Volta", chip: "V100", nm: "12nm", trans: "21.1B", sm: 80, mem: "16-32GB HBM2", feat: "首次引入Tensor Core，开启AI专用加速时代", color: "#64748b" },
    { id: "ampere", year: "2020", name: "Ampere", chip: "A100", nm: "7nm", trans: "54.2B", sm: 108, mem: "40-80GB HBM2e", feat: "第三代Tensor Core + 结构化稀疏(2:4) + MIG多实例GPU", color: "#94a3b8" },
    { id: "hopper", year: "2022", name: "Hopper", chip: "H100", nm: "4nm", trans: "80B", sm: 132, mem: "80GB HBM3", feat: "FP8精度 + Transformer Engine + TMA异步数据引擎 + NVLink4.0", color: "#22d3ee" },
    { id: "blackwell", year: "2024", name: "Blackwell", chip: "B200", nm: "4nm", trans: "208B", sm: 160, mem: "192GB HBM3e", feat: "双Die封装 + FP4精度 + 第二代Transformer Engine + NVLink5.0", color: "#34d399" },
    { id: "rubin", year: "2026E", name: "Rubin", chip: "R系列", nm: "3nm?", trans: "—", sm: "—", mem: "HBM4?", feat: "下一代架构（预计），可能引入HBM4和更先进的互联", color: "#fbbf24" },
  ];

  const cur = arches.find(a => a.id === sel);

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 16px" }}>NVIDIA 架构演进时间线</h3>

      {/* Timeline bar */}
      <div style={{ position: "relative", padding: "0 10px", marginBottom: 20 }}>
        <div style={{ position: "absolute", top: 14, left: 10, right: 10, height: 3, background: "rgba(51,65,85,0.4)", borderRadius: 2 }} />
        <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
          {arches.map(a => (
            <button key={a.id} onClick={() => setSel(a.id)} style={{
              display: "flex", flexDirection: "column", alignItems: "center", cursor: "pointer",
              background: "none", border: "none", padding: 0, position: "relative",
            }}>
              <div style={{
                width: sel === a.id ? 28 : 20, height: sel === a.id ? 28 : 20, borderRadius: "50%",
                background: sel === a.id ? a.color : "rgba(30,41,59,0.8)",
                border: `2px solid ${sel === a.id ? a.color : "rgba(51,65,85,0.5)"}`,
                transition: "all 0.3s",
                boxShadow: sel === a.id ? `0 0 12px ${a.color}40` : "none",
              }} />
              <div style={{ fontSize: 10, color: sel === a.id ? a.color : "#475569", marginTop: 6, fontWeight: sel === a.id ? 600 : 400 }}>{a.year}</div>
              <div style={{ fontSize: 11, color: sel === a.id ? "#e2e8f0" : "#64748b", fontWeight: 600 }}>{a.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Detail */}
      {cur && (
        <div style={{ padding: 16, borderRadius: 8, background: `${cur.color}08`, border: `1px solid ${cur.color}22` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 20, fontWeight: 800, color: cur.color }}>{cur.name}</span>
            <span style={{ fontSize: 13, color: "#94a3b8" }}>{cur.chip} · {cur.nm} · {cur.trans} 晶体管</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: cur.color }}>{cur.sm}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>SM数量</div>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: cur.color }}>{cur.nm}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>制程工艺</div>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,23,42,0.5)", textAlign: "center" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: cur.color }}>{cur.mem.split(" ")[0]}</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>显存</div>
            </div>
          </div>
          <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.6 }}>
            <strong style={{ color: cur.color }}>关键创新：</strong>{cur.feat}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PACKAGING TECHNOLOGY COMPARISON
// ============================================================================
function PackagingCompare() {
  const [sel, setSel] = useState("h100");

  const info = {
    h100: {
      name: "H100", type: "单Die + CoWoS-S（2.5D封装）",
      desc: "单个巨型GPU Die（814mm²，接近光刻极限）与6组HBM3水平排列在同一硅中介层上。这是经典的CoWoS-S封装方案。",
      note: "俯视图 · 所有组件水平排列在硅中介层上方",
    },
    b200: {
      name: "B200", type: "双Die + CoWoS-L（2.5D封装）",
      desc: "两个GPU Die水平并排放置，中间通过NV-HBI桥接互联（10TB/s），两侧各4组HBM3e。首次使用CoWoS-L桥接封装，突破单Die面积限制。",
      note: "俯视图 · 双Die水平并排，NV-HBI桥接连接",
    },
    mi300x: {
      name: "MI300X", type: "多Chiplet混合封装（2.5D + 3D）",
      desc: "8个XCD计算芯粒（5nm）3D堆叠在2个IOD I/O芯粒（6nm）上方，再与8组HBM3水平排列在硅中介层上。混合制程降低成本，总计153B晶体管。",
      note: "俯视图 · XCD在IOD上方3D堆叠，整体水平排列",
    },
  };

  const block = (label, color, w, h, sub, bold) => ({
    label, color, w, h, sub, bold: bold || false,
  });

  const cur = info[sel];

  // H100 top view layout: HBM HBM HBM | GPU Die | HBM HBM HBM
  const renderH100 = () => (
    <div>
      {/* Top view */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "20px 0" }}>
        {/* Left HBM group */}
        {[0, 1, 2].map(i => (
          <div key={`l${i}`} style={{ width: 36, height: 80, borderRadius: 4, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontSize: 8, color: "#34d399", fontWeight: 600 }}>HBM3</div>
            <div style={{ fontSize: 7, color: "#34d39988" }}>#{i}</div>
          </div>
        ))}
        {/* GPU Die */}
        <div style={{ width: 160, height: 100, borderRadius: 6, background: "rgba(34,211,238,0.12)", border: "2px solid rgba(34,211,238,0.4)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", margin: "0 6px", boxShadow: "0 0 20px rgba(34,211,238,0.08)" }}>
          <div style={{ fontSize: 13, color: "#22d3ee", fontWeight: 700 }}>GPU Die</div>
          <div style={{ fontSize: 10, color: "#22d3ee88" }}>GH100 · 814mm²</div>
          <div style={{ fontSize: 9, color: "#22d3ee66", marginTop: 2 }}>80B 晶体管 · 132 SM</div>
        </div>
        {/* Right HBM group */}
        {[3, 4, 5].map(i => (
          <div key={`r${i}`} style={{ width: 36, height: 80, borderRadius: 4, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontSize: 8, color: "#34d399", fontWeight: 600 }}>HBM3</div>
            <div style={{ fontSize: 7, color: "#34d39988" }}>#{i}</div>
          </div>
        ))}
      </div>
      {/* Substrate layer */}
      <div style={{ margin: "0 auto", maxWidth: 420 }}>
        <div style={{ height: 18, borderRadius: 4, background: "rgba(167,139,250,0.1)", border: "1px solid rgba(167,139,250,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#a78bfa", marginBottom: 3 }}>
          硅中介层 Silicon Interposer (CoWoS-S)
        </div>
        <div style={{ height: 14, borderRadius: 4, background: "rgba(100,116,139,0.1)", border: "1px solid rgba(100,116,139,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#64748b" }}>
          有机基板 Organic Substrate
        </div>
      </div>
    </div>
  );

  // B200 top view: HBM×4 | Die 0 | NV-HBI | Die 1 | HBM×4
  const renderB200 = () => (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "16px 0" }}>
        {/* Left HBM */}
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {[0, 1, 2, 3].map(i => (
            <div key={i} style={{ width: 32, height: 26, borderRadius: 3, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 7, color: "#34d399", fontWeight: 600 }}>
              HBM{i}
            </div>
          ))}
        </div>
        {/* Die 0 */}
        <div style={{ width: 120, height: 112, borderRadius: 6, background: "rgba(34,211,238,0.12)", border: "2px solid rgba(34,211,238,0.4)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", margin: "0 3px", boxShadow: "0 0 16px rgba(34,211,238,0.06)" }}>
          <div style={{ fontSize: 12, color: "#22d3ee", fontWeight: 700 }}>GPU Die 0</div>
          <div style={{ fontSize: 9, color: "#22d3ee88" }}>GB100 · 104B</div>
          <div style={{ fontSize: 8, color: "#22d3ee66" }}>~80 SM</div>
        </div>
        {/* NV-HBI bridge */}
        <div style={{ width: 22, height: 80, borderRadius: 4, background: "rgba(251,191,36,0.2)", border: "1px solid rgba(251,191,36,0.5)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: "0 0 10px rgba(251,191,36,0.1)" }}>
          <div style={{ fontSize: 7, color: "#fbbf24", fontWeight: 700, writingMode: "vertical-rl", letterSpacing: 1 }}>NV-HBI</div>
        </div>
        {/* Die 1 */}
        <div style={{ width: 120, height: 112, borderRadius: 6, background: "rgba(96,165,250,0.12)", border: "2px solid rgba(96,165,250,0.4)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", margin: "0 3px", boxShadow: "0 0 16px rgba(96,165,250,0.06)" }}>
          <div style={{ fontSize: 12, color: "#60a5fa", fontWeight: 700 }}>GPU Die 1</div>
          <div style={{ fontSize: 9, color: "#60a5fa88" }}>GB100 · 104B</div>
          <div style={{ fontSize: 8, color: "#60a5fa66" }}>~80 SM</div>
        </div>
        {/* Right HBM */}
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {[4, 5, 6, 7].map(i => (
            <div key={i} style={{ width: 32, height: 26, borderRadius: 3, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 7, color: "#34d399", fontWeight: 600 }}>
              HBM{i}
            </div>
          ))}
        </div>
      </div>
      {/* Bridge label */}
      <div style={{ textAlign: "center", marginBottom: 8 }}>
        <span style={{ fontSize: 10, color: "#fbbf24", padding: "2px 8px", borderRadius: 3, background: "rgba(251,191,36,0.08)" }}>← NV-HBI 桥接互联: 10 TB/s →</span>
      </div>
      {/* Substrate */}
      <div style={{ margin: "0 auto", maxWidth: 440 }}>
        <div style={{ height: 18, borderRadius: 4, background: "rgba(167,139,250,0.1)", border: "1px solid rgba(167,139,250,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#a78bfa", marginBottom: 3 }}>
          硅桥接 + 有机RDL基板 (CoWoS-L)
        </div>
        <div style={{ height: 14, borderRadius: 4, background: "rgba(100,116,139,0.1)", border: "1px solid rgba(100,116,139,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#64748b" }}>
          有机基板 Organic Substrate
        </div>
      </div>
    </div>
  );

  // MI300X: mixed 2.5D + 3D
  const renderMI300X = () => (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "10px 0" }}>
        {/* Left HBM */}
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {[0, 1, 2, 3].map(i => (
            <div key={i} style={{ width: 28, height: 22, borderRadius: 3, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 6, color: "#34d399", fontWeight: 600 }}>
              HBM{i}
            </div>
          ))}
        </div>

        {/* Center: stacked XCD over IOD */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0, margin: "0 4px" }}>
          {/* XCD layer (on top, 3D stacked) */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3, padding: 6, borderRadius: 6, background: "rgba(237,28,36,0.08)", border: "1.5px solid rgba(237,28,36,0.3)" }}>
            {[0,1,2,3,4,5,6,7].map(i => (
              <div key={i} style={{ width: 44, height: 30, borderRadius: 3, background: "rgba(237,28,36,0.15)", border: "1px solid rgba(237,28,36,0.35)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: 8, color: "#ed1c24", fontWeight: 600 }}>XCD{i}</div>
                <div style={{ fontSize: 6, color: "#ed1c2488" }}>38CU·5nm</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 8, color: "#f472b6", margin: "2px 0", letterSpacing: 0.5 }}>↕ 3D堆叠 (TSV垂直互联)</div>
          {/* IOD layer (below) */}
          <div style={{ display: "flex", gap: 4 }}>
            {[0, 1].map(i => (
              <div key={i} style={{ width: 94, height: 28, borderRadius: 4, background: "rgba(251,191,36,0.12)", border: "1px solid rgba(251,191,36,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontSize: 9, color: "#fbbf24", fontWeight: 600 }}>IOD {i} · 6nm</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right HBM */}
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {[4, 5, 6, 7].map(i => (
            <div key={i} style={{ width: 28, height: 22, borderRadius: 3, background: "rgba(52,211,153,0.15)", border: "1px solid rgba(52,211,153,0.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 6, color: "#34d399", fontWeight: 600 }}>
              HBM{i}
            </div>
          ))}
        </div>
      </div>
      {/* Substrate */}
      <div style={{ margin: "6px auto 0", maxWidth: 420 }}>
        <div style={{ height: 18, borderRadius: 4, background: "rgba(167,139,250,0.1)", border: "1px solid rgba(167,139,250,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#a78bfa", marginBottom: 3 }}>
          硅中介层 Silicon Interposer
        </div>
        <div style={{ height: 14, borderRadius: 4, background: "rgba(100,116,139,0.1)", border: "1px solid rgba(100,116,139,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#64748b" }}>
          有机基板 Organic Substrate
        </div>
      </div>
    </div>
  );

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}>
        <Tip t="CoWoS">封装技术</Tip>对比：如何把芯片和内存连在一起
      </h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 14px" }}>
        现代AI芯片的性能不仅取决于Die本身，封装技术同样关键——它决定了GPU和<Tip t="HBM">HBM</Tip>之间的数据搬运速度。以下是俯视角度的封装布局示意图：
      </p>

      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {Object.keys(info).map(k => (
          <button key={k} onClick={() => setSel(k)} style={{
            padding: "6px 14px", borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: "pointer",
            background: sel === k ? "rgba(52,211,153,0.1)" : "rgba(30,41,59,0.4)",
            border: `1px solid ${sel === k ? "rgba(52,211,153,0.4)" : "rgba(51,65,85,0.3)"}`,
            color: sel === k ? "#6ee7b7" : "#64748b",
          }}>{info[k].name}</button>
        ))}
      </div>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        <div style={{ fontSize: 12, color: "#94a3b8", textAlign: "center", marginBottom: 4 }}>
          {cur.name} · {cur.type}
        </div>
        <div style={{ fontSize: 10, color: "#475569", textAlign: "center", marginBottom: 10 }}>
          {cur.note}
        </div>

        {sel === "h100" && renderH100()}
        {sel === "b200" && renderB200()}
        {sel === "mi300x" && renderMI300X()}

        <div style={{ marginTop: 14, fontSize: 12, color: "#94a3b8", lineHeight: 1.6, textAlign: "center" }}>
          {cur.desc}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PROCESS TECHNOLOGY
// ============================================================================
function ProcessTech() {
  const nodes = [
    { nm: "12nm", year: 2017, chip: "V100", trans_density: 1, color: "#475569" },
    { nm: "7nm", year: 2020, chip: "A100", trans_density: 2.5, color: "#64748b" },
    { nm: "5nm", year: 2022, chip: "MI300X XCD", trans_density: 4.2, color: "#ed1c24" },
    { nm: "4nm", year: 2022, chip: "H100 / B200", trans_density: 5.0, color: "#22d3ee" },
    { nm: "3nm", year: "2025+", chip: "下一代", trans_density: 6.8, color: "#fbbf24" },
  ];
  const maxD = Math.max(...nodes.map(n => n.trans_density));

  return (
    <div style={card}>
      <h3 style={{ fontSize: 16, fontWeight: 600, color: "#e2e8f0", margin: "0 0 12px" }}><Tip t="制程">制程工艺</Tip>演进</h3>
      <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, margin: "0 0 16px" }}>
        更先进的制程意味着更小的晶体管、更高的密度、更低的功耗——但制造难度和成本也指数增长。
      </p>

      <div style={{ background: "rgba(2,6,23,0.5)", borderRadius: 10, padding: 20 }}>
        {nodes.map((n, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <span style={{ width: 45, fontSize: 13, fontWeight: 700, color: n.color, textAlign: "right", flexShrink: 0 }}>{n.nm}</span>
            <div style={{ flex: 1, height: 22, background: "#0f172a", borderRadius: 4, overflow: "hidden", position: "relative" }}>
              <div style={{ height: "100%", borderRadius: 4, background: `${n.color}66`, width: `${(n.trans_density / maxD) * 100}%`, transition: "width 0.8s", display: "flex", alignItems: "center", paddingLeft: 8 }}>
                <span style={{ fontSize: 10, color: "#e2e8f0", fontWeight: 500, whiteSpace: "nowrap" }}>{n.chip}</span>
              </div>
            </div>
            <span style={{ fontSize: 11, color: "#64748b", width: 50, textAlign: "right", flexShrink: 0 }}>{n.year}</span>
          </div>
        ))}
        <div style={{ fontSize: 10, color: "#475569", marginTop: 8, textAlign: "center" }}>→ 相对晶体管密度（越长越密）</div>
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
          <span style={{ color: "#34d399", fontSize: 16 }}>◈</span><span style={{ color: "#e2e8f0", fontSize: 14, fontWeight: 700 }}>GPU 科普</span>
          <span style={{ fontSize: 11, color: "#475569", marginLeft: 4 }}>Phase 4</span>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {[["diemaps", "芯片拆解"], ["evolution", "架构演进"], ["packaging", "封装技术"], ["glossary", "术语表"]].map(([id, lb]) => (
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
      <div style={{ position: "absolute", inset: 0, opacity: 0.1, backgroundImage: "radial-gradient(rgba(52,211,153,0.15) 1px, transparent 1px)", backgroundSize: "26px 26px" }} />
      <div style={{ position: "absolute", top: "20%", right: "15%", width: 340, height: 340, background: "rgba(52,211,153,0.06)", borderRadius: "50%", filter: "blur(90px)" }} />
      <div style={{ position: "absolute", bottom: "25%", left: "18%", width: 300, height: 300, background: "rgba(34,211,238,0.05)", borderRadius: "50%", filter: "blur(80px)" }} />
      <div style={{ position: "relative", zIndex: 10, textAlign: "center", padding: "0 24px", maxWidth: 780 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: "1px solid rgba(52,211,153,0.3)", background: "rgba(52,211,153,0.05)", color: "#34d399", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", marginBottom: 32 }}>
          <span style={{ width: 6, height: 6, background: "#34d399", borderRadius: "50%", display: "inline-block" }} /> Phase 4 · 芯片拆解
        </div>
        <h1 style={{ fontSize: "clamp(32px, 6vw, 56px)", fontWeight: 900, lineHeight: 1.1, marginBottom: 24 }}>
          <span style={{ background: "linear-gradient(135deg, #34d399, #22d3ee, #fbbf24)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>AI 芯片架构</span><br />
          <span style={{ color: "#e2e8f0" }}>交互式拆解</span>
        </h1>
        <p style={{ color: "#94a3b8", fontSize: 16, maxWidth: 580, margin: "0 auto 36px", lineHeight: 1.7 }}>
          深入芯片内部，通过交互式 <Tip t="Die">Die Map</Tip> 了解 H100、B200、MI300X 每个功能区块的作用。
          从架构演进到封装技术，全面解读当代 AI 芯片的设计哲学。
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {[{ l: "芯片拆解", id: "diemaps", i: "🔬" }, { l: "架构演进", id: "evolution", i: "📈" }, { l: "封装技术", id: "packaging", i: "📦" }].map(x => (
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
      <h2 style={{ fontSize: 24, fontWeight: 700, color: "#f1f5f9", marginBottom: 16 }}>术语表 · Phase 4</h2>
      <input type="text" placeholder="搜索..." value={q} onChange={e => setQ(e.target.value)} style={{ width: "100%", maxWidth: 280, padding: "8px 14px", borderRadius: 8, background: "rgba(30,41,59,0.6)", border: "1px solid rgba(51,65,85,0.4)", color: "#e2e8f0", fontSize: 14, outline: "none", marginBottom: 16 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map(([k, v]) => (
          <div key={k} style={{ padding: 12, borderRadius: 8, background: "rgba(15,23,42,0.4)", border: "1px solid rgba(30,41,59,0.5)" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
              <span style={{ color: "#6ee7b7", fontWeight: 600, fontSize: 14 }}>{k}</span>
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

      <section id="diemaps" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#34d399", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>01 · 芯片拆解</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>交互式 Die Map</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          点击芯片上的各功能区块，查看其作用和规格。这是简化的示意图，实际Die布局更复杂。
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <DieMap
            blocks={H100_BLOCKS}
            title="NVIDIA H100 SXM"
            subtitle="Hopper · 4nm · 80B晶体管 · 814mm²"
            chipColor="#22d3ee"
            stats={[
              { label: "SM数量", value: "132" },
              { label: "CUDA Cores", value: "16,896" },
              { label: "Tensor Cores", value: "528" },
              { label: "显存", value: "80GB HBM3" },
              { label: "带宽", value: "3.35 TB/s" },
              { label: "FP8算力", value: "1,979 TFLOPS" },
            ]}
          />
          <DieMap
            blocks={B200_BLOCKS}
            title="NVIDIA B200 SXM"
            subtitle="Blackwell · 4nm双Die · 208B晶体管"
            chipColor="#34d399"
            stats={[
              { label: "SM数量", value: "160" },
              { label: "CUDA Cores", value: "20,480" },
              { label: "Tensor Cores", value: "640" },
              { label: "显存", value: "192GB HBM3e" },
              { label: "带宽", value: "8 TB/s" },
              { label: "FP4算力", value: "9,000 TFLOPS" },
            ]}
          />
          <DieMap
            blocks={MI300X_BLOCKS}
            title="AMD MI300X"
            subtitle="CDNA3 · 5nm+6nm Chiplet · 153B晶体管"
            chipColor="#ed1c24"
            stats={[
              { label: "CU数量", value: "304" },
              { label: "流处理器", value: "19,456" },
              { label: "Matrix Cores", value: "1,216" },
              { label: "显存", value: "192GB HBM3" },
              { label: "带宽", value: "5.3 TB/s" },
              { label: "FP16算力", value: "1,307 TFLOPS" },
            ]}
          />
        </div>
      </section>

      <Div />

      <section id="evolution" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#34d399", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>02 · 架构演进</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>从 Volta 到 Rubin</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          NVIDIA每两年推出新一代GPU架构，每代都带来关键创新。点击时间线节点查看详情：
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <ArchTimeline />
          <ProcessTech />
        </div>
      </section>

      <Div />

      <section id="packaging" style={{ padding: "60px 24px", maxWidth: 1100, margin: "0 auto" }}>
        <span style={{ color: "#34d399", fontSize: 11, letterSpacing: 2, textTransform: "uppercase", fontWeight: 600 }}>03 · 封装技术</span>
        <h2 style={{ fontSize: "clamp(24px, 4vw, 36px)", fontWeight: 700, color: "#f1f5f9", margin: "8px 0 12px" }}>先进封装：芯片的"建筑学"</h2>
        <p style={{ color: "#94a3b8", maxWidth: 600, lineHeight: 1.7, marginBottom: 32 }}>
          现代AI芯片不再是单一硅片，而是多个<Tip t="Chiplet">芯粒</Tip>和<Tip t="HBM">HBM</Tip>通过先进封装技术组合而成：
        </p>
        <PackagingCompare />
      </section>

      <Div />
      <GlossarySection />

      <footer style={{ padding: "48px 24px", textAlign: "center", borderTop: "1px solid rgba(30,41,59,0.4)" }}>
        <p style={{ color: "#475569", fontSize: 12, margin: 0 }}>GPU 与 AI 芯片可视化科普 · Phase 4: 芯片架构拆解</p>
        <p style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>← Phase 3: 推理集群 | Phase 5: 合并完整站点 →</p>
      </footer>
    </div>
  );
}
