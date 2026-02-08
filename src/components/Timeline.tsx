import { useMemo } from 'react';
import { motion } from 'framer-motion';

interface TimelineData {
  time: string;
  count: number;
}

interface TimelineProps {
  data: TimelineData[];
  onSelectTime: (time: string) => void;
}

export function Timeline({ data, onSelectTime }: TimelineProps) {
  const maxCount = useMemo(() => Math.max(...data.map(d => d.count), 1), [data]);

  if (data.length === 0) return null;

  return (
    <div className="h-24 w-full flex items-end gap-[1px] pt-4 pb-2 px-1 relative group">
      {data.map((item, i) => {
        const heightPercent = (item.count / maxCount) * 100;
        return (
          <motion.div
            key={item.time}
            initial={{ height: 0 }}
            animate={{ height: `${heightPercent}%` }}
            transition={{ duration: 0.5, delay: i * 0.005 }}
            className="flex-1 bg-cyan-200/50 hover:bg-cyan-500 cursor-pointer rounded-t-sm relative group/bar min-w-[2px]"
            onClick={() => onSelectTime(item.time)}
            title={`${item.time}: ${item.count} events`}
          >
            {/* Tooltip */}
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover/bar:block z-50">
               <div className="bg-slate-800 text-white text-[10px] px-2 py-1 rounded whitespace-nowrap">
                 {item.time} ({item.count})
               </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
