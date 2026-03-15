import React from 'react';
import { motion } from 'motion/react';
import { 
  Sun, 
  Moon, 
  Coffee, 
  Book, 
  Activity,
  Play,
  Clock,
  ChevronRight
} from 'lucide-react';

export const Routines: React.FC = () => {
  const routines = [
    { 
      id: 'morning', 
      title: 'Morning Clarity', 
      icon: Sun, 
      time: '15-30 min', 
      steps: 5, 
      color: 'bg-amber-50 text-amber-700',
      description: 'Start your day with intention, not reaction.'
    },
    { 
      id: 'evening', 
      title: 'Evening Wind-down', 
      icon: Moon, 
      time: '20 min', 
      steps: 4, 
      color: 'bg-indigo-50 text-indigo-700',
      description: 'Prepare your mind and space for restful sleep.'
    },
    { 
      id: 'work', 
      title: 'Work Startup', 
      icon: Coffee, 
      time: '10 min', 
      steps: 3, 
      color: 'bg-emerald-50 text-emerald-700',
      description: 'Transition into focus mode smoothly.'
    },
  ];

  return (
    <div className="space-y-8">
      <header>
        <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Routines</h2>
        <p className="text-[#5A5A40]/60 mt-1">Consistency is the key to reducing decision fatigue.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {routines.map((routine, i) => (
          <motion.div
            key={routine.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="glass-card p-8 group hover:shadow-lg transition-all cursor-pointer"
          >
            <div className="flex items-start justify-between mb-6">
              <div className={`p-4 rounded-2xl ${routine.color}`}>
                <routine.icon size={28} />
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-[#5A5A40]/40 uppercase tracking-widest">
                <Clock size={14} />
                {routine.time}
              </div>
            </div>

            <h3 className="font-serif text-2xl font-bold text-[#5A5A40] mb-2">{routine.title}</h3>
            <p className="text-[#5A5A40]/60 text-sm mb-6 leading-relaxed">{routine.description}</p>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#5A5A40]/40 uppercase tracking-widest">
                {routine.steps} Steps
              </span>
              <button className="flex items-center gap-2 text-[#5A5A40] font-semibold group-hover:translate-x-1 transition-transform">
                Start Routine
                <Play size={16} fill="currentColor" />
              </button>
            </div>
          </motion.div>
        ))}

        {/* Custom Routine Placeholder */}
        <div className="border-2 border-dashed border-[#5A5A40]/10 rounded-3xl p-8 flex flex-col items-center justify-center text-center group hover:border-[#5A5A40]/30 transition-colors cursor-pointer">
          <div className="w-16 h-16 rounded-full bg-[#f5f5f0] flex items-center justify-center text-[#5A5A40]/30 group-hover:text-[#5A5A40] transition-colors mb-4">
            <Activity size={32} />
          </div>
          <h3 className="font-serif text-xl font-bold text-[#5A5A40]/40 group-hover:text-[#5A5A40] transition-colors">Create Custom Routine</h3>
          <p className="text-[#5A5A40]/30 text-sm mt-1">Design a flow that works for you.</p>
        </div>
      </div>

      {/* Routine Tips */}
      <section className="bg-[#5A5A40] text-white p-10 rounded-[2.5rem] relative overflow-hidden">
        <div className="relative z-10 max-w-lg">
          <h3 className="font-serif text-3xl font-bold mb-4">The "2-Minute Rule"</h3>
          <p className="text-white/80 leading-relaxed mb-6">
            If a task takes less than two minutes, do it now. If a routine feels too big, start with just the first two minutes of it.
          </p>
          <button className="bg-white text-[#5A5A40] px-6 py-3 rounded-full font-bold text-sm hover:bg-[#f5f5f0] transition-colors">
            Learn More About Habit Stacking
          </button>
        </div>
        <div className="absolute top-0 right-0 p-12 opacity-10">
          <Book size={200} />
        </div>
      </section>
    </div>
  );
};
