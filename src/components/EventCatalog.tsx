import { useState, useMemo } from "react";
import { Search, Book, X, Plus, Shield, Terminal, Globe, Cpu, AlertTriangle, Star, List } from "lucide-react";
import eventIds from "../data/eventIds.json";

interface EventDef {
  id: number;
  name?: string;
  desc: string;
  service?: string;
  loginTypes?: string;
  isImportant?: boolean; // CTF Important
}

interface Category {
  id: string;
  label: string;
  icon: any;
  events: EventDef[];
  description?: string;
}

// Convert flat JSON to categorized structure
// We will merge the static important data with the full list
const FULL_EVENT_LIST: EventDef[] = eventIds.map(e => ({
  id: e.id,
  name: e.desc.split(' ')[0], // Simple heuristic for name
  desc: e.desc,
  isImportant: false
}));

const EVENT_DATA: Category[] = [
  {
    id: "login",
    label: "登录与账户",
    icon: Shield,
    description: "Security 日志：包含登录成功/失败、账户创建/删除等行为",
    events: [
      { id: 4624, name: "登录成功", desc: "帐户成功登录 (包含本地、网络、RDP、服务等)", loginTypes: "2, 3, 4, 5, 7, 10, 11", isImportant: true },
      { id: 4625, name: "登录失败", desc: "帐户登录失败 (爆破、密码错误)", isImportant: true },
      { id: 4634, name: "注销", desc: "用户正常注销 (会话结束)" },
      { id: 4647, name: "用户主动注销", desc: "用户手动点击“注销”" },
      { id: 4672, name: "特权登录", desc: "管理员/SYSTEM 登录 (分配特权给新登录)", isImportant: true },
      { id: 4776, name: "NTLM 认证", desc: "域控制器尝试验证凭据 (SMB/RDP)" },
      { id: 4768, name: "Kerberos TGT", desc: "Kerberos 身份验证票证请求 (域登录)" },
      { id: 4769, name: "Kerberos ST", desc: "Kerberos 服务票据请求" },
      { id: 4771, name: "Kerberos 失败", desc: "Kerberos 预身份验证失败 (密码错误)" },
      { id: 4720, name: "创建账户", desc: "已创建用户帐户 (持久化/后门)", isImportant: true },
      { id: 4722, name: "启用账户", desc: "已启用用户帐户" },
      { id: 4725, name: "禁用账户", desc: "用户帐户已禁用" },
      { id: 4726, name: "删除账户", desc: "用户帐户已删除 (清理痕迹)" },
      { id: 4732, name: "组成员添加", desc: "用户被添加进本地组 (如 Administrators)", isImportant: true },
      { id: 4740, name: "账户锁定", desc: "账户因多次失败被锁定 (爆破迹象)" },
      { id: 4767, name: "账户解锁", desc: "用户帐户已解锁" },
    ]
  },
  {
    id: "system",
    label: "系统与服务",
    icon: Cpu,
    description: "System 日志：包含服务安装、系统启动/关机等",
    events: [
      { id: 6005, name: "日志服务启动", desc: "EventLog 服务启动 (系统开机)" },
      { id: 6006, name: "日志服务停止", desc: "EventLog 服务停止 (系统关机)" },
      { id: 6008, name: "异常关机", desc: "系统上次非正常关机 (断电/崩溃)" },
      { id: 7040, name: "服务类型修改", desc: "服务启动类型被修改" },
      { id: 7045, name: "服务安装", desc: "新服务被安装 (恶意持久化常见指标)", isImportant: true },
      { id: 7036, name: "服务状态变更", desc: "服务启动或停止" },
      { id: 7000, name: "服务启动失败", desc: "服务无法启动" },
    ]
  },
  {
    id: "command",
    label: "计划任务与命令",
    icon: Terminal,
    description: "包含进程创建、计划任务、PowerShell 执行",
    events: [
      { id: 4698, name: "创建计划任务", desc: "创建了新的计划任务 (持久化)", isImportant: true },
      { id: 4699, name: "删除计划任务", desc: "删除了计划任务" },
      { id: 4700, name: "启用计划任务", desc: "计划任务被启用" },
      { id: 4701, name: "禁用计划任务", desc: "计划任务被禁用" },
      { id: 4688, name: "进程创建", desc: "新进程被创建 (检查 cmd/powershell 参数)", isImportant: true },
      { id: 4689, name: "进程终止", desc: "进程已退出" },
      { id: 4104, name: "PowerShell 脚本", desc: "执行了 PowerShell 脚本块 (恶意代码)", isImportant: true },
      { id: 4103, name: "PowerShell 模块", desc: "PowerShell 模块加载" },
    ]
  },
  {
    id: "network",
    label: "网络与远程",
    icon: Globe,
    description: "包含网络共享、防火墙、RDP 远程桌面",
    events: [
      { id: 5156, name: "允许连接", desc: "Windows 过滤平台允许连接" },
      { id: 5158, name: "允许绑定", desc: "Windows 过滤平台允许绑定端口" },
      { id: 5140, name: "访问共享", desc: "网络共享对象被访问 (SMB/IPC$)", isImportant: true },
      { id: 5142, name: "创建共享", desc: "网络共享对象被添加" },
      { id: 4778, name: "RDP 重连", desc: "重新连接到 Window 站 (RDP 恢复)" },
      { id: 4779, name: "RDP 断开", desc: "从 Window 站断开连接" },
      { id: 1149, name: "RDP 尝试", desc: "远程桌面连接尝试 (TerminalServices)", isImportant: true },
    ]
  }
];

const LOGON_TYPES = [
  { id: 2, name: "交互式 (Interactive)", desc: "本地键盘/显示器登录 (winlogon.exe)" },
  { id: 3, name: "网络 (Network)", desc: "SMB、共享文件、远程命令 (srvsvc.dll)" },
  { id: 4, name: "批处理 (Batch)", desc: "计划任务 (taskeng.exe)" },
  { id: 5, name: "服务 (Service)", desc: "服务启动 (services.exe)" },
  { id: 7, name: "解锁 (Unlock)", desc: "屏幕解锁" },
  { id: 10, name: "远程交互 (RemoteInteractive)", desc: "RDP 远程桌面 (mstsc.exe)" },
  { id: 11, name: "缓存交互", desc: "域账户离线登录" },
];

const CHEAT_SHEET = [
  { label: "攻击者怎么登录的?", desc: "看 4624 的登录类型: 10(RDP), 3(SMB)" },
  { label: "创建了什么服务?", desc: "搜 7045 (Service Control Manager)" },
  { label: "执行了什么命令?", desc: "搜 4688 (进程创建) + 4104 (PowerShell)" },
  { label: "密码爆破了吗?", desc: "统计 4625 (登录失败) 的次数和来源 IP" },
  { label: "添加了后门用户?", desc: "搜 4720 (创建) 和 4732 (加组)" },
  { label: "什么时候远程连接?", desc: "搜 4624 (Type 10) 或 4778/1149" },
];

interface EventCatalogProps {
  onSelect: (id: number) => void;
  onClose: () => void;
}

export function EventCatalog({ onSelect, onClose }: EventCatalogProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");

  const filteredEvents = useMemo(() => {
    const term = searchTerm.toLowerCase();
    
    // Flatten categorized events
    let categorizedIds = new Set(EVENT_DATA.flatMap(c => c.events.map(e => e.id)));
    let categorizedEvents = EVENT_DATA.flatMap(c => c.events.map(e => ({...e, category: c.label})));
    
    // Add uncategorized events from full list
    let uncategorizedEvents = FULL_EVENT_LIST
        .filter(e => !categorizedIds.has(e.id))
        .map(e => ({...e, category: "其他"}));

    let allEvents = [...categorizedEvents, ...uncategorizedEvents];

    if (activeCategory !== 'all' && activeCategory !== 'cheatsheet' && activeCategory !== 'logontypes') {
      allEvents = allEvents.filter(e => {
        const cat = EVENT_DATA.find(c => c.id === activeCategory);
        // If category is found, filter by its events. 
        // Note: uncategorized events won't be in specific categories.
        return cat?.events.some(ce => ce.id === e.id);
      });
    }

    if (!term) return allEvents;

    return allEvents.filter(e => 
      e.id.toString().includes(term) || 
      (e.name && e.name.toLowerCase().includes(term)) ||
      e.desc.toLowerCase().includes(term)
    );
  }, [searchTerm, activeCategory]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[85vh] flex overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Sidebar */}
        <div className="w-64 bg-slate-50 border-r border-slate-200 flex flex-col">
          <div className="p-5 border-b border-slate-200/50">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <Book className="w-5 h-5 text-cyan-600" />
              事件 ID 大全
            </h3>
            <p className="text-[10px] text-slate-400 mt-1">CTF / 应急响应速查表</p>
          </div>
          
          <div className="flex-1 overflow-y-auto p-3 space-y-1">
             <button
                onClick={() => setActiveCategory('all')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  activeCategory === 'all' 
                  ? 'bg-cyan-50 text-cyan-700' 
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
             >
               <List className="w-4 h-4" />
               全部事件
             </button>
             
             {EVENT_DATA.map(cat => (
               <button
                 key={cat.id}
                 onClick={() => setActiveCategory(cat.id)}
                 className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                   activeCategory === cat.id 
                   ? 'bg-cyan-50 text-cyan-700' 
                   : 'text-slate-600 hover:bg-slate-100'
                 }`}
               >
                 <cat.icon className="w-4 h-4" />
                 {cat.label}
               </button>
             ))}

             <div className="my-4 border-t border-slate-200 mx-2" />
             
             <button
               onClick={() => setActiveCategory('cheatsheet')}
               className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                 activeCategory === 'cheatsheet' 
                 ? 'bg-amber-50 text-amber-700' 
                 : 'text-slate-600 hover:bg-slate-100'
               }`}
             >
               <Star className="w-4 h-4 text-amber-500" />
               CTF 实战重点
             </button>

             <button
               onClick={() => setActiveCategory('logontypes')}
               className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                 activeCategory === 'logontypes' 
                 ? 'bg-purple-50 text-purple-700' 
                 : 'text-slate-600 hover:bg-slate-100'
               }`}
             >
               <AlertTriangle className="w-4 h-4 text-purple-500" />
               登录类型详解
             </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0 bg-white">
          {/* Header & Search */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                autoFocus
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all"
                placeholder="搜索事件 ID、名称或描述..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-rose-500 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-slate-50/30">
            {activeCategory === 'cheatsheet' ? (
               <div className="grid gap-4">
                  <div className="bg-amber-50 border border-amber-100 rounded-xl p-4">
                    <h4 className="font-bold text-amber-800 mb-2 flex items-center gap-2">
                      <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                      高频必考事件 ID
                    </h4>
                    <div className="grid grid-cols-2 gap-2">
                       {EVENT_DATA.flatMap(c => c.events).filter(e => e.isImportant).map(e => (
                         <div key={e.id} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-amber-100/50 shadow-sm">
                            <span className="font-mono font-bold text-amber-600 bg-amber-50 px-1.5 rounded">{e.id}</span>
                            <span className="text-xs text-slate-600 truncate">{e.name}</span>
                         </div>
                       ))}
                    </div>
                  </div>

                  <h4 className="font-bold text-slate-700 mt-2 px-1">常用分析套路</h4>
                  <div className="grid gap-3">
                    {CHEAT_SHEET.map((item, i) => (
                      <div key={i} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                         <div className="font-bold text-slate-800 text-sm mb-1">{item.label}</div>
                         <div className="text-xs text-slate-500 font-mono bg-slate-50 p-2 rounded border border-slate-100">
                           {item.desc}
                         </div>
                      </div>
                    ))}
                  </div>
               </div>
            ) : activeCategory === 'logontypes' ? (
              <div className="space-y-4">
                 <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 mb-4">
                   <h4 className="font-bold text-purple-800 text-sm mb-1">Logon Type (登录类型)</h4>
                   <p className="text-xs text-purple-600 opacity-80">
                     出现在 Event 4624 (登录成功) 中，用于判断攻击者是通过本地、RDP还是网络共享进行的访问。
                   </p>
                 </div>
                 <div className="grid gap-3">
                   {LOGON_TYPES.map(type => (
                     <div key={type.id} className="flex items-start gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                        <div className="font-mono font-bold text-lg text-slate-300 w-8 text-center">{type.id}</div>
                        <div>
                           <div className="font-bold text-slate-700 text-sm">{type.name}</div>
                           <div className="text-xs text-slate-500 mt-1">{type.desc}</div>
                        </div>
                     </div>
                   ))}
                 </div>
              </div>
            ) : (
              <div className="space-y-6">
                {activeCategory !== 'all' && EVENT_DATA.find(c => c.id === activeCategory)?.description && (
                  <div className="bg-blue-50/50 border border-blue-100 text-blue-800 text-xs p-3 rounded-xl">
                    {EVENT_DATA.find(c => c.id === activeCategory)?.description}
                  </div>
                )}

                {filteredEvents.length > 0 ? (
                  <div className="grid gap-2">
                    {filteredEvents.map(event => (
                      <button
                        key={event.id}
                        onClick={() => onSelect(event.id)}
                        className="group flex items-start gap-4 p-4 bg-white hover:bg-cyan-50/50 border border-slate-200 hover:border-cyan-200 rounded-xl text-left transition-all shadow-sm hover:shadow-md"
                      >
                        <div className="flex flex-col items-center gap-1 min-w-[3rem]">
                           <span className="text-sm font-bold font-mono text-slate-600 group-hover:text-cyan-600">{event.id}</span>
                           {event.isImportant && (
                             <span className="text-[10px] font-bold text-amber-500 bg-amber-50 px-1.5 py-0.5 rounded-full border border-amber-100">必考</span>
                           )}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                           <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-800 text-sm group-hover:text-cyan-700">{event.name || "-"}</span>
                              <Plus className="w-4 h-4 text-slate-300 group-hover:text-cyan-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                           </div>
                           <p className="text-xs text-slate-500 mt-1 leading-relaxed">{event.desc}</p>
                           {event.loginTypes && (
                             <div className="mt-2 inline-flex items-center gap-1 text-[10px] text-slate-400 bg-slate-50 px-2 py-1 rounded border border-slate-100">
                               <AlertTriangle className="w-3 h-3" />
                               涉及登录类型: {event.loginTypes}
                             </div>
                           )}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-3">
                    <Search className="w-10 h-10 opacity-20" />
                    <p className="text-sm">没有找到匹配的事件</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
