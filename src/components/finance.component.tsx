import React from 'react';
import { motion } from 'motion/react';
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  Calendar, 
  AlertCircle,
  Plus,
  ArrowUpRight,
  CreditCard
} from 'lucide-react';

export const Finance: React.FC = () => {
  const subscriptions = [
    { name: 'Netflix', amount: 15.99, date: '24th', category: 'Entertainment' },
    { name: 'Spotify', amount: 9.99, date: '12th', category: 'Music' },
    { name: 'Gym', amount: 45.00, date: '1st', category: 'Health' },
    { name: 'Cloud Storage', amount: 2.99, date: '5th', category: 'Tech' },
  ];

  const bills = [
    { name: 'Rent', amount: 1200, status: 'Paid', due: 'Mar 1' },
    { name: 'Electricity', amount: 85.40, status: 'Due', due: 'Mar 15' },
    { name: 'Internet', amount: 60.00, status: 'Due', due: 'Mar 10' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-4xl font-bold text-[#5A5A40]">Finance</h2>
          <p className="text-[#5A5A40]/60 mt-1">Keep track of where your energy (and money) goes.</p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Add Transaction
        </button>
      </header>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="glass-card p-8 bg-[#5A5A40] text-white">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-widest opacity-70">Total Balance</span>
            <Wallet size={20} className="opacity-70" />
          </div>
          <h3 className="text-4xl font-bold">$4,250.00</h3>
          <div className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-300">
            <TrendingUp size={14} />
            <span>+12% from last month</span>
          </div>
        </div>

        <div className="glass-card p-8">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]/40">Monthly Spend</span>
            <TrendingDown size={20} className="text-red-400" />
          </div>
          <h3 className="text-4xl font-bold text-[#5A5A40]">$1,840.20</h3>
          <div className="mt-4 w-full bg-[#f5f5f0] h-2 rounded-full overflow-hidden">
            <div className="bg-[#5A5A40] h-full w-[65%]" />
          </div>
          <p className="mt-2 text-[10px] text-[#5A5A40]/40 uppercase tracking-widest font-bold">65% of budget used</p>
        </div>

        <div className="glass-card p-8 hidden lg:block">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-widest text-[#5A5A40]/40">Next Big Bill</span>
            <Calendar size={20} className="text-amber-500" />
          </div>
          <h3 className="text-4xl font-bold text-[#5A5A40]">Rent</h3>
          <p className="mt-2 text-sm text-[#5A5A40]/60">$1,200 due in 10 days</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Bills Section */}
        <section className="glass-card p-8">
          <h3 className="font-serif text-2xl font-bold text-[#5A5A40] mb-6">Upcoming Bills</h3>
          <div className="space-y-4">
            {bills.map((bill, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-2xl hover:bg-[#f5f5f0] transition-colors">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${bill.status === 'Paid' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                    <AlertCircle size={20} />
                  </div>
                  <div>
                    <h4 className="font-medium text-[#5A5A40]">{bill.name}</h4>
                    <span className="text-xs text-[#5A5A40]/40 uppercase tracking-widest font-bold">Due {bill.due}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-[#5A5A40]">${bill.amount.toFixed(2)}</div>
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${bill.status === 'Paid' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {bill.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Subscriptions Section */}
        <section className="glass-card p-8">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-serif text-2xl font-bold text-[#5A5A40]">Subscriptions</h3>
            <button className="text-xs font-bold text-[#5A5A40]/40 uppercase tracking-widest hover:text-[#5A5A40] transition-colors">Manage All</button>
          </div>
          <div className="space-y-4">
            {subscriptions.map((sub, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-2xl border border-[#5A5A40]/5">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#f5f5f0] flex items-center justify-center text-[#5A5A40]">
                    <CreditCard size={18} />
                  </div>
                  <div>
                    <h4 className="font-medium text-[#5A5A40]">{sub.name}</h4>
                    <span className="text-xs text-[#5A5A40]/40 uppercase tracking-widest font-bold">{sub.category}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-[#5A5A40]">${sub.amount.toFixed(2)}</div>
                  <span className="text-[10px] text-[#5A5A40]/40 uppercase tracking-widest font-bold">Monthly • {sub.date}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
