import { useState, useEffect, useRef } from "react";

const CORS_PROXY = "https://corsproxy.io/?url=";
const BASE = "https://bitjita.com/api";

const pf = async (url) => {
  const r = await fetch(`${CORS_PROXY}${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const TRAVELER_MAP = {
  1: { name: "Rumbagh",   emoji: "💰", color: "#10b981", title: "the Scholar" },
  2: { name: "Svim",      emoji: "⛵", color: "#3b82f6", title: "the Singer" },
  3: { name: "Brico",     emoji: "🏗️", color: "#f59e0b", title: "the Constructor" },
  4: { name: "Heimlich",  emoji: "🍳", color: "#f97316", title: "the Chef" },
  5: { name: "The Twins", emoji: "👯", color: "#ec4899", title: "Laru & Varu" },
  6: { name: "Alesi",     emoji: "🌟", color: "#a78bfa", title: "the Keeper" },
  7: { name: "Ramparte",  emoji: "⚔️", color: "#ef4444", title: "the Old Guard" },
};

const SKILL_MAP = {
  1:"Construction",2:"Monster Slaying",3:"Cooking",4:"Taming",5:"Sailing",6:"Merchanting",
  19:"Merchanting",20:"Construction",21:"Sailing",22:"Monster Slaying",23:"Cooking",
};

// Bitjita crafting-planner URL
// item: {id}:{qty}  cargo: c:{id}:{qty}
const buildBitjitaUrl = (items) => {
  const params = items
    .map(i => i.itemType === "cargo" ? `c:${i.itemId}:${i.qty}` : `${i.itemId}:${i.qty}`)
    .join(",");
  return `https://bitjita.com/crafting-planner?items=${encodeURIComponent(params)}`;
};

// BitcraftSync URL (backup)
const buildSyncUrl = (items) => {
  const params = items
    .map(i => `${i.itemType === "cargo" ? "c" : "i"}.${i.itemId}:${i.qty}`)
    .join(",");
  return `https://bitcraftsync.app/#shopping=${encodeURIComponent(params)}`;
};

export default function App() {
  const [itemCache, setItemCache]     = useState({});
  const [cargoCache, setCargoCache]   = useState({});
  const [cacheStatus, setCacheStatus] = useState("idle");
  const [cacheMsg, setCacheMsg]       = useState("");
  const itemCacheRef  = useRef({});
  const cargoCacheRef = useRef({});

  const [playerName, setPlayerName]   = useState("");
  const [playerId, setPlayerId]       = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [tasks, setTasks]             = useState([]);
  const [todoList, setTodoList]       = useState([]);
  const [completedItems, setCompletedItems] = useState({});
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");
  const [tab, setTab]                 = useState("search");
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    (async () => {
      setCacheStatus("loading");
      try {
        const [iData, cData] = await Promise.allSettled([
          pf(`${BASE}/items?pageSize=5000`),
          pf(`${BASE}/cargo?pageSize=2000`),
        ]);
        const iMap = {};
        if (iData.status === "fulfilled") {
          const iList = Array.isArray(iData.value) ? iData.value : (iData.value.items || iData.value.data || []);
          iList.forEach(i => { iMap[String(i.id)] = i.name; });
        }
        itemCacheRef.current = iMap;
        setItemCache(iMap);

        const cMap = {};
        if (cData.status === "fulfilled") {
          const cList = Array.isArray(cData.value) ? cData.value : (cData.value.cargo || cData.value.cargos || cData.value.data || []);
          cList.forEach(c => { cMap[String(c.id)] = c.name; });
        }
        cargoCacheRef.current = cMap;
        setCargoCache(cMap);

        setCacheStatus("ok");
        setCacheMsg(`${Object.keys(iMap).length} items / ${Object.keys(cMap).length} cargos`);
      } catch (e) {
        setCacheStatus("error");
        setCacheMsg(e.message);
      }
    })();
  }, []);

  const resolveItemName = async (item_id, item_type) => {
    const key = String(item_id);
    if (item_type === "cargo" && cargoCacheRef.current[key]) return cargoCacheRef.current[key];
    if (itemCacheRef.current[key]) return itemCacheRef.current[key];
    try {
      if (item_type === "cargo") {
        const d = await pf(`${BASE}/cargo/${item_id}`);
        const name = d.name || d.cargo?.name || `Cargo #${item_id}`;
        cargoCacheRef.current[key] = name;
        setCargoCache(p => ({ ...p, [key]: name }));
        return name;
      } else {
        const d = await pf(`${BASE}/items/${item_id}`);
        const name = d.name || d.item?.name || `Item #${item_id}`;
        itemCacheRef.current[key] = name;
        setItemCache(p => ({ ...p, [key]: name }));
        return name;
      }
    } catch { return item_type === "cargo" ? `Cargo #${item_id}` : `Item #${item_id}`; }
  };

  const getItemName = (item_id, item_type) => {
    const key = String(item_id);
    if (item_type === "cargo") return cargoCacheRef.current[key] || cargoCache[key] || null;
    return itemCacheRef.current[key] || itemCache[key] || null;
  };

  const searchPlayer = async () => {
    if (!playerName.trim()) return;
    setLoading(true); setError(""); setSearchResults([]);
    try {
      const data = await pf(`${BASE}/players?q=${encodeURIComponent(playerName)}&pageSize=10`);
      const list = Array.isArray(data) ? data : (data.players || data.data || []);
      setSearchResults(list);
      if (!list.length) setError("プレイヤーが見つかりませんでした");
    } catch(e) { setError("検索エラー: " + e.message); }
    finally { setLoading(false); }
  };

  const fetchTasks = async (id) => {
    setLoading(true); setError(""); setTasks([]);
    try {
      const data = await pf(`${BASE}/players/${id}/traveler-tasks`);
      const list = Array.isArray(data) ? data : (data.tasks || data.data || []);
      const missing = [...new Map(
        list.flatMap(t => (t.requiredItems||[]).map(i => [`${i.item_id}-${i.item_type}`, i]))
      ).values()].filter(i => !getItemName(i.item_id, i.item_type));
      await Promise.all(missing.map(i => resolveItemName(i.item_id, i.item_type)));
      setTasks(list);
      setTab("tasks");
    } catch(e) {
      setError(`タスク取得エラー: ${e.message}`);
      setTab("tasks");
    } finally { setLoading(false); }
  };

  const addToTodo = (task, item) => {
    const name = getItemName(item.item_id, item.item_type) || `Item #${item.item_id}`;
    const key = `${item.item_id}-${item.item_type}-${task.entityId}`;
    if (todoList.find(t => t.key === key)) return;
    const tInfo = TRAVELER_MAP[task.travelerId] || { name:`Traveler ${task.travelerId}`, emoji:"📋", color:"#a78bfa", title:"" };
    const coins = (task.rewardedItems||[]).find(r => r.item_id===1)?.quantity || 0;
    const xp    = task.rewardedExperience?.quantity || 0;
    const skill = SKILL_MAP[task.rewardedExperience?.skill_id] || "";
    setTodoList(prev => [...prev, {
      key, itemId: item.item_id, itemType: item.item_type, itemName: name,
      qty: item.quantity, travelerId: task.travelerId,
      travelerName: tInfo.name, travelerColor: tInfo.color, travelerEmoji: tInfo.emoji,
      taskDesc: task.description, coins, xp, skill,
    }]);
  };

  const addAllToTodo = (list) => {
    list.forEach(t => (t.requiredItems||[]).forEach(i => addToTodo(t, i)));
    setTab("todo");
  };

  const toggleDone = (key) => setCompletedItems(p => ({ ...p, [key]: !p[key] }));
  const removeItem = (key) => setTodoList(p => p.filter(i => i.key !== key));

  const incompleteTasks = tasks.filter(t => !t.completed);
  const displayTasks    = showCompleted ? tasks : incompleteTasks;
  const pendingTodo     = todoList.filter(i => !completedItems[i.key]);
  const pendingCount    = pendingTodo.length;

  const s = {
    inp: { flex:1, padding:"9px 14px", background:"rgba(255,255,255,0.05)", border:"1px solid rgba(167,139,250,0.3)", borderRadius:7, color:"#ddd6f3", fontSize:13, outline:"none", fontFamily:"inherit" },
    btn: (c="#a78bfa", bg="rgba(167,139,250,0.18)") => ({ padding:"7px 13px", background:bg, border:`1px solid ${c}`, borderRadius:7, color:c, cursor:"pointer", fontSize:12, fontFamily:"inherit", whiteSpace:"nowrap" }),
  };

  const cacheColor = { idle:"#5b4f80", loading:"#f59e0b", ok:"#10b981", error:"#fca5a5" }[cacheStatus];
  const cacheIcon  = { idle:"○", loading:"⏳", ok:"✓", error:"⚠️" }[cacheStatus];

  // ボタンコンポーネント: Bitjita + Sync の2つを並べる
  const PlannerButtons = ({ items, size = "normal" }) => {
    const p = size === "small" ? "3px 7px" : "4px 9px";
    const f = size === "small" ? 10 : 11;
    return (
      <div style={{ display:"flex", gap:4 }}>
        <button onClick={() => window.open(buildBitjitaUrl(items), "_blank")}
          style={{ ...s.btn("#f59e0b","rgba(245,158,11,0.12)"), padding:p, fontSize:f }}>
          🔨 Bitjita
        </button>
        <button onClick={() => window.open(buildSyncUrl(items), "_blank")}
          style={{ ...s.btn("#06b6d4","rgba(6,182,212,0.10)"), padding:p, fontSize:f }}>
          🔗 Sync
        </button>
      </div>
    );
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0e0b1a", fontFamily:"'Courier New',monospace", color:"#ddd6f3" }}>
      {/* Header */}
      <div style={{ background:"rgba(255,255,255,0.03)", borderBottom:"1px solid rgba(167,139,250,0.2)", padding:"13px 20px", display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        <span style={{ fontSize:22 }}>⚒️</span>
        <div>
          <div style={{ fontSize:15, fontWeight:"bold", color:"#a78bfa", letterSpacing:"0.06em" }}>BITCRAFT TASK PLANNER</div>
          <div style={{ fontSize:10, color:"#5b4f80", letterSpacing:"0.08em" }}>TRAVELER TASKS → CRAFT TODO → BITJITA / BITCRAFTSYNC</div>
        </div>
        <div style={{ fontSize:11, color:cacheColor, marginLeft:8 }}>
          {cacheIcon} DB: {cacheStatus==="loading" ? "読込中..." : cacheMsg}
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:6 }}>
          {[
            ["search","① 検索"],
            ["tasks", `② タスク${tasks.length ? ` (${incompleteTasks.length}/${tasks.length})` : ""}`],
            ["todo",  `③ ToDo${pendingCount>0 ? ` (${pendingCount})` : ""}`],
          ].map(([id,label]) => (
            <button key={id} onClick={() => setTab(id)} style={{
              padding:"5px 12px", borderRadius:20, fontSize:11, fontFamily:"inherit", cursor:"pointer",
              border:`1px solid ${tab===id ? "#a78bfa" : "rgba(167,139,250,0.2)"}`,
              background:tab===id ? "rgba(167,139,250,0.15)" : "transparent",
              color:tab===id ? "#a78bfa" : "#5b4f80",
            }}>{label}</button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth:820, margin:"0 auto", padding:"20px 16px" }}>

        {/* ① Search */}
        {tab === "search" && (
          <div>
            <div style={{ textAlign:"center", marginBottom:16, fontSize:12, color:"#7c6fa0" }}>プレイヤー名で検索、またはEntity IDを直接入力</div>
            <div style={{ display:"flex", gap:8, marginBottom:10 }}>
              <input value={playerName} onChange={e => setPlayerName(e.target.value)}
                onKeyDown={e => e.key==="Enter" && searchPlayer()}
                placeholder="プレイヤー名..." style={s.inp} />
              <button onClick={searchPlayer} disabled={loading} style={s.btn()}>
                {loading ? "検索中…" : "🔍 検索"}
              </button>
            </div>
            <div style={{ padding:"11px 14px", background:"rgba(255,255,255,0.03)", border:"1px solid rgba(167,139,250,0.1)", borderRadius:8, marginBottom:14 }}>
              <div style={{ fontSize:11, color:"#5b4f80", marginBottom:6 }}>Entity IDを直接入力:</div>
              <div style={{ display:"flex", gap:8 }}>
                <input value={playerId} onChange={e => setPlayerId(e.target.value)}
                  placeholder="例: 360287970203109911" style={s.inp} />
                <button onClick={() => playerId && fetchTasks(playerId)} disabled={loading}
                  style={s.btn("#10b981","rgba(16,185,129,0.13)")}>
                  {loading ? "取得中…" : "タスク取得"}
                </button>
              </div>
            </div>
            {error && <div style={{ padding:"9px 13px", background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.3)", borderRadius:7, color:"#fca5a5", fontSize:12, marginBottom:10 }}>⚠️ {error}</div>}
            {searchResults.map((p,i) => {
              const id = p.entityId||p.id;
              return (
                <div key={id||i} onClick={() => { setPlayerId(id); fetchTasks(id); }}
                  style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 13px", marginBottom:6, background:"rgba(255,255,255,0.04)", border:"1px solid rgba(167,139,250,0.15)", borderRadius:8, cursor:"pointer" }}>
                  <span>👤</span>
                  <div>
                    <div style={{ fontSize:13, fontWeight:"bold" }}>{p.username||p.userName||p.name}</div>
                    <div style={{ fontSize:10, color:"#5b4f80" }}>ID: {id}</div>
                  </div>
                  <div style={{ marginLeft:"auto", fontSize:11, color:"#a78bfa" }}>Lv.{p.highestLevel||"?"} {p.regionName||""}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* ② Tasks */}
        {tab === "tasks" && (
          <div>
            {loading && <div style={{ textAlign:"center", padding:30, color:"#a78bfa", fontSize:12 }}>⏳ タスク取得中...</div>}
            {error && <div style={{ padding:"9px 13px", background:"rgba(239,68,68,0.1)", border:"1px solid rgba(239,68,68,0.3)", borderRadius:7, color:"#fca5a5", fontSize:12, marginBottom:12 }}>⚠️ {error}</div>}
            {tasks.length > 0 && (
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12, flexWrap:"wrap", gap:8 }}>
                <label style={{ fontSize:11, color:"#7c6fa0", cursor:"pointer", display:"flex", alignItems:"center", gap:5 }}>
                  <input type="checkbox" checked={showCompleted} onChange={e => setShowCompleted(e.target.checked)} style={{ accentColor:"#a78bfa" }} />
                  完了済みも表示（未完了: {incompleteTasks.length} / 全{tasks.length}件）
                </label>
                <button onClick={() => addAllToTodo(incompleteTasks)}
                  style={s.btn("#10b981","rgba(16,185,129,0.13)")}>
                  ✅ 未完了を全件ToDoに追加
                </button>
              </div>
            )}
            {displayTasks.map((task,i) => {
              const tInfo = TRAVELER_MAP[task.travelerId] || { name:`Traveler ${task.travelerId}`, emoji:"📋", color:"#a78bfa", title:"" };
              const coins = (task.rewardedItems||[]).find(r => r.item_id===1)?.quantity;
              const xp    = task.rewardedExperience?.quantity;
              const skill = SKILL_MAP[task.rewardedExperience?.skill_id] || "";
              const reqItems = task.requiredItems || [];
              const syncItems = reqItems.map(item => ({ itemId: item.item_id, itemType: item.item_type, qty: item.quantity }));
              return (
                <div key={task.entityId||i} style={{ marginBottom:10, background:"rgba(255,255,255,0.03)", border:`1px solid ${task.completed?"rgba(16,185,129,0.2)":tInfo.color+"44"}`, borderRadius:9, opacity:task.completed?0.55:1 }}>
                  <div style={{ padding:"8px 12px", background:`linear-gradient(90deg,${tInfo.color}18,transparent)`, borderBottom:"1px solid rgba(255,255,255,0.05)", display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:16 }}>{tInfo.emoji}</span>
                    <div style={{ flex:1 }}>
                      <span style={{ fontSize:13, fontWeight:"bold", color:tInfo.color }}>{tInfo.name}</span>
                      <span style={{ fontSize:10, color:"#7c6fa0", marginLeft:6 }}>{tInfo.title}</span>
                      <div style={{ fontSize:11, color:"#8b8097", marginTop:2 }}>{task.description}</div>
                    </div>
                    <div style={{ textAlign:"right", fontSize:10, color:"#5b4f80", marginRight:8, lineHeight:1.7 }}>
                      {coins ? <div>🪙 {coins.toLocaleString()}</div> : null}
                      {xp    ? <div>✨ {xp.toLocaleString()} {skill} XP</div> : null}
                    </div>
                    {task.completed
                      ? <span style={{ fontSize:11, color:"#10b981", border:"1px solid #10b98133", borderRadius:5, padding:"2px 8px", flexShrink:0 }}>✓ 完了</span>
                      : (
                        <div style={{ display:"flex", gap:5, flexShrink:0 }}>
                          <button onClick={() => reqItems.forEach(item => addToTodo(task, item))}
                            style={{ ...s.btn("#a78bfa","rgba(167,139,250,0.12)"), padding:"4px 9px", fontSize:11 }}>
                            + ToDo
                          </button>
                          <PlannerButtons items={syncItems} />
                        </div>
                      )
                    }
                  </div>
                  <div style={{ padding:"7px 12px" }}>
                    {reqItems.map((item,j) => {
                      const name = getItemName(item.item_id, item.item_type) || `Item #${item.item_id}`;
                      const isCargo = item.item_type === "cargo";
                      const unresolved = name.startsWith("Item #") || name.startsWith("Cargo #");
                      return (
                        <div key={j} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                          <span style={{ fontSize:13 }}>{isCargo ? "📦" : "🔧"}</span>
                          <div style={{ flex:1 }}>
                            <span style={{ fontSize:13, color: unresolved ? "#f59e0b" : "#e2d5f8" }}>{name}</span>
                            <span style={{ color:"#a78bfa", marginLeft:6, fontWeight:"bold" }}>×{item.quantity}</span>
                            {isCargo && <span style={{ color:"#5b4f80", marginLeft:5, fontSize:10 }}>[cargo]</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ③ ToDo */}
        {tab === "todo" && (
          <div>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14, flexWrap:"wrap", gap:8 }}>
              <div>
                <div style={{ fontSize:14, color:"#a78bfa", fontWeight:"bold" }}>✅ クラフト ToDo</div>
                <div style={{ fontSize:10, color:"#5b4f80", marginTop:2 }}>{pendingCount} 件未完了 / {todoList.length} 件</div>
              </div>
              {pendingTodo.length > 0 && (
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={() => window.open(buildBitjitaUrl(pendingTodo), "_blank")}
                    style={s.btn("#f59e0b","rgba(245,158,11,0.15)")}>
                    🔨 全件をBitjitaで開く
                  </button>
                  <button onClick={() => window.open(buildSyncUrl(pendingTodo), "_blank")}
                    style={s.btn("#06b6d4","rgba(6,182,212,0.12)")}>
                    🔗 全件をSyncで開く
                  </button>
                  <button onClick={() => setTodoList(p => p.filter(i => !completedItems[i.key]))}
                    style={s.btn("#fca5a5","rgba(239,68,68,0.1)")}>完了済みを削除</button>
                </div>
              )}
            </div>

            {todoList.length === 0 && (
              <div style={{ textAlign:"center", padding:50, color:"#5b4f80", fontSize:12 }}>
                📋 リストが空です。「タスク」タブから追加してください。
              </div>
            )}

            {todoList.map(item => {
              const done = !!completedItems[item.key];
              const isCargo = item.itemType === "cargo";
              const unresolved = item.itemName.startsWith("Item #") || item.itemName.startsWith("Cargo #");
              return (
                <div key={item.key} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 13px", marginBottom:6, background:done?"rgba(16,185,129,0.05)":"rgba(255,255,255,0.04)", border:`1px solid ${done?"rgba(16,185,129,0.25)":item.travelerColor+"33"}`, borderRadius:8, opacity:done?0.5:1, transition:"all 0.2s" }}>
                  <input type="checkbox" checked={done} onChange={() => toggleDone(item.key)}
                    style={{ width:14, height:14, accentColor:"#10b981", cursor:"pointer", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, textDecoration:done?"line-through":"none" }}>
                      <span style={{ marginRight:4 }}>{isCargo?"📦":"🔧"}</span>
                      <span style={{ color: unresolved ? "#f59e0b" : "inherit" }}>{item.itemName}</span>
                      <span style={{ color:"#a78bfa", fontWeight:"bold", marginLeft:6 }}>×{item.qty}</span>
                    </div>
                    <div style={{ fontSize:10, color:"#5b4f80", marginTop:2 }}>
                      <span style={{ color:item.travelerColor }}>{item.travelerEmoji} {item.travelerName}</span>
                      {item.coins ? ` • 🪙 ${item.coins.toLocaleString()}` : ""}
                      {item.xp    ? ` • ✨ ${item.xp.toLocaleString()} ${item.skill} XP` : ""}
                    </div>
                  </div>
                  <div style={{ display:"flex", gap:4 }}>
                    <PlannerButtons items={[item]} size="small" />
                    <button onClick={() => removeItem(item.key)}
                      style={{ ...s.btn("#fca5a5","rgba(239,68,68,0.1)"), padding:"3px 7px", fontSize:10 }}>✕</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <style>{`
        input:focus { border-color: #a78bfa !important; }
        button:hover { filter: brightness(1.2); }
        ::-webkit-scrollbar { width:5px; }
        ::-webkit-scrollbar-thumb { background:rgba(167,139,250,0.3); border-radius:3px; }
      `}</style>
    </div>
  );
}