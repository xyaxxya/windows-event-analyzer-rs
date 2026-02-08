import { useState } from 'react';
import { Search, Plus, X, Sliders } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface SearchFilter {
  id: string;
  field: string;
  value: string;
}

interface SearchBuilderProps {
  filters: SearchFilter[];
  onAddFilter: (field: string, value: string) => void;
  onRemoveFilter: (id: string) => void;
  onApply: () => void;
}

export function SearchBuilder({ filters, onAddFilter, onRemoveFilter, onApply }: SearchBuilderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeField, setActiveField] = useState('id');
  const [inputValue, setInputValue] = useState('');
  const [isExact, setIsExact] = useState(false);

  const handleAdd = () => {
    if (inputValue.trim()) {
      const finalValue = isExact ? `=${inputValue.trim()}` : inputValue.trim();
      onAddFilter(activeField, finalValue);
      setInputValue('');
      setIsExact(false);
    }
  };

  const fields = [
    { id: 'id', label: '事件 ID' },
    { id: 'data', label: '事件数据' },
    { id: 'user', label: '用户' },
    { id: 'ip', label: 'IP 地址' },
    { id: 'computer', label: '计算机' },
    { id: 'level', label: '级别' },
    { id: 'provider', label: '来源' },
    { id: 'description', label: '描述' },
  ];

  return (
    <div className="flex flex-col gap-2">
       <div className="flex items-center justify-between">
         <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider ml-1">高级搜索</label>
         <button 
           onClick={() => setIsOpen(!isOpen)}
           className={`p-1 rounded-lg transition-colors ${isOpen ? 'bg-cyan-100 text-cyan-600' : 'hover:bg-slate-100 text-slate-400'}`}
         >
           <Sliders className="w-4 h-4" />
         </button>
       </div>

       <AnimatePresence>
         {isOpen && (
           <motion.div
             initial={{ height: 0, opacity: 0 }}
             animate={{ height: 'auto', opacity: 1 }}
             exit={{ height: 0, opacity: 0 }}
             className="overflow-hidden"
           >
             <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex flex-col gap-3">
               <div className="flex flex-wrap gap-2">
                 {fields.map(f => (
                   <button
                     key={f.id}
                     onClick={() => setActiveField(f.id)}
                     className={`px-2 py-1 text-xs rounded-md transition-all ${
                       activeField === f.id 
                       ? 'bg-white text-cyan-600 shadow-sm ring-1 ring-cyan-100' 
                       : 'text-slate-500 hover:bg-slate-200/50'
                     }`}
                   >
                     {f.label}
                   </button>
                 ))}
               </div>

               <div className="relative">
                 <input
                   type="text"
                   className="w-full bg-white border border-slate-200 rounded-lg pl-3 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                   placeholder={`输入 ${fields.find(f => f.id === activeField)?.label}...`}
                   value={inputValue}
                   onChange={(e) => setInputValue(e.target.value)}
                   onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                 />
                 <button 
                   onClick={handleAdd}
                   className="absolute right-1 top-1 p-1 bg-cyan-50 hover:bg-cyan-100 text-cyan-600 rounded-md transition-colors"
                 >
                   <Plus className="w-4 h-4" />
                 </button>
               </div>
               
               <div className="flex items-center gap-2 px-1">
                 <input 
                   type="checkbox" 
                   id="exact-match-builder"
                   checked={isExact}
                   onChange={(e) => setIsExact(e.target.checked)}
                   className="rounded border-slate-300 text-cyan-500 focus:ring-cyan-500/20 w-3.5 h-3.5"
                 />
                 <label htmlFor="exact-match-builder" className="text-xs text-slate-500 cursor-pointer select-none">
                   完全匹配 (Exact Match)
                 </label>
               </div>
             </div>
           </motion.div>
         )}
       </AnimatePresence>

       {/* Active Filters */}
       {filters.length > 0 && (
         <div className="flex flex-wrap gap-2 mt-1">
           {filters.map(filter => (
             <span key={filter.id} className="inline-flex items-center gap-1 px-2 py-1 bg-cyan-50 text-cyan-700 rounded-md text-xs font-medium border border-cyan-100 animate-in fade-in zoom-in duration-200">
               <span className="opacity-60 uppercase text-[10px]">{filter.field}:</span>
               {filter.value}
               <button onClick={() => onRemoveFilter(filter.id)} className="ml-1 hover:text-rose-500">
                 <X className="w-3 h-3" />
               </button>
             </span>
           ))}
         </div>
       )}
        
       {/* Apply Button */}
       <button
         onClick={onApply}
         className="w-full mt-2 bg-cyan-500 hover:bg-cyan-600 text-white font-medium py-2 rounded-xl text-sm transition-colors flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-[0.98]"
       >
         <Search className="w-4 h-4" />
         应用过滤
       </button>
    </div>
  );
}
