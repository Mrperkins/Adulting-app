import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, 
  CheckSquare, 
  Repeat, 
  Wallet, 
  Utensils, 
  Timer, 
  Brain, 
  HelpCircle,
  Menu,
  X,
  BookOpen,
  Lock,
  Scan,
  Compass,
  Calendar as CalendarIcon
} from 'lucide-react';
import { Dashboard } from './dashboard.component';
import { Tasks } from './tasks.component';
import { Routines } from './routines.component';
import { Finance } from './finance.component';
import { Meals } from './meals.component';
import { FocusMode } from './focus-mode.component';
import { BrainDump } from './brain-dump.component';
import { Unstuck } from './unstuck.component';
import { LifePackLibrary } from './life-pack-library.component';
import { ApplianceScanner } from './appliance-scanner.component';
import { Vault } from './vault.component';
import { Curiosities } from './curiosities.component';
import { Calendar } from './calendar.component';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
    { id: 'routines', label: 'Routines', icon: Repeat },
    { id: 'finance', label: 'Finance', icon: Wallet },
    { id: 'meals', label: 'Meals', icon: Utensils },
    { id: 'library', label: 'Life Packs', icon: BookOpen },
    { id: 'vault', label: 'The Vault', icon: Lock },
    { id: 'scanner', label: 'Appliance Scan', icon: Scan },
    { id: 'focus', label: 'Focus', icon: Timer },
    { id: 'braindump', label: 'Brain Dump', icon: Brain },
    { id: 'curiosities', label: 'Curiosities', icon: Compass },
    { id: 'unstuck', label: 'Get Unstuck', icon: HelpCircle },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return <Dashboard />;
      case 'tasks': return <Tasks />;
      case 'calendar': return <Calendar />;
      case 'routines': return <Routines />;
      case 'finance': return <Finance />;
      case 'meals': return <Meals />;
      case 'library': return <LifePackLibrary />;
      case 'vault': return <Vault />;
      case 'scanner': return <ApplianceScanner />;
      case 'focus': return <FocusMode />;
      case 'braindump': return <BrainDump />;
      case 'curiosities': return <Curiosities />;
      case 'unstuck': return <Unstuck />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Mobile Header */}
      <header className="md:hidden bg-white border-b border-[#5A5A40]/10 p-4 flex justify-between items-center sticky top-0 z-50">
        <h1 className="font-serif text-xl font-semibold text-[#5A5A40]">Adulting Companion</h1>
        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2">
          {isSidebarOpen ? <X /> : <Menu />}
        </button>
      </header>

      {/* Sidebar */}
      <aside className={`
        fixed inset-0 z-40 bg-white md:relative md:translate-x-0 transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        w-64 border-r border-[#5A5A40]/10 flex flex-col
      `}>
        <div className="p-8 hidden md:block">
          <h1 className="font-serif text-2xl font-bold text-[#5A5A40] leading-tight">
            Adulting<br />Companion
          </h1>
          <p className="text-xs text-[#5A5A40]/60 mt-2 uppercase tracking-widest font-medium">Supportive Organizer</p>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setIsSidebarOpen(false);
              }}
              className={`
                w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all
                ${activeTab === item.id 
                  ? 'bg-[#5A5A40] text-white shadow-lg shadow-[#5A5A40]/20' 
                  : 'text-[#5A5A40]/70 hover:bg-[#f5f5f0] hover:text-[#5A5A40]'}
              `}
            >
              <item.icon size={20} />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-[#5A5A40]/10">
          <div className="bg-[#f5f5f0] p-4 rounded-2xl">
            <p className="text-xs font-medium text-[#5A5A40]/60 uppercase tracking-wider mb-1">Daily Wisdom</p>
            <p className="text-sm italic font-serif text-[#5A5A40]">"You don't have to be perfect to be productive."</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-[#fdfcfb] p-4 md:p-8 lg:p-12">
        <div className="max-w-5xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {renderContent()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
