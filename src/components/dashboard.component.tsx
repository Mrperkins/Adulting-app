import React from 'react';
import { motion } from 'motion/react';
import { 
  Sun, 
  Cloud, 
  Coffee, 
  Calendar as CalendarIcon, 
  Clock,
  ArrowRight,
  Plus
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const today = new Date();
  const dateString = today.toLocaleDateString('en-US', { 
    weekday: 'long', 
    month: 'long', 
    day: 'numeric' 
  });

  const stats = [
    { label: 'Tasks Done', value: '4/12', color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Focus Time', value: '45m', color: 'bg-amber-50 text-amber-700' },
    { label: 'Water', value: '3/8', color: 'bg-blue-50 text-blue-700' },
  ];

  const upcoming = [
    { time: '10:00 AM', title: 'Call with Landlord', type: 'Admin' },
    { time: '12:30 PM', title: 'Lunch & Hydrate', type: 'Self-care' },
    { time: '02:00 PM', title: 'Finish Project Draft', type: 'Work' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Good morning, Human.</h2>
          <p className="text-[#5A5A40]/60 mt-1 flex items-center gap-2">
            <CalendarIcon size={16} />
            {dateString}
          </p>
        </div>
        <div className="flex gap-3">
          <button className="btn-secondary flex items-center gap-2">
            <Plus size={18} />
            Quick Task
          </button>
          <button className="btn-primary flex items-center gap-2">
            <Coffee size={18} />
            Start Routine
          </button>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat, i) => (
          <motion.div 
            key={stat.label}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.1 }}
            className={`p-6 rounded-3xl ${stat.color} flex flex-col justify-between h-32`}
          >
            <span className="text-sm font-medium uppercase tracking-wider opacity-80">{stat.label}</span>
            <span className="text-3xl font-bold">{stat.value}</span>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Upcoming Section */}
        <section className="glass-card p-8">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-serif text-2xl font-semibold text-[#5A5A40]">Today's Flow</h3>
            <button className="text-[#5A5A40]/60 hover:text-[#5A5A40] transition-colors">
              <ArrowRight size={20} />
            </button>
          </div>
          <div className="space-y-4">
            {upcoming.map((item, i) => (
              <div key={i} className="flex items-center gap-4 p-4 rounded-2xl hover:bg-[#f5f5f0] transition-colors group">
                <div className="w-20 text-sm font-mono text-[#5A5A40]/50">{item.time}</div>
                <div className="flex-1">
                  <h4 className="font-medium text-[#5A5A40]">{item.title}</h4>
                  <span className="text-xs text-[#5A5A40]/40 uppercase tracking-widest">{item.type}</span>
                </div>
                <div className="w-2 h-2 rounded-full bg-[#5A5A40]/20 group-hover:bg-[#5A5A40] transition-colors" />
              </div>
            ))}
          </div>
        </section>

        {/* Mood/Energy Section */}
        <section className="glass-card p-8 flex flex-col justify-between">
          <div>
            <h3 className="font-serif text-2xl font-semibold text-[#5A5A40] mb-2">How's your energy?</h3>
            <p className="text-[#5A5A40]/60 text-sm mb-6">Checking in helps you plan your tasks realistically.</p>
            
            <div className="flex justify-between gap-2">
              {['Low', 'Steady', 'High', 'Chaotic'].map((mood) => (
                <button 
                  key={mood}
                  className="flex-1 py-4 rounded-2xl border border-[#5A5A40]/10 hover:border-[#5A5A40] hover:bg-[#f5f5f0] transition-all text-sm font-medium text-[#5A5A40]"
                >
                  {mood}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 p-4 bg-[#5A5A40]/5 rounded-2xl border border-[#5A5A40]/10 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center text-[#5A5A40]">
              <Sun size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-[#5A5A40]">Gentle Reminder</p>
              <p className="text-xs text-[#5A5A40]/60">You've been working for 2 hours. Maybe a stretch?</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
