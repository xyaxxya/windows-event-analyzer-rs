import { useState, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { motion, AnimatePresence } from "framer-motion";
import { 
  FileText, 
  Shield, 
  Monitor, 
  User, 
  Clock, 
  HardDrive, 
  AlertCircle,
  Cpu,
  Activity,
  ChevronRight,
  Filter,
  X,
  ArrowUp,
  ArrowDown,
  Star,
  Download,
  Book,
  Zap, // For Attack Analysis
  FileKey // For Critical File
} from "lucide-react";
import "./App.css";
import { Timeline } from "./components/Timeline";
import { SearchBuilder } from "./components/SearchBuilder";
import { EventCatalog } from "./components/EventCatalog";

interface FileAccessInfo {
  time: string;
  file_name: string;
  access_mask: string;
  event_id: number;
}

interface SessionAnalysis {
  session_id: string;
  username: string;
  ip_address: string;
  login_time: string;
  accessed_files: FileAccessInfo[];
}

interface EventDisplay {
  event_id: number;
  provider: string;
  time_created: string;
  computer: string;
  description: string;
  login_type?: number;
  username?: string;
  ip_address?: string;
  failure_status?: string;
  target_username?: string;
  subject_username?: string;
  data: Record<string, string>;
  index: number;
}

interface Event extends EventDisplay {
  data: Record<string, string>;
  xml: string;
}

interface SearchFilter {
  id: string;
  field: 'id' | 'user' | 'ip' | 'computer' | 'provider' | 'description' | 'time';
  value: string;
}

const HIGHLIGHT_COLORS = [
  { name: 'None', bg: '', border: '', text: '' },
  { name: 'Red', bg: 'bg-rose-100/80', border: 'border-rose-300', text: 'text-rose-700' },
  { name: 'Green', bg: 'bg-emerald-100/80', border: 'border-emerald-300', text: 'text-emerald-700' },
  { name: 'Blue', bg: 'bg-blue-100/80', border: 'border-blue-300', text: 'text-blue-700' },
  { name: 'Amber', bg: 'bg-amber-100/80', border: 'border-amber-300', text: 'text-amber-700' },
  { name: 'Purple', bg: 'bg-purple-100/80', border: 'border-purple-300', text: 'text-purple-700' },
];

interface TimelineBucket {
  time: string;
  count: number;
}

export default function App() {
  const [events, setEvents] = useState<EventDisplay[]>([]);
  const [timelineData, setTimelineData] = useState<TimelineBucket[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("Ready");
  const [fileName, setFileName] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  
  // Search State
  const [filters, setFilters] = useState<SearchFilter[]>([]);

  // Forensic Tools State
  const [bookmarks, setBookmarks] = useState<Set<number>>(new Set());
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);
  const [highlightRules, setHighlightRules] = useState<Record<number, number>>({}); // event_id -> color_index

  // Pagination
  const [page, setPage] = useState(0);
  const [pageSize] = useState(2000);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  // Date Filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Sorting
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  // Event Catalog
  const [showCatalog, setShowCatalog] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [analysisResults, setAnalysisResults] = useState<SessionAnalysis[]>([]);

  // Construct query string from visual filters
  const constructQuery = () => {
    return filters.map(f => {
      // Map frontend field names to backend expected prefixes if needed
      // Backend expects: id, user/username, ip, computer, provider/source, description/desc
      // Time is special, usually handled by date range, but if user inputs string match we send it.
      if (f.field === 'time') return `"${f.value}"`; // Just text search for time string? Or maybe backend doesn't support time: yet?
      // Actually backend `search` doesn't have explicit `time:` case in the match block I just edited.
      // But full text search covers everything.
      // Wait, I should add `time` to backend or just use full text search for time strings.
      // Let's assume for now we use specific fields.
      return `${f.field}:${f.value}`
    }).join(' ');
  };

  async function loadEvents(pageIndex: number, isNewSearch = false) {
    setLoading(true);
    try {
      let result: [EventDisplay[], number];
      const query = constructQuery();
      
      const start = startDate ? new Date(startDate).toISOString() : null;
      const end = endDate ? new Date(endDate + "T23:59:59").toISOString() : null;

      if (isNewSearch) {
        setEvents([]);
        setPage(0);
      }

      // Fetch Timeline Data (only if new search or filter changed, not on pagination)
      if (isNewSearch) {
        const timeline = await invoke<TimelineBucket[]>("get_timeline_data", { 
          query, 
          start_date: start,
          end_date: end
        });
        setTimelineData(timeline);
      }
      
      result = await invoke("search_events", { 
        query, 
        page: pageIndex, 
        pageSize,
        start_date: start,
        end_date: end,
        sort_by: sortColumn,
        sort_order: sortDirection
      });
      
      const [newEvents, total] = result;
      
      setEvents(prev => isNewSearch ? newEvents : [...prev, ...newEvents]);
      setTotalCount(total);
      setHasMore(newEvents.length === pageSize);
      setStatus(`已加载 ${newEvents.length} 条事件 (总计: ${total})`);
      
    } catch (e) {
      console.error(e);
      setStatus(`错误: ${e}`);
    } finally {
      setLoading(false);
    }
  }

  // Trigger search when sort changes
  useMemo(() => {
    if (fileName) { // Only if file is loaded
        loadEvents(0, true);
    }
  }, [sortColumn, sortDirection]);

  const handleTimelineSelect = (time: string) => {
    // If hour format: "YYYY-MM-DD HH:00"
    // If day format: "YYYY-MM-DD"
    // We set start/end date to filter for that bucket.
    
    // Simple logic: if contains space, it's hour.
    if (time.includes(' ')) {
       // Hour bucket
       // Set start = time
       // Set end = time (but backend logic might need adjustment if we send exact string)
       // Actually our backend logic expects "YYYY-MM-DD" or ISO string for filters.
       // But the search input `startDate` expects `YYYY-MM-DD` for the date picker.
       // The date picker input `type="date"` only supports YYYY-MM-DD.
       // So setting hour precision in the date picker won't work well visually.
       // But we can set the filter state variables directly if we change them to accept ISO strings or add a separate time filter.
       
       // For simplicity, let's just extract the Date part for now and set it.
       const datePart = time.split(' ')[0];
       setStartDate(datePart);
       setEndDate(datePart);
       // Trigger search
       setTimeout(() => loadEvents(0, true), 0);
    } else {
       // Day bucket
       setStartDate(time);
       setEndDate(time);
       setTimeout(() => loadEvents(0, true), 0);
    }
  };

  const addFilter = (field: string, value: string) => {
    if (!value.trim()) return;
    setFilters(prev => [...prev, { id: Date.now().toString() + Math.random(), field: field as SearchFilter['field'], value: value.trim() }]);
  };

  const removeFilter = (id: string) => {
    setFilters(prev => prev.filter(f => f.id !== id));
  };

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const QUICK_SCENARIOS = [
    { label: "登录失败", filters: [{ field: 'id', value: '4625' }] },
    { label: "登录成功", filters: [{ field: 'id', value: '4624' }] },
    { label: "服务操作", filters: [{ field: 'id', value: '7036' }, { field: 'id', value: '7045' }] },
    { label: "进程创建", filters: [{ field: 'id', value: '4688' }] },
    { label: "用户管理", filters: [{ field: 'id', value: '4720' }, { field: 'id', value: '4726' }] },
    { label: "清除日志", filters: [{ field: 'id', value: '1102' }] },
  ] as const;

  const loadScenario = (scenario: typeof QUICK_SCENARIOS[number]) => {
    const newFilters = scenario.filters.map(f => ({
      id: Date.now().toString() + Math.random(),
      field: f.field as any,
      value: f.value
    }));
    setFilters(newFilters);
    // We need to trigger loadEvents, but state update is async.
    // Let's use a ref or useEffect, or just wait for user to click Apply?
    // Better UX: Auto apply.
    // But filters state won't be updated yet inside loadEvents if called immediately.
    // So we'll just set filters and let user click Apply, OR use a useEffect to trigger search when filters change?
    // No, manual apply is safer.
  };

  async function openFile() {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Windows Event Log", extensions: ["evtx"] }],
      });

      if (selected && typeof selected === "string") {
        setLoading(true);
        setStatus("Parsing file...");
        setFileName(selected.split(/[\\/]/).pop() || selected);
        
        try {
          const count = await invoke<number>("open_file", { path: selected });
          setStatus(`Indexed ${count.toLocaleString()} events`);
          
          // Initial load
          loadEvents(0, true);
          
        } catch (e) {
          setStatus(`Error: ${e}`);
          setLoading(false);
        }
      }
    } catch (e) {
      console.error(e);
      setStatus(`Error: ${e}`);
    }
  }

  async function handleExport(format: 'csv' | 'json') {
    if (!fileName) return;

    try {
      const suggestedName = `events_export_${new Date().toISOString().slice(0, 10)}.${format}`;
      const filePath = await save({
        defaultPath: suggestedName,
        filters: [{
          name: format.toUpperCase(),
          extensions: [format]
        }]
      });

      if (!filePath) return;

      setLoading(true);
      setStatus("Exporting...");

      const query = constructQuery();
      const start = startDate ? new Date(startDate).toISOString() : null;
      const end = endDate ? new Date(endDate + "T23:59:59").toISOString() : null;

      const count = await invoke<number>("export_events", {
        query,
        start_date: start,
        end_date: end,
        sort_by: sortColumn,
        sort_order: sortDirection,
        path: filePath,
        format
      });

      setStatus(`Exported ${count} events`);
    } catch (e) {
      console.error(e);
      setStatus(`Export Error: ${e}`);
    } finally {
      setLoading(false);
    }
  }

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5 && !loading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      loadEvents(nextPage, false);
    }
  };

  async function fetchEventDetails(displayEvent: EventDisplay) {
    try {
      const details = await invoke<Event>("get_event_by_index", { index: displayEvent.index });
      setSelectedEvent(details);
    } catch (e) {
      console.error(e);
    }
  }

  async function runAttackAnalysis(includeDirectAccess: boolean = false) {
    setLoading(true);
    setStatus("Analyzing file access chains...");
    try {
      const results = await invoke<SessionAnalysis[]>("analyze_attack_chains", { includeDirectAccess });
      setAnalysisResults(results);
      setShowAnalysis(true);
      setStatus(`Found ${results.length} sessions`);
    } catch (e) {
      console.error(e);
      setStatus(`Analysis Error: ${e}`);
    } finally {
      setLoading(false);
    }
  }

  // Forensic Helpers
  const toggleBookmark = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    setBookmarks(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleHighlight = (e: React.MouseEvent, eventId: number) => {
    e.stopPropagation();
    setHighlightRules(prev => {
      const currentIdx = prev[eventId] || 0;
      const nextIdx = (currentIdx + 1) % HIGHLIGHT_COLORS.length;
      const next = { ...prev };
      if (nextIdx === 0) {
        delete next[eventId];
      } else {
        next[eventId] = nextIdx;
      }
      return next;
    });
  };

  // Filter events based on bookmarks
  const displayedEvents = useMemo(() => {
    if (showBookmarkedOnly) {
      return events.filter(e => bookmarks.has(e.index));
    }
    return events;
  }, [events, bookmarks, showBookmarkedOnly]);

  const stats = useMemo(() => {
    return {
      total: totalCount,
      errors: events.filter(e => e.event_id === 4625).length,
      logins: events.filter(e => e.event_id === 4624).length,
      bookmarked: bookmarks.size,
    };
  }, [events, totalCount, bookmarks]);

  const [analysisMode, setAnalysisMode] = useState<'correlated' | 'direct'>('correlated');

  return (
    <div className="flex h-screen w-screen p-6 gap-6 font-sans text-slate-700 selection:bg-cyan-100 selection:text-cyan-900">
      
      {/* Sidebar */}
      <motion.aside 
        initial={{ x: -20, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-80 flex flex-col gap-6"
      >
        {/* Logo Card */}
        <div className="glass-panel rounded-3xl p-6 flex flex-col gap-4 relative overflow-hidden group shrink-0">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 blur-3xl rounded-full -mr-10 -mt-10 transition-all duration-700 group-hover:scale-150" />
          
          <div className="flex items-center gap-3 z-10">
            <div className="p-3 bg-white rounded-2xl shadow-sm border border-slate-100">
              <Shield className="w-6 h-6 text-cyan-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-800">事件分析器</h1>
              <p className="text-xs font-medium text-slate-400 tracking-wide uppercase">取证工具</p>
            </div>
          </div>
          
          <div className="h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent" />
          
          <div className="flex flex-col gap-2 z-10">
             <StatRow label="总事件数" value={stats.total} icon={<FileText className="w-4 h-4" />} />
             <StatRow label="失败登录" value={stats.errors} color="text-rose-500" icon={<AlertCircle className="w-4 h-4" />} />
             <StatRow label="成功登录" value={stats.logins} color="text-emerald-500" icon={<Shield className="w-4 h-4" />} />
             <StatRow label="已标记" value={stats.bookmarked} color="text-amber-500" icon={<Star className="w-4 h-4" />} />
          </div>
        </div>

        {/* Controls Card */}
        <div className="glass-panel rounded-3xl p-6 flex-1 flex flex-col gap-6 overflow-hidden">
          <div className="flex-1 overflow-y-auto custom-scrollbar -mr-4 pr-4 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">文件来源</label>
            <button
              onClick={openFile}
              disabled={loading}
              className="group relative w-full h-12 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between px-4 transition-all duration-300 hover:shadow-lg hover:shadow-slate-200/50 hover:border-cyan-200 active:scale-[0.98]"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="p-1.5 bg-slate-100 rounded-lg group-hover:bg-cyan-50 group-hover:text-cyan-600 transition-colors">
                  <HardDrive className="w-4 h-4 text-slate-500 group-hover:text-cyan-600" />
                </div>
                <span className="text-sm font-medium text-slate-600 truncate max-w-[140px]">
                  {fileName || "选择 .evtx 文件"}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-cyan-500 transition-colors" />
            </button>
          </div>

          {/* Forensic Filters */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">取证过滤</label>
            <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setShowBookmarkedOnly(!showBookmarkedOnly)}
              className={`h-10 flex items-center justify-center gap-2 px-2 rounded-xl border transition-all duration-200 ${
                showBookmarkedOnly 
                  ? 'bg-amber-50 border-amber-200 text-amber-700' 
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
                <Star className={`w-3.5 h-3.5 ${showBookmarkedOnly ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                <span className="text-xs font-medium">收藏</span>
            </button>

            <button
               onClick={() => runAttackAnalysis(false)}
               className="h-10 flex items-center justify-center gap-2 px-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-all duration-200 relative overflow-hidden group"
             >
                 <div className="absolute inset-0 bg-white/40 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                 <Zap className="w-3.5 h-3.5 relative z-10" />
                 <span className="text-xs font-medium relative z-10">文件访问审计</span>
             </button>
            </div>
          </div>

          {/* Search Builder */}
          <div className="relative">
             <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">Search Builder</label>
                <button 
                  onClick={() => setShowCatalog(true)}
                  className="text-[10px] flex items-center gap-1 text-cyan-600 hover:text-cyan-700 bg-cyan-50 hover:bg-cyan-100 px-2 py-0.5 rounded-md transition-colors font-medium"
                >
                  <Book className="w-3 h-3" />
                  查阅 ID 表
                </button>
             </div>
             <SearchBuilder 
               filters={filters.map(f => ({ ...f, field: f.field }))} 
               onAddFilter={addFilter} 
               onRemoveFilter={removeFilter}
               onApply={() => loadEvents(0, true)}
             />
          </div>

          {/* Timeline Chart */}
          {timelineData.length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1 mb-2 block">事件时间线</label>
              <Timeline data={timelineData} onSelectTime={handleTimelineSelect} />
            </div>
          )}

          {/* Export Buttons */}
             <div className="flex gap-2 mt-2">
                <button
                  onClick={() => handleExport('csv')}
                  disabled={!fileName}
                  className="flex-1 bg-white hover:bg-slate-50 text-slate-600 font-medium py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 border border-slate-200 shadow-sm disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  onClick={() => handleExport('json')}
                  disabled={!fileName}
                  className="flex-1 bg-white hover:bg-slate-50 text-slate-600 font-medium py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 border border-slate-200 shadow-sm disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON
                </button>
             </div>

             {/* Date Filters */}
             <div className="mt-4">
               <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1 mb-2 block">快速场景</label>
               <div className="grid grid-cols-2 gap-2">
                 {QUICK_SCENARIOS.map(s => (
                   <button
                     key={s.label}
                     onClick={() => loadScenario(s)}
                     className="px-2 py-1.5 text-xs text-left bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-100 hover:border-cyan-200 transition-colors truncate"
                   >
                     {s.label}
                   </button>
                 ))}
               </div>
             </div>

             {/* Date Filters */}
             <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-200">
               <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">日期范围</label>
               <div className="grid grid-cols-2 gap-2">
                 <div>
                    <label className="text-[10px] text-slate-400 ml-1">开始</label>
                    <input 
                      type="date" 
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                 </div>
                 <div>
                    <label className="text-[10px] text-slate-400 ml-1">结束</label>
                    <input 
                      type="date" 
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                 </div>
               </div>
             </div>

          <div className="h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent my-2" />

          <div className="mt-auto pt-4">
             <div className="flex items-center gap-2 px-3 py-2 bg-slate-50/50 rounded-xl border border-slate-100">
                <Activity className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-500' : 'text-slate-400'}`} />
                <span className="text-xs font-medium text-slate-500">{status}</span>
             </div>
          </div>
          </div>
        </div>
        
        <div className="text-center pb-2">
            <p className="text-[12px] text-slate-800 font-mono tracking-widest opacity-95 hover:opacity-100 transition-opacity">
              MADE BY YIYI❤
            </p>
        </div>
      </motion.aside>

      {/* Content Area */}
      <div className="flex-1 flex flex-col gap-6 overflow-hidden min-w-0">
        {/* Main List */}
        <motion.main 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
          className="flex-1 glass-panel rounded-3xl overflow-hidden flex flex-col relative min-h-0"
        >
          {/* Table Header */}
          <div className="h-14 border-b border-slate-200/60 bg-white/40 backdrop-blur-md flex items-center px-6 sticky top-0 z-20">
             <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] w-full gap-4 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <HeaderCell 
                   label="事件 ID" 
                   field="id" 
                   colSpan={1} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                />
                <HeaderCell 
                   label="时间" 
                   field="time" 
                   colSpan={2} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                />
                <HeaderCell 
                   label="来源" 
                   field="provider" 
                   colSpan={2} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                />
                <HeaderCell 
                   label="IP 地址" 
                   field="ip" 
                   colSpan={2} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                />
                <HeaderCell 
                   label="描述" 
                   field="description" 
                   colSpan={3} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                   disableSort
                />
                <HeaderCell 
                   label="事件数据" 
                   field="data" 
                   colSpan={3} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                   disableSort
                />
                <HeaderCell 
                   label="用户" 
                   field="user" 
                   colSpan={2} 
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                   disableSort
                />
                <HeaderCell 
                   label="计算机" 
                   field="computer" 
                   colSpan={1} 
                   align="right"
                   sortColumn={sortColumn} 
                   sortDirection={sortDirection} 
                   onSort={handleSort}
                   onFilter={addFilter}
                />
             </div>
          </div>

          <div className="flex-1 overflow-auto custom-scrollbar p-2" onScroll={handleScroll}>
             <AnimatePresence>
               {displayedEvents.length > 0 ? (
                 <div className="flex flex-col gap-1.5 pb-2">
                    {displayedEvents.map((event, i) => {
                      const highlightIdx = highlightRules[event.event_id] || 0;
                      const highlight = HIGHLIGHT_COLORS[highlightIdx];
                      const isBookmarked = bookmarks.has(event.index);

                      // Helper to format data preview
                      const getDataPreview = () => {
                          if (!event.data || Object.keys(event.data).length === 0) return "-";
                          return Object.entries(event.data)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(" | ");
                      };

                      return (
                      <motion.div
                        key={`${event.event_id}-${i}-${event.index}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: Math.min(i * 0.02, 0.5) }}
                        onClick={() => fetchEventDetails(event)}
                        className={`
                          group grid grid-cols-[repeat(16,minmax(0,1fr))] w-full gap-4 px-4 py-3 rounded-xl transition-all duration-200 items-start cursor-pointer relative overflow-hidden
                          ${selectedEvent === event ? 'bg-cyan-50 border-cyan-200 shadow-md ring-1 ring-cyan-200' : 
                            highlightIdx > 0 
                              ? `${highlight.bg} ${highlight.border} border shadow-sm`
                              : 'bg-white/40 hover:bg-white/80 border border-transparent hover:border-white/60 hover:shadow-lg hover:shadow-cyan-900/5'
                          }
                        `}
                      >
                        {/* Bookmark Indicator */}
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-transparent group-hover:bg-slate-200 transition-colors">
                           {isBookmarked && <div className="h-full w-full bg-amber-400" />}
                        </div>

                        {/* ID */}
                        <div className="col-span-1 flex items-center gap-2">
                           <button 
                             onClick={(e) => toggleBookmark(e, event.index)}
                             className={`p-1 rounded-md transition-all ${isBookmarked ? 'text-amber-400 hover:text-amber-500' : 'text-slate-300 hover:text-amber-400 hover:bg-amber-50 opacity-0 group-hover:opacity-100'}`}
                           >
                             <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
                           </button>

                          <span 
                            onClick={(e) => toggleHighlight(e, event.event_id)}
                            title="点击切换高亮颜色"
                            className={`
                            inline-flex items-center px-2 py-1 rounded-lg text-[10px] font-bold border shadow-sm select-none hover:scale-105 active:scale-95 transition-transform
                            ${highlightIdx > 0 ? `${highlight.bg} ${highlight.text} ${highlight.border}` : 
                              event.event_id === 4624 ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                              event.event_id === 4625 ? 'bg-rose-50 text-rose-600 border-rose-100' : 
                              'bg-slate-50 text-slate-600 border-slate-200'}
                          `}>
                            {event.event_id}
                          </span>
                        </div>

                        {/* Time */}
                        <div className="col-span-2 flex items-center gap-2 text-xs text-slate-500 font-medium">
                          <Clock className="w-3 h-3 text-slate-300" />
                          <span className="truncate">{new Date(event.time_created).toLocaleString()}</span>
                        </div>

                        {/* Provider */}
                        <div className="col-span-2 flex items-center gap-2 text-xs text-slate-600 font-semibold">
                          <Cpu className="w-3 h-3 text-slate-300" />
                          <span className="truncate">{event.provider}</span>
                        </div>

                        {/* IP Address */}
                        <div className="col-span-2 flex items-center gap-2 text-xs text-slate-600 font-mono">
                          {event.ip_address && event.ip_address !== "-" ? (
                            <>
                              <Activity className="w-3 h-3 text-cyan-400" />
                              <span className="truncate" title={event.ip_address}>{event.ip_address}</span>
                            </>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </div>

                        {/* Description */}
                        <div className="col-span-3 text-xs text-slate-600 leading-relaxed">
                           <div className="line-clamp-2">{event.description}</div>
                           {event.failure_status && (
                             <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">
                                <AlertCircle className="w-2.5 h-2.5" />
                                {event.failure_status}
                             </div>
                           )}
                        </div>

                        {/* Data */}
                        <div className="col-span-3 text-xs text-slate-500 font-mono leading-relaxed">
                            <div className="line-clamp-2 break-all opacity-80" title={getDataPreview()}>
                                {getDataPreview()}
                            </div>
                        </div>

                        {/* User */}
                        <div className="col-span-2 flex items-center gap-2 text-xs text-slate-500">
                          {(event.username || event.target_username) && <User className="w-3 h-3 text-slate-300" />}
                          <span className="truncate font-medium">{event.username || event.target_username || event.subject_username || "-"}</span>
                        </div>

                        {/* Computer */}
                        <div className="col-span-1 flex items-center justify-end gap-2 text-xs text-slate-400">
                          <span className="truncate">{event.computer}</span>
                          <Monitor className="w-3 h-3 text-slate-300" />
                        </div>
                      </motion.div>
                    )})
                    }
                 </div>
               ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300 gap-4">
                    <div className="p-6 bg-white/30 rounded-full shadow-inner border border-white/50">
                       <FileText className="w-12 h-12 opacity-50" />
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-medium text-slate-500">暂无数据</p>
                      <p className="text-sm text-slate-400">打开日志文件开始分析</p>
                    </div>
                  </div>
               )}
             </AnimatePresence>
          </div>
        </motion.main>
        
        {/* Event Details Panel */}
        <AnimatePresence>
          {selectedEvent && (
            <EventDetails event={selectedEvent} onClose={() => setSelectedEvent(null)} />
          )}
        </AnimatePresence>
      </div>

      {/* Event Catalog Modal */}
      {showCatalog && (
        <EventCatalog 
          onSelect={(id) => {
            addFilter('id', id.toString());
            setShowCatalog(false);
          }} 
          onClose={() => setShowCatalog(false)} 
        />
      )}

      {/* Analysis Modal */}
      <AnimatePresence>
        {showAnalysis && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-12 bg-slate-900/30 backdrop-blur-sm"
            onClick={() => setShowAnalysis(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={e => e.stopPropagation()}
              className="bg-white/80 backdrop-blur-xl w-full max-w-4xl max-h-full rounded-3xl shadow-2xl border border-white flex flex-col overflow-hidden"
            >
              <div className="p-6 border-b border-slate-200/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                   <div className="p-2 bg-rose-50 rounded-lg text-rose-500">
                     <Zap className="w-5 h-5" />
                   </div>
                   <div>
                     <h2 className="text-xl font-bold text-slate-800">文件访问审计</h2>
                     <p className="text-xs text-slate-500">
                       {analysisMode === 'correlated' ? '关联 "登录 -> 文件访问" 会话' : '显示所有文件访问事件 (包含未关联会话)'}
                     </p>
                   </div>
                </div>

                <div className="flex bg-slate-100 p-1 rounded-lg">
                  <button
                    onClick={() => {
                      setAnalysisMode('correlated');
                      runAttackAnalysis(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                      analysisMode === 'correlated' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    登录关联
                  </button>
                  <button
                    onClick={() => {
                      setAnalysisMode('direct');
                      runAttackAnalysis(true);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                      analysisMode === 'direct' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    直接访问
                  </button>
                </div>

                <button onClick={() => setShowAnalysis(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              
              <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-6">
                 {analysisResults.length > 0 ? (
                   analysisResults.map(session => (
                     <div key={session.session_id} className="bg-white/60 rounded-xl border border-white shadow-sm overflow-hidden">
                        {/* Session Header */}
                        <div className="p-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                           <div className="flex items-center gap-4">
                             <div className="flex items-center gap-2">
                               <User className="w-4 h-4 text-slate-400" />
                               <span className="font-bold text-slate-700 text-sm">{session.username}</span>
                             </div>
                             <div className="flex items-center gap-2">
                               <Monitor className="w-4 h-4 text-slate-400" />
                               <span className="font-mono text-slate-600 text-xs">{session.ip_address || "Local/Unknown"}</span>
                             </div>
                             <div className="flex items-center gap-2">
                               <Clock className="w-4 h-4 text-slate-400" />
                               <span className="text-slate-500 text-xs">{new Date(session.login_time).toLocaleString()}</span>
                             </div>
                           </div>
                           <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-2 py-1 rounded">
                             Session: {session.session_id}
                           </span>
                        </div>

                        {/* Accessed Files */}
                        <div className="p-2">
                           <table className="w-full text-xs">
                             <thead>
                               <tr className="text-left text-slate-400 border-b border-slate-100">
                                 <th className="px-4 py-2 font-medium w-40">Time</th>
                                 <th className="px-4 py-2 font-medium">Accessed File</th>
                                 <th className="px-4 py-2 font-medium w-24">Action</th>
                               </tr>
                             </thead>
                             <tbody>
                               {session.accessed_files.map((file, i) => (
                                 <tr key={i} className="hover:bg-cyan-50/30 transition-colors group">
                                   <td className="px-4 py-2 text-slate-500 font-mono whitespace-nowrap">
                                     {new Date(file.time).toLocaleTimeString()}
                                   </td>
                                   <td className="px-4 py-2 text-slate-700 font-medium break-all">
                                      <div className="flex items-center gap-2">
                                        <FileKey className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                        {file.file_name}
                                      </div>
                                   </td>
                                   <td className="px-4 py-2 text-slate-400">
                                     <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] border border-slate-200" title={file.access_mask}>
                                       {file.access_mask}
                                     </span>
                                   </td>
                                 </tr>
                               ))}
                             </tbody>
                           </table>
                        </div>
                     </div>
                   ))
                 ) : (
                   <div className="text-center py-12 text-slate-400">
                     <Shield className="w-12 h-12 mx-auto mb-3 opacity-20" />
                     <p>未发现符合 "登录后访问文件" 特征的会话。</p>
                   </div>
                 )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatRow({ label, value, icon, color = "text-slate-700" }: { label: string, value: number, icon: any, color?: string }) {
  return (
    <div className="flex items-center justify-between p-3 bg-white/50 rounded-xl border border-white/60 shadow-sm hover:bg-white hover:scale-[1.02] transition-all duration-200">
      <div className="flex items-center gap-3">
        <div className={`p-1.5 rounded-lg bg-white shadow-sm ${color} bg-opacity-10`}>
          {icon}
        </div>
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      <span className={`text-sm font-bold ${color} font-mono`}>{value.toLocaleString()}</span>
    </div>
  )
}

function EventDetails({ event, onClose }: { event: Event; onClose: () => void }) {
  const [activeTab, setActiveTab] = useState<'general' | 'xml'>('general');

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 50 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="h-[400px] w-full glass-panel rounded-3xl shadow-xl z-10 flex flex-col overflow-hidden border border-white/80 shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between p-6 border-b border-slate-200/60 bg-white/40">
        <div>
           <h2 className="text-lg font-bold text-slate-800">事件属性</h2>
           <p className="text-xs text-slate-500 font-mono mt-1">ID: {event.event_id}</p>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors cursor-pointer">
          <X className="w-5 h-5 text-slate-500" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex px-6 pt-4 gap-4 border-b border-slate-200/60 bg-white/20">
        <button 
           onClick={() => setActiveTab('general')}
           className={`pb-3 text-sm font-medium transition-colors relative ${activeTab === 'general' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-700'}`}
        >
           常规
           {activeTab === 'general' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500 rounded-t-full" />}
        </button>
        <button 
           onClick={() => setActiveTab('xml')}
           className={`pb-3 text-sm font-medium transition-colors relative ${activeTab === 'xml' ? 'text-cyan-600' : 'text-slate-500 hover:text-slate-700'}`}
        >
           XML 视图
           {activeTab === 'xml' && <motion.div layoutId="tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-500 rounded-t-full" />}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6 custom-scrollbar bg-white/30">
        {activeTab === 'general' ? (
          <div className="flex flex-col gap-6">
            <div className="p-4 bg-white/60 rounded-xl border border-white/60 shadow-sm">
               <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{event.description}</p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <DetailItem label="日志名称" value={event.provider} />
              <DetailItem label="来源" value={event.provider} />
              <DetailItem label="事件 ID" value={event.event_id.toString()} />
              <DetailItem label="级别" value={event.failure_status || "信息"} />
              <DetailItem label="用户" value={event.username || event.target_username || "N/A"} />
              <DetailItem label="记录时间" value={new Date(event.time_created).toLocaleString()} />
              <DetailItem label="任务类别" value="-" />
              <DetailItem label="关键字" value="-" />
              <DetailItem label="计算机" value={event.computer} />
            </div>

            {event.data && Object.keys(event.data).length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">事件数据</h3>
                <div className="bg-white/60 rounded-xl border border-white/60 overflow-hidden">
                   {Object.entries(event.data).map(([key, value], idx) => (
                     <div key={key} className={`flex text-xs ${idx !== Object.keys(event.data).length - 1 ? 'border-b border-slate-100' : ''}`}>
                       <div className="w-1/3 p-3 bg-slate-50/50 text-slate-500 font-medium border-r border-slate-100 break-words">{key}</div>
                       <div className="w-2/3 p-3 text-slate-700 font-mono break-all">{value}</div>
                     </div>
                   ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-900 rounded-xl p-4 overflow-auto shadow-inner border border-slate-800">
            <pre className="text-xs font-mono text-cyan-300 whitespace-pre-wrap leading-relaxed">
              {event.xml}
            </pre>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function DetailItem({ label, value }: { label: string, value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-400 mb-1">{label}</dt>
      <dd className="text-sm font-medium text-slate-700 truncate" title={value}>{value}</dd>
    </div>
  )
}

function HeaderCell({ 
  label, 
  field, 
  colSpan, 
  align = 'left',
  sortColumn, 
  sortDirection, 
  onSort,
  onFilter,
  disableSort = false
}: { 
  label: string, 
  field: string, 
  colSpan: number, 
  align?: 'left' | 'right',
  sortColumn: string | null, 
  sortDirection: 'asc' | 'desc', 
  onSort: (col: string) => void,
  onFilter: (field: string, value: string) => void,
  disableSort?: boolean
}) {
  const [showFilter, setShowFilter] = useState(false);
  const [filterValue, setFilterValue] = useState("");
  const [isExact, setIsExact] = useState(false);

  const handleFilterSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (filterValue.trim()) {
      const finalValue = isExact ? `=${filterValue.trim()}` : filterValue.trim();
      onFilter(field, finalValue);
      setFilterValue("");
      setIsExact(false);
      setShowFilter(false);
    }
  };

  return (
    <div className={`col-span-${colSpan} flex items-center gap-1 group relative ${align === 'right' ? 'justify-end' : ''}`}>
      <div 
         className={`flex items-center gap-1 cursor-pointer transition-colors ${sortColumn === field ? 'text-cyan-600' : 'hover:text-cyan-600'}`}
         onClick={() => !disableSort && onSort(field)}
      >
        {label}
        {!disableSort && sortColumn === field && (
           sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
        )}
      </div>

      <div className="relative">
         <button 
           onClick={(e) => { e.stopPropagation(); setShowFilter(!showFilter); }}
           className={`p-1 rounded hover:bg-slate-100 transition-colors ${showFilter ? 'text-cyan-600 bg-cyan-50' : 'text-slate-300 hover:text-cyan-600 opacity-0 group-hover:opacity-100'}`}
         >
           <Filter className="w-3 h-3" />
         </button>

         <AnimatePresence>
            {showFilter && (
              <motion.form 
                initial={{ opacity: 0, y: 5, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 5, scale: 0.95 }}
                onSubmit={handleFilterSubmit}
                className={`absolute top-full mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 p-3 z-50 ${align === 'right' ? 'right-0' : 'left-0'}`}
                onClick={(e) => e.stopPropagation()}
              >
                 <input 
                   autoFocus
                   type="text" 
                   placeholder={`Filter ${label}...`}
                   className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500/20 mb-2"
                   value={filterValue}
                   onChange={(e) => setFilterValue(e.target.value)}
                 />
                 
                 <div className="flex items-center gap-2 mb-3 px-1">
                    <input 
                      type="checkbox" 
                      id={`exact-${field}`}
                      checked={isExact}
                      onChange={(e) => setIsExact(e.target.checked)}
                      className="rounded border-slate-300 text-cyan-500 focus:ring-cyan-500/20 w-3.5 h-3.5"
                    />
                    <label htmlFor={`exact-${field}`} className="text-[10px] text-slate-500 cursor-pointer select-none">
                      完全匹配 (Exact Match)
                    </label>
                 </div>

                 <div className="flex justify-end gap-1">
                    <button 
                      type="button"
                      onClick={() => setShowFilter(false)}
                      className="px-2 py-1 text-[10px] font-medium text-slate-500 hover:bg-slate-50 rounded"
                    >
                      取消
                    </button>
                    <button 
                      type="submit"
                      className="px-2 py-1 text-[10px] font-medium text-white bg-cyan-500 hover:bg-cyan-600 rounded"
                    >
                      应用
                    </button>
                 </div>
              </motion.form>
            )}
         </AnimatePresence>
      </div>
    </div>
  )
}
