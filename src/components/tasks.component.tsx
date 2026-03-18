import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  CheckCircle2, 
  Circle,
  Calendar,
  Tag,
  Trash2
} from 'lucide-react';

interface Task {
  id: string;
  title: string;
  completed: boolean;
  category: string;
  dueDate?: string;
  priority: 'low' | 'medium' | 'high';
}

export const Tasks: React.FC = () => {
  const today = new Date();
  const fmtDate = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return d.toISOString().split('T')[0];
  };

  const [tasks, setTasks] = useState<Task[]>([
    { id: '1', title: 'Call the dentist', completed: false, category: 'Health', dueDate: fmtDate(2), priority: 'high' },
    { id: '2', title: 'Buy groceries', completed: true, category: 'Errands', priority: 'medium' },
    { id: '3', title: 'Pay electricity bill', completed: false, category: 'Finance', dueDate: fmtDate(4), priority: 'high' },
    { id: '4', title: 'Water the plants', completed: false, category: 'Home', priority: 'low' },
  ]);

  const [newTaskTitle, setNewTaskTitle] = useState('');

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    
    const newTask: Task = {
      id: Date.now().toString(),
      title: newTaskTitle,
      completed: false,
      category: 'General',
      priority: 'medium'
    };
    
    setTasks([newTask, ...tasks]);
    setNewTaskTitle('');
  };

  const toggleTask = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Tasks</h2>
          <p className="text-[#5A5A40]/60 mt-1">One step at a time. You've got this.</p>
        </div>
      </header>

      {/* Add Task Input */}
      <form onSubmit={addTask} className="relative group">
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder="What's on your mind? (e.g., 'Do laundry')"
          className="w-full bg-white border border-[#5A5A40]/10 rounded-3xl px-8 py-6 text-lg focus:outline-none focus:ring-2 focus:ring-[#5A5A40]/20 transition-all shadow-sm"
        />
        <button 
          type="submit"
          className="absolute right-4 top-1/2 -translate-y-1/2 bg-[#5A5A40] text-white p-3 rounded-2xl hover:scale-105 transition-transform"
        >
          <Plus size={24} />
        </button>
      </form>

      {/* Task List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-4">
          <div className="flex gap-4">
            <button className="text-sm font-medium text-[#5A5A40] border-b-2 border-[#5A5A40] pb-1">All Tasks</button>
            <button className="text-sm font-medium text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors pb-1">Today</button>
            <button className="text-sm font-medium text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors pb-1">Upcoming</button>
          </div>
          <div className="flex gap-2">
            <button className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors"><Search size={18} /></button>
            <button className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors"><Filter size={18} /></button>
          </div>
        </div>

        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {tasks.map((task) => (
              <motion.div
                key={task.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className={`
                  group flex items-center gap-4 p-5 rounded-3xl border transition-all
                  ${task.completed 
                    ? 'bg-[#f5f5f0]/50 border-transparent opacity-60' 
                    : 'bg-white border-[#5A5A40]/10 hover:border-[#5A5A40]/30 shadow-sm'}
                `}
              >
                <button 
                  onClick={() => toggleTask(task.id)}
                  className={`transition-colors ${task.completed ? 'text-emerald-600' : 'text-[#5A5A40]/30 hover:text-[#5A5A40]'}`}
                >
                  {task.completed ? <CheckCircle2 size={24} /> : <Circle size={24} />}
                </button>
                
                <div className="flex-1 min-w-0">
                  <h4 className={`font-medium truncate ${task.completed ? 'line-through text-[#5A5A40]/50' : 'text-[#5A5A40]'}`}>
                    {task.title}
                  </h4>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold text-[#5A5A40]/40">
                      <Tag size={10} />
                      {task.category}
                    </span>
                    {task.dueDate && (
                      <span className="flex items-center gap-1 text-[10px] uppercase tracking-widest font-bold text-amber-600/70">
                        <Calendar size={10} />
                        {task.dueDate}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={() => deleteTask(task.id)}
                    className="p-2 text-red-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                  <button className="p-2 text-[#5A5A40]/40 hover:text-[#5A5A40] transition-colors">
                    <MoreVertical size={18} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
