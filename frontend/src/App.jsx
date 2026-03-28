import React, { useState, useEffect, useCallback, useRef } from 'react'
import OrbitalCanvas from './OrbitalCanvas'

const API_BASE = 'http://localhost:8000/api'

const VIEWS = ['LIVE TRACK', 'CONJUNCTIONS', 'TELEMETRY', 'MANEUVERS']
const SIDEBAR_VIEWS = [
  { id: 'LIVE TRACK', icon: 'language', label: 'Map View' },
  { id: 'BULLSEYE', icon: 'radar', label: 'Bullseye' },
  { id: 'TELEMETRY', icon: 'query_stats', label: 'Sensors' },
  { id: 'MANEUVERS', icon: 'view_timeline', label: 'Timeline' },
]

function App() {
  const [activeView, setActiveView] = useState('LIVE TRACK')
  const [data, setData] = useState([])
  const [activeCollisions, setActiveCollisions] = useState([])
  const [isSimulating, setIsSimulating] = useState(false)
  const [totalCdms, setTotalCdms] = useState(0)
  const [totalManeuvers, setTotalManeuvers] = useState(0)
  const [simTime, setSimTime] = useState('')
  const [selectedObj, setSelectedObj] = useState(null)
  const [searchVal, setSearchVal] = useState('')
  const [schedDv, setSchedDv] = useState({ x: '0.001', y: '0.00', z: '0.00' })
  const [schedResult, setSchedResult] = useState(null)
  const searchRef = useRef(null)

  const satCount = data.filter(d => d[1] === 'SATELLITE').length
  const debCount = data.filter(d => d[1] === 'DEBRIS').length
  const criticalCount = activeCollisions.length
  const nominalCount = Math.max(0, satCount - criticalCount)

  const filteredData = searchVal
    ? data.filter(d => d[0].toLowerCase().includes(searchVal.toLowerCase()))
    : data

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/visualization/snapshot`)
      const json = await res.json()
      setData(json.data || [])
      setActiveCollisions(json.collisions || [])
      if (json.data && json.data.length > 0 && !selectedObj) {
        setSelectedObj(json.data[0])
      }
    } catch (e) { console.error(e) }
  }, [selectedObj])

  const advanceTick = async (seconds) => {
    setIsSimulating(true)
    try {
      const res = await fetch(`${API_BASE}/simulate/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step_seconds: seconds })
      })
      const json = await res.json()
      setTotalCdms(c => c + json.collisions_detected)
      setTotalManeuvers(m => m + json.maneuvers_executed)
      setSimTime(json.new_timestamp)
      await fetchSnapshot()
    } catch (e) { console.error(e) }
    setIsSimulating(false)
  }

  const scheduleManeuver = async () => {
    if (!selectedObj || selectedObj[1] !== 'SATELLITE') {
      setSchedResult({ status: 'ERROR', message: 'Select a satellite first' }); return
    }
    setSchedResult(null)
    const burnTime = simTime || new Date().toISOString()
    const futureTime = new Date(new Date(burnTime.replace('Z','+00:00')).getTime() + 15000).toISOString().replace('.000Z', '.000Z')
    try {
      const res = await fetch(`${API_BASE}/maneuver/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          satelliteId: selectedObj[0],
          maneuver_sequence: [{
            burn_id: `BURN-${Date.now()}`,
            burnTime: futureTime,
            deltaV_vector: { x: parseFloat(schedDv.x), y: parseFloat(schedDv.y), z: parseFloat(schedDv.z) }
          }]
        })
      })
      const json = await res.json()
      setSchedResult(json)
    } catch (e) { setSchedResult({ status: 'ERROR', message: e.message }) }
  }

  useEffect(() => { fetchSnapshot() }, [])

  const getVelocity = (obj) => {
    if (!obj) return '0.000'
    const vx = obj[5], vy = obj[6], vz = obj[7]
    return Math.sqrt(vx*vx + vy*vy + vz*vz).toFixed(3)
  }
  const getLat = (obj) => {
    if (!obj) return '0.0000'
    const x = obj[2], y = obj[3], z = obj[4]
    const r = Math.sqrt(x*x+y*y+z*z)
    return r > 0 ? (Math.asin(z/r) * 180 / Math.PI).toFixed(4) : '0.0000'
  }
  const getLon = (obj) => {
    if (!obj) return '0.0000'
    return (Math.atan2(obj[3], obj[2]) * 180 / Math.PI).toFixed(4)
  }
  const getAlt = (obj) => {
    if (!obj) return '0'
    const r = Math.sqrt(obj[2]**2 + obj[3]**2 + obj[4]**2)
    return (r - 6378.137).toFixed(1)
  }

  const handleNavClick = (view) => {
    setActiveView(view)
    if (view === 'LIVE TRACK') setActiveView('LIVE TRACK')
    if (view === 'CONJUNCTIONS') setActiveView('CONJUNCTIONS')
    if (view === 'TELEMETRY') setActiveView('TELEMETRY')
    if (view === 'MANEUVERS') setActiveView('MANEUVERS')
  }

  const handleSidebarClick = (id) => {
    if (id === 'BULLSEYE') setActiveView('CONJUNCTIONS')
    else if (id === 'TELEMETRY') setActiveView('TELEMETRY')
    else if (id === 'MANEUVERS') setActiveView('MANEUVERS')
    else setActiveView('LIVE TRACK')
  }

  const activeSidebarId = activeView === 'CONJUNCTIONS' ? 'BULLSEYE'
    : activeView === 'TELEMETRY' ? 'TELEMETRY'
    : activeView === 'MANEUVERS' ? 'MANEUVERS'
    : 'LIVE TRACK'

  return (
    <div className="dark bg-surface text-on-surface font-body overflow-hidden h-screen w-screen">

      {/* ── Header ── */}
      <header className="fixed top-0 w-full z-50 flex justify-between items-center px-6 h-16 bg-[#0e0e0e]/80 backdrop-blur-xl border-b border-white/10">
        <div className="flex items-center gap-8">
          <span className="text-xl font-bold tracking-tighter text-[#00D4FF] font-headline select-none">ORBITAL INSIGHT</span>
          <nav className="hidden md:flex gap-6 items-center">
            {['LIVE TRACK', 'CONJUNCTIONS', 'TELEMETRY', 'MANEUVERS'].map(view => (
              <button
                key={view}
                onClick={() => handleNavClick(view)}
                className={`font-headline tracking-tight text-sm uppercase transition-colors pb-1 ${
                  activeView === view
                    ? 'text-[#00D4FF] border-b-2 border-[#00D4FF]'
                    : 'text-[#777573] hover:text-[#00D4FF] border-b-2 border-transparent'
                }`}
              >
                {view}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative hidden lg:block">
            <input
              ref={searchRef}
              value={searchVal}
              onChange={e => setSearchVal(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && filteredData.length > 0) { setSelectedObj(filteredData[0]); setActiveView('TELEMETRY') }}}
              className="bg-surface-container-lowest border-none text-xs font-mono px-4 py-2 w-64 focus:ring-1 focus:ring-primary outline-none caret-primary text-on-surface placeholder-on-surface-variant"
              placeholder="SEARCH OBJECT ID..."
            />
            <button onClick={() => { if (filteredData.length > 0) { setSelectedObj(filteredData[0]); setActiveView('TELEMETRY') }}} className="absolute right-3 top-2 text-on-surface-variant hover:text-primary transition-colors">
              <span className="material-symbols-outlined text-sm">search</span>
            </button>
          </div>
          <button
            onClick={() => setActiveView('CONJUNCTIONS')}
            className="p-2 text-on-surface-variant hover:text-primary transition-all active:scale-95 relative"
            title="View Conjunction Warnings"
          >
            <span className="material-symbols-outlined">notifications_active</span>
            {criticalCount > 0 && <span className="absolute top-1 right-1 w-2 h-2 bg-error rounded-full animate-ping" />}
          </button>
          <button
            onClick={() => setActiveView('LIVE TRACK')}
            className="p-2 text-on-surface-variant hover:text-primary transition-all active:scale-95"
            title="Back to Map View"
          >
            <span className="material-symbols-outlined">settings</span>
          </button>
          <div className="w-8 h-8 bg-surface-container-high border border-outline-variant flex items-center justify-center">
            <span className="material-symbols-outlined text-primary text-sm">person</span>
          </div>
        </div>
      </header>

      {/* ── Sidebar ── */}
      <aside className="fixed left-0 top-16 h-[calc(100vh-64px)] z-40 flex flex-col justify-between bg-[#1a1919]/90 backdrop-blur-lg border-r border-white/5 w-20">
        <div className="flex flex-col">
          {SIDEBAR_VIEWS.map(item => (
            <button
              key={item.id}
              onClick={() => handleSidebarClick(item.id)}
              className={`flex flex-col items-center justify-center py-4 transition-all cursor-pointer w-full ${
                activeSidebarId === item.id
                  ? 'border-l-2 border-[#00D4FF] bg-[#00D4FF]/10 text-[#00D4FF]'
                  : 'border-l-2 border-transparent text-[#777573] hover:text-[#69f6b8] hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span className="font-mono text-[10px] mt-1">{item.label}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col pb-4">
          <button
            onClick={() => { fetchSnapshot() }}
            className="flex flex-col items-center justify-center text-[#777573] py-4 hover:text-[#00D4FF] transition-all cursor-pointer w-full"
            title="Refresh Data"
          >
            <span className="material-symbols-outlined">terminal</span>
          </button>
          <button
            onClick={() => setActiveView('LIVE TRACK')}
            className="flex flex-col items-center justify-center text-[#777573] py-4 hover:text-[#00D4FF] transition-all cursor-pointer w-full"
            title="Reset to Map View"
          >
            <span className="material-symbols-outlined">help_outline</span>
          </button>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="ml-20 mt-16 h-[calc(100vh-64px)] overflow-hidden">

        {/* ══ VIEW: LIVE TRACK ══ */}
        {activeView === 'LIVE TRACK' && (
          <div className="h-full grid grid-cols-12 grid-rows-6 gap-px bg-outline-variant/10 telemetry-grid">
            <section className="col-span-12 lg:col-span-9 row-span-4 relative bg-surface-container-low overflow-hidden">
              <div className="absolute inset-0 z-0">
                <OrbitalCanvas data={data} activeCollisions={activeCollisions} />
              </div>
              <div className="absolute top-6 left-6 z-10">
                <div className="bg-surface-container/80 backdrop-blur-md px-4 py-2 flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${isSimulating ? 'bg-tertiary animate-ping' : 'bg-secondary animate-pulse'}`} />
                    <span className={`text-xs font-mono uppercase tracking-widest ${isSimulating ? 'text-tertiary' : 'text-secondary'}`}>
                      {isSimulating ? 'Simulating...' : 'System Online'}
                    </span>
                  </div>
                  <div className="h-4 w-px bg-outline-variant" />
                  <div className="flex flex-col">
                    <span className="text-[10px] text-on-surface-variant font-mono uppercase">System Time</span>
                    <span className="text-sm font-headline font-bold text-primary font-mono">{simTime || 'AWAITING SYNC'}</span>
                  </div>
                  {selectedObj && (
                    <>
                      <div className="h-4 w-px bg-outline-variant" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-on-surface-variant font-mono uppercase">Object ID</span>
                        <span className="text-sm font-headline font-bold text-primary">{selectedObj[0]}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="absolute top-6 right-6 z-10">
                <div className="bg-surface-container/90 backdrop-blur-xl p-4 min-w-[200px]">
                  <h3 className="text-[10px] font-mono text-on-surface-variant mb-3 border-b border-outline-variant/30 pb-1">OVERLAY CONTROLS</h3>
                  <div className="space-y-3">
                    {[['Satellites', 'bg-secondary'], ['Debris Field', 'bg-primary'], ['CDM Alerts', 'bg-tertiary']].map(([label, color]) => (
                      <label key={label} className="flex items-center justify-between cursor-pointer group/item">
                        <span className="text-xs font-mono uppercase text-on-surface group-hover/item:text-primary">{label}</span>
                        <div className="w-8 h-4 bg-surface-container-highest flex items-center px-0.5">
                          <div className={`w-3 h-3 ${color}`} />
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="absolute bottom-6 left-6 z-10 flex gap-4">
                {[['LATITUDE', `${getLat(selectedObj)}°`], ['LONGITUDE', `${getLon(selectedObj)}°`], ['VELOCITY', `${getVelocity(selectedObj)} km/s`], ['ALTITUDE', `${getAlt(selectedObj)} km`]].map(([lbl, val]) => (
                  <div key={lbl} className="bg-surface-container/60 backdrop-blur-md p-3 border-l border-primary">
                    <span className="text-[10px] text-on-surface-variant font-mono block mb-1">{lbl}</span>
                    <span className="text-lg font-mono text-on-surface">{val}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="col-span-12 lg:col-span-3 row-span-4 bg-surface-container flex flex-col border-l border-outline-variant/10">
              <div className="p-6 border-b border-outline-variant/10">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-sm font-headline font-bold uppercase tracking-widest text-primary">Bullseye Plot</h2>
                  <span className="text-[10px] font-mono text-on-surface-variant">POLAR SCAN</span>
                </div>
                <div className="aspect-square w-full relative bg-surface-container-lowest flex items-center justify-center overflow-hidden border border-outline-variant/20">
                  <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle, transparent 30%, #494847 31%, transparent 32%, transparent 60%, #494847 61%, transparent 62%, transparent 90%, #494847 91%)' }} />
                  <div className="absolute h-full w-px bg-outline-variant/20" />
                  <div className="absolute w-full h-px bg-outline-variant/20" />
                  <div className="relative z-10 w-full h-full">
                    {activeCollisions.length > 0 && <>
                      <div className="w-3 h-3 bg-error animate-ping absolute" style={{ top: '30%', left: '45%' }} />
                      <div className="w-2 h-2 bg-error absolute" style={{ top: '30%', left: '45%' }} />
                    </>}
                    {data.filter(d => d[1] === 'SATELLITE').map((s, i) => (
                      <div key={s[0]} onClick={() => setSelectedObj(s)} className="w-2 h-2 bg-secondary absolute cursor-pointer hover:scale-150 transition-transform" style={{ top: `${20 + (i * 15) % 60}%`, left: `${15 + (i * 23) % 70}%` }} />
                    ))}
                    {data.filter(d => d[1] === 'DEBRIS').slice(0, 8).map((d, i) => (
                      <div key={d[0]} className="w-1 h-1 bg-primary/60 absolute" style={{ top: `${55 + (i * 7) % 35}%`, left: `${30 + (i * 17) % 55}%` }} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex-1 p-6 overflow-y-auto">
                <h3 className="text-[10px] font-mono text-on-surface-variant mb-4 uppercase">Risk Assessment</h3>
                <div className="space-y-4 mb-6">
                  {[['Nominal', 'secondary', nominalCount], ['Warning', 'tertiary', Math.min(1, criticalCount)], ['Critical', 'error', criticalCount]].map(([label, color, count]) => (
                    <div key={label} className="flex items-center gap-3">
                      <div className={`w-3 h-3 bg-${color} flex-shrink-0`} />
                      <div className="flex-1">
                        <div className="flex justify-between text-[11px] font-mono mb-1">
                          <span className={`text-${color} uppercase`}>{label}</span>
                          <span className="text-on-surface-variant">{count} Objects</span>
                        </div>
                        <div className="h-1 bg-surface-container-highest w-full">
                          <div className={`h-full bg-${color} transition-all duration-500`} style={{ width: count > 0 ? `${Math.min(100, (count / (satCount + 1)) * 100 + 5)}%` : '0%' }} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="p-3 bg-surface-container-high">
                    <div className="text-[10px] font-mono text-on-surface-variant mb-1 uppercase">Total CDMs</div>
                    <div className={`text-2xl font-headline font-bold ${totalCdms > 0 ? 'text-error' : 'text-on-surface'}`}>{totalCdms}</div>
                  </div>
                  <div className="p-3 bg-surface-container-high">
                    <div className="text-[10px] font-mono text-on-surface-variant mb-1 uppercase">Maneuvers Executed</div>
                    <div className="text-2xl font-headline font-bold text-secondary">{totalManeuvers}</div>
                  </div>
                </div>
              </div>
            </section>

            <section className="col-span-12 lg:col-span-5 row-span-2 bg-surface-container-low p-4 flex flex-col border-t border-outline-variant/10">
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-sm font-headline font-bold uppercase tracking-widest text-primary">Telemetry</h2>
                <span className={`text-[10px] font-mono px-2 py-0.5 ${isSimulating ? 'bg-tertiary/10 text-tertiary' : 'bg-primary/10 text-primary'}`}>{isSimulating ? 'STEPPING' : 'STABLE'}</span>
              </div>
              <div className="grid grid-cols-3 gap-4 flex-1">
                {[['Satellites', satCount, 'active', 'secondary', '100%'], ['Debris', debCount, 'tracked', 'primary', '60%'], ['Risk', criticalCount > 0 ? 'HIGH' : 'LOW', `${criticalCount} pairs`, criticalCount > 0 ? 'error' : 'secondary', criticalCount > 0 ? '100%' : '5%']].map(([lbl, val, unit, color, pct]) => (
                  <div key={lbl} className="flex flex-col justify-center">
                    <span className="text-[10px] font-mono text-on-surface-variant mb-1 uppercase">{lbl}</span>
                    <div className={`text-xl font-headline font-bold text-${color}`}>{val} <span className="text-xs font-mono text-on-surface-variant">{unit}</span></div>
                    <div className="mt-1 h-1 bg-surface-container-highest">
                      <div className={`h-full bg-${color} transition-all`} style={{ width: pct }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2 overflow-y-auto max-h-[60px] space-y-0.5">
                {data.slice(0, 3).map(obj => (
                  <div key={obj[0]} onClick={() => { setSelectedObj(obj); setActiveView('TELEMETRY') }}
                    className={`flex items-center gap-2 px-2 py-1 cursor-pointer hover:bg-surface-container transition-colors ${selectedObj?.[0] === obj[0] ? 'bg-surface-container-high' : ''}`}>
                    <div className={`w-2 h-2 flex-shrink-0 ${activeCollisions.includes(obj[0]) ? 'bg-error animate-pulse' : obj[1] === 'SATELLITE' ? 'bg-secondary' : 'bg-primary/60'}`} />
                    <span className={`text-[11px] font-mono ${activeCollisions.includes(obj[0]) ? 'text-error' : 'text-on-surface'}`}>{obj[0]}</span>
                    <span className="ml-auto text-[10px] font-mono text-on-surface-variant">{obj[1]}</span>
                    {activeCollisions.includes(obj[0]) && <span className="text-[9px] font-mono px-1 bg-error/10 text-error">CDM</span>}
                  </div>
                ))}
              </div>
            </section>

            <section className="col-span-12 lg:col-span-7 row-span-2 bg-surface p-4 border-t border-l border-outline-variant/10 flex flex-col">
              <div className="flex justify-between items-center mb-3">
                <h2 className="text-sm font-headline font-bold uppercase tracking-widest text-primary">Maneuver Timeline</h2>
                <div className="flex gap-2">
                  <button onClick={() => advanceTick(10)} disabled={isSimulating}
                    className="bg-primary text-on-primary px-4 py-1.5 text-[10px] font-headline font-bold uppercase tracking-widest hover:bg-primary-fixed transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
                    {isSimulating ? 'STEPPING...' : 'ADVANCE 10S'}
                  </button>
                  <button onClick={() => advanceTick(3600)} disabled={isSimulating}
                    className="bg-surface-container text-primary border border-primary/20 px-4 py-1.5 text-[10px] font-headline font-bold uppercase tracking-widest hover:bg-primary/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
                    ADVANCE 1HR
                  </button>
                  <button onClick={() => setActiveView('MANEUVERS')}
                    className="bg-surface-container-high text-on-surface-variant px-3 py-1.5 text-[10px] font-headline uppercase tracking-widest hover:text-primary transition-colors active:scale-95">
                    SCHEDULE
                  </button>
                </div>
              </div>
              <div className="relative flex-1 bg-surface-container-low/50 overflow-hidden">
                <div className="absolute inset-0 flex">
                  {[0,1,2,3,4].map(i => <div key={i} className="h-full border-r border-outline-variant/20 flex-1" />)}
                </div>
                <div className="relative z-10 p-3 space-y-2.5 min-w-[480px]">
                  {[['BURN SEQUENCE', 'primary', 'BURN_ACT', '10%', '15%', 'secondary', 'COOLDOWN', '25%', '20%'],
                    ['NODE ENTRY', 'tertiary', 'CONJ_RISK', '45%', '10%', null, null, null, null]].map(([label, c1, t1, l1, w1, c2, t2, l2, w2]) => (
                    <div key={label} className="flex items-center">
                      <span className="text-[10px] font-mono text-on-surface-variant w-24 flex-shrink-0">{label}</span>
                      <div className="flex-1 h-5 relative bg-surface-container-highest/30">
                        {(label !== 'NODE ENTRY' || criticalCount > 0) && (
                          <div className={`absolute h-full bg-${c1}/40 border-l border-r border-${c1} flex items-center justify-center`} style={{ left: l1, width: w1 }}>
                            <span className={`text-[8px] font-mono text-${c1} font-bold`}>{t1}</span>
                          </div>
                        )}
                        {c2 && (
                          <div className={`absolute h-full bg-${c2}/10 border-l border-r border-${c2}/30 flex items-center justify-center`} style={{ left: l2, width: w2 }}>
                            <span className={`text-[8px] font-mono text-${c2}/50`}>{t2}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center">
                    <span className="text-[10px] font-mono text-on-surface-variant w-24 flex-shrink-0">TELEMETRY</span>
                    <div className="flex-1 h-5 relative bg-surface-container-highest/30">
                      <div className="absolute left-0 w-full h-full bg-on-surface-variant/5" />
                    </div>
                  </div>
                </div>
                <div className="absolute bottom-0 left-24 right-0 h-4 flex border-t border-outline-variant/20">
                  {['T+00:00','T+02:00','T+04:00','T+06:00'].map(t => (
                    <span key={t} className="text-[8px] font-mono text-on-surface-variant flex-1 text-center">{t}</span>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ══ VIEW: CONJUNCTIONS ══ */}
        {activeView === 'CONJUNCTIONS' && (
          <div className="h-full p-8 overflow-y-auto">
            <div className="flex justify-between items-center mb-8">
              <div>
                <h1 className="text-2xl font-headline font-bold uppercase tracking-widest text-primary">Conjunction Data Messages</h1>
                <p className="text-on-surface-variant text-xs font-mono mt-1">ACTIVE CDM WARNINGS — THRESHOLD: &lt; 0.100 KM</p>
              </div>
              <div className="flex gap-3 items-center">
                <span className={`px-3 py-1 text-xs font-mono uppercase ${criticalCount > 0 ? 'bg-error/10 text-error' : 'bg-secondary/10 text-secondary'}`}>
                  {criticalCount > 0 ? `${criticalCount} CRITICAL` : 'ALL CLEAR'}
                </span>
                <button onClick={() => advanceTick(10)} disabled={isSimulating}
                  className="bg-primary text-on-primary px-4 py-2 text-[10px] font-headline font-bold uppercase tracking-widest hover:bg-primary-fixed transition-colors disabled:opacity-40 active:scale-95">
                  ADVANCE 10S
                </button>
              </div>
            </div>

            {activeCollisions.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-on-surface-variant">
                <span className="material-symbols-outlined text-6xl text-secondary mb-4">check_circle</span>
                <p className="font-mono text-sm uppercase tracking-widest text-secondary">No Active Conjunction Warnings</p>
                <p className="font-mono text-xs mt-2">All tracked objects are within safe separation margins</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeCollisions.map((id, i) => {
                  const obj = data.find(d => d[0] === id)
                  return (
                    <div key={id} className="bg-surface-container p-6 border-l-2 border-error">
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <div className="flex items-center gap-3 mb-1">
                            <span className="w-2 h-2 bg-error animate-ping rounded-full" />
                            <span className="font-headline font-bold text-error uppercase tracking-widest">{id}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 bg-error/10 text-error">CRITICAL CDM</span>
                          </div>
                          <p className="text-xs font-mono text-on-surface-variant">TYPE: {obj?.[1] || 'UNKNOWN'} · DETECTED THIS TICK</p>
                        </div>
                        <button onClick={() => { setSelectedObj(obj); setActiveView('TELEMETRY') }}
                          className="text-[10px] font-mono text-primary hover:underline">
                          VIEW TELEMETRY →
                        </button>
                      </div>
                      {obj && (
                        <div className="grid grid-cols-4 gap-4">
                          {[['ECI X', `${obj[2].toFixed(2)} km`], ['ECI Y', `${obj[3].toFixed(2)} km`], ['ECI Z', `${obj[4].toFixed(2)} km`], ['VELOCITY', `${getVelocity(obj)} km/s`]].map(([l, v]) => (
                            <div key={l} className="bg-surface-container-high p-3">
                              <div className="text-[10px] font-mono text-on-surface-variant mb-1">{l}</div>
                              <div className="text-sm font-mono text-on-surface">{v}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            <div className="mt-8">
              <h3 className="text-xs font-mono text-on-surface-variant uppercase mb-4">All Tracked Objects ({data.length})</h3>
              <div className="bg-surface-container">
                <div className="grid grid-cols-6 gap-0 border-b border-outline-variant/20 px-4 py-2">
                  {['ID', 'TYPE', 'ECI X', 'ECI Y', 'ECI Z', 'STATUS'].map(h => (
                    <span key={h} className="text-[10px] font-mono text-on-surface-variant uppercase">{h}</span>
                  ))}
                </div>
                {data.map(obj => (
                  <div key={obj[0]} onClick={() => { setSelectedObj(obj); setActiveView('TELEMETRY') }}
                    className={`grid grid-cols-6 gap-0 px-4 py-2 cursor-pointer hover:bg-surface-container-high border-b border-outline-variant/10 transition-colors ${activeCollisions.includes(obj[0]) ? 'bg-error/5' : ''}`}>
                    <span className={`text-xs font-mono ${activeCollisions.includes(obj[0]) ? 'text-error' : 'text-primary'}`}>{obj[0]}</span>
                    <span className="text-xs font-mono text-on-surface-variant">{obj[1]}</span>
                    <span className="text-xs font-mono text-on-surface">{obj[2].toFixed(2)}</span>
                    <span className="text-xs font-mono text-on-surface">{obj[3].toFixed(2)}</span>
                    <span className="text-xs font-mono text-on-surface">{obj[4].toFixed(2)}</span>
                    <span className={`text-xs font-mono ${activeCollisions.includes(obj[0]) ? 'text-error' : 'text-secondary'}`}>
                      {activeCollisions.includes(obj[0]) ? '⚠ CRITICAL' : '✓ NOMINAL'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══ VIEW: TELEMETRY ══ */}
        {activeView === 'TELEMETRY' && (
          <div className="h-full p-8 overflow-y-auto">
            <div className="flex justify-between items-center mb-8">
              <div>
                <h1 className="text-2xl font-headline font-bold uppercase tracking-widest text-primary">Sensor Telemetry</h1>
                <p className="text-on-surface-variant text-xs font-mono mt-1">REAL-TIME STATE VECTORS — ECI FRAME</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => advanceTick(10)} disabled={isSimulating}
                  className="bg-primary text-on-primary px-4 py-2 text-[10px] font-headline font-bold uppercase tracking-widest hover:bg-primary-fixed transition-colors disabled:opacity-40 active:scale-95">
                  ADVANCE 10S
                </button>
                <button onClick={fetchSnapshot}
                  className="bg-surface-container text-primary border border-primary/20 px-4 py-2 text-[10px] font-headline uppercase tracking-widest hover:bg-primary/10 transition-colors active:scale-95">
                  REFRESH
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              {data.map(obj => (
                <div key={obj[0]}
                  onClick={() => setSelectedObj(obj)}
                  className={`bg-surface-container p-6 cursor-pointer transition-colors hover:bg-surface-container-high ${selectedObj?.[0] === obj[0] ? 'border-l-2 border-primary' : 'border-l-2 border-transparent'} ${activeCollisions.includes(obj[0]) ? 'border-l-2 border-error' : ''}`}
                >
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2 h-2 ${activeCollisions.includes(obj[0]) ? 'bg-error animate-pulse' : obj[1] === 'SATELLITE' ? 'bg-secondary' : 'bg-primary/60'}`} />
                        <span className={`font-headline font-bold text-lg ${activeCollisions.includes(obj[0]) ? 'text-error' : 'text-on-surface'}`}>{obj[0]}</span>
                        {activeCollisions.includes(obj[0]) && <span className="text-[9px] font-mono px-2 py-0.5 bg-error/10 text-error">CDM ACTIVE</span>}
                      </div>
                      <span className="text-[10px] font-mono text-on-surface-variant uppercase">{obj[1]}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-1 ${obj[1] === 'SATELLITE' ? 'bg-secondary/10 text-secondary' : 'bg-primary/10 text-primary'}`}>{obj[1]}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    {[['POS X', `${obj[2].toFixed(3)}`,'km'], ['POS Y', `${obj[3].toFixed(3)}`,'km'], ['POS Z', `${obj[4].toFixed(3)}`,'km'], ['VEL X', `${obj[5].toFixed(4)}`,'km/s'], ['VEL Y', `${obj[6].toFixed(4)}`,'km/s'], ['VEL Z', `${obj[7].toFixed(4)}`,'km/s']].map(([l, v, u]) => (
                      <div key={l} className="bg-surface-container-high p-2">
                        <div className="text-[9px] font-mono text-on-surface-variant mb-0.5">{l}</div>
                        <div className="text-xs font-mono text-on-surface">{v}</div>
                        <div className="text-[9px] font-mono text-on-surface-variant">{u}</div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {[['LAT', `${getLat(obj)}°`], ['LON', `${getLon(obj)}°`], ['ALT', `${getAlt(obj)} km`], ['SPEED', `${getVelocity(obj)} km/s`], ['SIM TIME', simTime?.slice(11,19) || '—'], ['STATUS', activeCollisions.includes(obj[0]) ? 'CRITICAL' : 'NOMINAL']].map(([l, v]) => (
                      <div key={l} className="bg-surface-container-lowest p-2">
                        <div className="text-[9px] font-mono text-on-surface-variant mb-0.5">{l}</div>
                        <div className={`text-xs font-mono ${l === 'STATUS' ? (activeCollisions.includes(obj[0]) ? 'text-error' : 'text-secondary') : 'text-on-surface'}`}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {data.length === 0 && (
                <div className="col-span-2 flex flex-col items-center justify-center h-48 text-on-surface-variant">
                  <span className="material-symbols-outlined text-4xl mb-3">satellite_alt</span>
                  <p className="font-mono text-sm">No telemetry data. Inject objects via /api/telemetry</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ VIEW: MANEUVERS ══ */}
        {activeView === 'MANEUVERS' && (
          <div className="h-full p-8 overflow-y-auto">
            <div className="flex justify-between items-center mb-8">
              <div>
                <h1 className="text-2xl font-headline font-bold uppercase tracking-widest text-primary">Maneuver Scheduler</h1>
                <p className="text-on-surface-variant text-xs font-mono mt-1">RTN FRAME DELTA-V · TRANSVERSE AXIS · ISP 300s</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => advanceTick(10)} disabled={isSimulating}
                  className="bg-primary text-on-primary px-4 py-2 text-[10px] font-headline font-bold uppercase tracking-widest hover:bg-primary-fixed transition-colors disabled:opacity-40 active:scale-95">
                  ADVANCE 10S
                </button>
                <button onClick={() => advanceTick(3600)} disabled={isSimulating}
                  className="bg-surface-container text-primary border border-primary/20 px-4 py-2 text-[10px] font-headline uppercase tracking-widest hover:bg-primary/10 transition-colors disabled:opacity-40 active:scale-95">
                  ADVANCE 1HR
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8">
              <div className="bg-surface-container p-6">
                <h3 className="text-xs font-mono text-on-surface-variant uppercase mb-6 border-b border-outline-variant/20 pb-3">Target Satellite</h3>
                <div className="space-y-2 mb-6 max-h-48 overflow-y-auto">
                  {data.filter(d => d[1] === 'SATELLITE').map(obj => (
                    <div key={obj[0]} onClick={() => setSelectedObj(obj)}
                      className={`flex items-center gap-3 p-3 cursor-pointer transition-colors hover:bg-surface-container-high ${selectedObj?.[0] === obj[0] ? 'bg-surface-container-high border-l-2 border-primary' : ''}`}>
                      <div className={`w-2 h-2 ${activeCollisions.includes(obj[0]) ? 'bg-error animate-pulse' : 'bg-secondary'}`} />
                      <span className="text-sm font-mono text-on-surface">{obj[0]}</span>
                      {activeCollisions.includes(obj[0]) && <span className="ml-auto text-[9px] font-mono text-error bg-error/10 px-1">CDM</span>}
                    </div>
                  ))}
                  {data.filter(d => d[1] === 'SATELLITE').length === 0 && (
                    <p className="text-xs font-mono text-on-surface-variant">No satellites tracked</p>
                  )}
                </div>

                <h3 className="text-xs font-mono text-on-surface-variant uppercase mb-4 border-b border-outline-variant/20 pb-3">Delta-V Vector (km/s)</h3>
                <div className="space-y-3 mb-6">
                  {[['X (Radial)', 'x'], ['Y (Transverse)', 'y'], ['Z (Normal)', 'z']].map(([label, axis]) => (
                    <div key={axis} className="flex items-center gap-3">
                      <span className="text-[10px] font-mono text-on-surface-variant w-28 uppercase">{label}</span>
                      <input
                        type="number"
                        step="0.001"
                        value={schedDv[axis]}
                        onChange={e => setSchedDv(prev => ({ ...prev, [axis]: e.target.value }))}
                        className="flex-1 bg-surface-container-lowest text-sm font-mono text-on-surface px-3 py-2 outline-none focus:ring-1 focus:ring-primary border-none caret-primary"
                      />
                      <span className="text-[10px] font-mono text-on-surface-variant">km/s</span>
                    </div>
                  ))}
                </div>
                <div className="text-[10px] font-mono text-on-surface-variant mb-4 bg-surface-container-high p-3">
                  ΔV MAGNITUDE: {Math.sqrt(schedDv.x**2 + schedDv.y**2 + schedDv.z**2).toFixed(4)} km/s
                  {Math.sqrt(schedDv.x**2 + schedDv.y**2 + schedDv.z**2) > 0.015 && (
                    <span className="text-error ml-3">⚠ EXCEEDS 0.015 km/s LIMIT</span>
                  )}
                </div>
                <button onClick={scheduleManeuver} disabled={isSimulating || !selectedObj || selectedObj[1] !== 'SATELLITE'}
                  className="w-full bg-primary text-on-primary py-3 text-sm font-headline font-bold uppercase tracking-widest hover:bg-primary-fixed transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
                  SCHEDULE MANEUVER
                </button>
                {schedResult && (
                  <div className={`mt-3 p-3 text-xs font-mono ${schedResult.status === 'SCHEDULED' ? 'bg-secondary/10 text-secondary' : schedResult.status?.startsWith('REJECTED') ? 'bg-error/10 text-error' : 'bg-tertiary/10 text-tertiary'}`}>
                    STATUS: {schedResult.status}
                    {schedResult.message && <div className="mt-1">{schedResult.message}</div>}
                    {schedResult.validation && (
                      <div className="mt-2 space-y-1">
                        <div>LOS: {schedResult.validation.ground_station_los ? '✓' : '✗'}</div>
                        <div>FUEL: {schedResult.validation.sufficient_fuel ? '✓' : '✗'}</div>
                        <div>MASS REMAINING: {schedResult.validation.projected_mass_remaining_kg?.toFixed(2)} kg</div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-surface-container p-6">
                <h3 className="text-xs font-mono text-on-surface-variant uppercase mb-6 border-b border-outline-variant/20 pb-3">Physics Constraints</h3>
                <div className="space-y-4 mb-8">
                  {[['Specific Impulse (Isp)', '300 s', 'secondary'], ['Dry Mass Limit', '500 kg', 'primary'], ['Max ΔV per Burn', '0.015 km/s', 'primary'], ['Thruster Cooldown', '600 s', 'tertiary'], ['Command Latency', '10 s', 'tertiary'], ['Integration', 'RK4 + J₂ Perturbation', 'primary'], ['Collision Engine', 'Octree · 0.100 km threshold', 'secondary']].map(([label, val, color]) => (
                    <div key={label} className="flex justify-between items-center py-2 border-b border-outline-variant/10">
                      <span className="text-[11px] font-mono text-on-surface-variant uppercase">{label}</span>
                      <span className={`text-sm font-mono font-bold text-${color}`}>{val}</span>
                    </div>
                  ))}
                </div>
                <h3 className="text-xs font-mono text-on-surface-variant uppercase mb-4 border-b border-outline-variant/20 pb-3">Simulation Controls</h3>
                <div className="grid grid-cols-2 gap-3">
                  {[[10,'STEP 10s'],[60,'STEP 1 MIN'],[600,'STEP 10 MIN'],[3600,'STEP 1 HR']].map(([s, label]) => (
                    <button key={s} onClick={() => advanceTick(s)} disabled={isSimulating}
                      className="bg-surface-container-high text-on-surface hover:text-primary hover:bg-surface-bright py-3 text-[10px] font-headline uppercase tracking-widest transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile nav */}
      <div className="md:hidden fixed bottom-0 w-full bg-surface-container-highest border-t border-outline-variant z-50 flex justify-around py-2">
        {[{icon:'language',label:'MAP',view:'LIVE TRACK'},{icon:'radar',label:'CDMs',view:'CONJUNCTIONS'},{icon:'query_stats',label:'DATA',view:'TELEMETRY'},{icon:'view_timeline',label:'BURNS',view:'MANEUVERS'}].map(item => (
          <button key={item.label} onClick={() => setActiveView(item.view)}
            className={`flex flex-col items-center transition-colors ${activeView === item.view ? 'text-primary' : 'text-on-surface-variant'}`}>
            <span className="material-symbols-outlined">{item.icon}</span>
            <span className="text-[10px] font-mono">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default App
