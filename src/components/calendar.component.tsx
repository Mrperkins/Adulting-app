import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus,
  Clock,
  MapPin,
  Users
} from 'lucide-react';

export const Calendar: React.FC = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
  
  const monthName = currentDate.toLocaleString('default', { month: 'long' });
  const year = currentDate.getFullYear();

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const padding = Array.from({ length: firstDayOfMonth }, (_, i) => i);

  const events = [
    { day: 15, title: 'Dentist Appointment', time: '10:00 AM', color: 'bg-emerald-100 text-emerald-700' },
    { day: 22, title: 'Rent Due', time: 'All Day', color: 'bg-amber-100 text-amber-700' },
    { day: 10, title: 'Project Deadline', time: '05:00 PM', color: 'bg-blue-100 text-blue-700' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Calendar</h2>
          <p className="text-[#5A5A40]/60 mt-1">Visualize your time. Breathe through the busy days.</p>
        </div>
        <div className="flex items-center gap-4 bg-white p-2 rounded-2xl border border-[#5A5A40]/10 shadow-sm">
          <button
            onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
            className="p-2 hover:bg-[#f5f5f0] rounded-xl transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="font-serif text-xl font-bold text-[#5A5A40] min-w-[140px] text-center">
            {monthName} {year}
          </span>
          <button
            onClick={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
            className="p-2 hover:bg-[#f5f5f0] rounded-xl transition-colors"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Calendar Grid */}
        <div className="lg:col-span-2 glass-card p-8">
          <div className="grid grid-cols-7 mb-4">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="text-center text-[10px] font-bold uppercase tracking-widest text-[#5A5A40]/40 py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {padding.map(p => <div key={`p-${p}`} className="aspect-square" />)}
            {days.map(d => {
              const dayEvents = events.filter(e => e.day === d);
              const isToday = d === new Date().getDate() && currentDate.getMonth() === new Date().getMonth();
              
              return (
                <div 
                  key={d} 
                  className={`
                    aspect-square p-2 rounded-2xl border border-[#5A5A40]/5 transition-all cursor-pointer hover:border-[#5A5A40]/20
                    ${isToday ? 'bg-[#5A5A40] text-white' : 'bg-white text-[#5A5A40]'}
                  `}
                >
                  <span className="text-sm font-bold">{d}</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {dayEvents.map((e, i) => (
                      <div key={i} className={`w-1.5 h-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-[#5A5A40]/30'}`} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Event Details */}
        <div className="space-y-6">
          <div className="glass-card p-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-serif text-2xl font-bold text-[#5A5A40]">Upcoming</h3>
              <button className="p-2 bg-[#5A5A40] text-white rounded-xl hover:scale-105 transition-transform">
                <Plus size={18} />
              </button>
            </div>
            <div className="space-y-4">
              {events.map((event, i) => (
                <motion.div 
                  key={i}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className={`p-4 rounded-2xl ${event.color} border border-black/5`}
                >
                  <h4 className="font-bold text-sm">{event.title}</h4>
                  <div className="flex items-center gap-3 mt-2 opacity-70">
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest">
                      <Clock size={10} />
                      {event.time}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest">
                      <MapPin size={10} />
                      Remote
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="p-8 rounded-[2.5rem] bg-[#f5f5f0] border border-[#5A5A40]/10">
            <h4 className="font-serif text-xl font-bold text-[#5A5A40] mb-2">Time Blocking</h4>
            <p className="text-[#5A5A40]/60 text-xs leading-relaxed">
              Try blocking out time for "Nothing". It's just as important as your meetings.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
