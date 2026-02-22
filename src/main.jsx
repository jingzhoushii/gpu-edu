import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Routes, Route, Link, useLocation } from 'react-router-dom'

import Hub from './gpu-edu-hub'
import Phase1 from './gpu-edu-phase1'
import Phase2 from './gpu-edu-phase2'
import Phase3 from './gpu-edu-phase3'
import Phase4 from './gpu-edu-phase4'
import TrainingFW from './gpu-edu-training-frameworks'
import InferenceFW from './gpu-edu-inference-frameworks'
import ClusterNet from './gpu-edu-cluster-network'
import DPU from './gpu-edu-dpu'
import SupplyChain from './gpu-edu-supply-chain'
import Accelerator from './gpu-edu-accelerator-landscape'
import ModelHW from './gpu-edu-model-hardware'

// 导航栏组件
function NavBar() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  
  if (isHome) return null // 首页不显示导航栏
  
  return (
    <nav style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 9999,
      background: 'rgba(2,6,23,0.95)',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid rgba(30,41,59,0.5)',
    }}>
      <div style={{
        maxWidth: 1200,
        margin: '0 auto',
        padding: '0 24px',
        height: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <Link to="/" style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          textDecoration: 'none',
          color: '#e2e8f0',
          fontSize: 14,
          fontWeight: 600,
        }}>
          <span style={{ color: '#22d3ee', fontSize: 16 }}>◈</span>
          <span>GPU 科普</span>
        </Link>
        
        <Link to="/" style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 16px',
          color: '#22d3ee',
          textDecoration: 'none',
          fontSize: 13,
          fontWeight: 500,
          transition: 'all 0.2s',
        }}>
          <span>←</span>
          <span>返回首页</span>
        </Link>
      </div>
    </nav>
  )
}

// 带导航的布局
function Layout({ children }) {
  return (
    <>
      <NavBar />
      {children}
    </>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <HashRouter>
    <Layout>
      <Routes>
        <Route path="/" element={<Hub />} />
        <Route path="/phase1" element={<Phase1 />} />
        <Route path="/phase2" element={<Phase2 />} />
        <Route path="/phase3" element={<Phase3 />} />
        <Route path="/phase4" element={<Phase4 />} />
        <Route path="/training-fw" element={<TrainingFW />} />
        <Route path="/inference-fw" element={<InferenceFW />} />
        <Route path="/cluster-net" element={<ClusterNet />} />
        <Route path="/dpu" element={<DPU />} />
        <Route path="/supply-chain" element={<SupplyChain />} />
        <Route path="/accelerator" element={<Accelerator />} />
        <Route path="/model-hw" element={<ModelHW />} />
      </Routes>
    </Layout>
  </HashRouter>
)
