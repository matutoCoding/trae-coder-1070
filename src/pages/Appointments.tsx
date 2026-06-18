import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, CalendarDays } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Appointment, AppointmentStatus } from '@/lib/types';

const statusTabs: { label: string; value: AppointmentStatus | 'all' }[] = [
  { label: '全部', value: 'all' },
  { label: '待审批', value: 'pending_approval' },
  { label: '已批准', value: 'approved' },
  { label: '已否决', value: 'rejected' },
  { label: '执行中', value: 'executing' },
  { label: '已完成', value: 'completed' },
];

const statusBadge: Record<AppointmentStatus, { label: string; cls: string }> = {
  pending_approval: { label: '待审批', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: '已批准', cls: 'bg-green-100 text-green-700' },
  rejected: { label: '已否决', cls: 'bg-red-100 text-red-700' },
  pre_surgery: { label: '术前评估', cls: 'bg-blue-100 text-blue-700' },
  executing: { label: '执行中', cls: 'bg-purple-100 text-purple-700' },
  completed: { label: '已完成', cls: 'bg-slate-100 text-slate-700' },
  cancelled: { label: '已取消', cls: 'bg-slate-100 text-slate-500' },
};

function SkeletonCard() {
  return (
    <div className="bg-white rounded-xl shadow-sm p-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-slate-200 rounded w-24" />
          <div className="h-3 bg-slate-200 rounded w-32" />
          <div className="h-3 bg-slate-200 rounded w-20" />
        </div>
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-slate-200 rounded w-16" />
          <div className="h-3 bg-slate-200 rounded w-28" />
        </div>
        <div className="h-6 bg-slate-200 rounded w-16" />
      </div>
    </div>
  );
}

export default function Appointments() {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AppointmentStatus | 'all'>('all');
  const [searchDate, setSearchDate] = useState('');

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (activeTab !== 'all') params.set('status', activeTab);
    if (searchDate) params.set('date', searchDate);
    api.get<Appointment[]>(`/appointments?${params.toString()}`)
      .then(setAppointments)
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, [activeTab, searchDate]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl">预约管理</h1>
        <button
          onClick={() => navigate('/appointments/create')}
          className="flex items-center gap-2 bg-primary-700 text-white px-4 py-2 rounded-lg hover:bg-primary-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          新建预约
        </button>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex gap-1">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={cn(
                'px-4 py-2 rounded-lg text-sm transition-colors',
                activeTab === tab.value
                  ? 'bg-primary-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative ml-auto">
          <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="date"
            value={searchDate}
            onChange={(e) => setSearchDate(e.target.value)}
            className="pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : appointments.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-lg">暂无预约记录</p>
            <p className="text-sm mt-1">当前筛选条件下没有找到预约</p>
          </div>
        ) : (
          appointments.map((apt) => (
            <div
              key={apt.id}
              onClick={() => navigate(`/appointments/${apt.id}`)}
              className="bg-white rounded-xl shadow-sm p-5 hover:shadow-md transition cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-800">
                    {apt.date} {apt.startTime} - {apt.endTime}
                  </p>
                  <p className="text-sm text-slate-600 mt-1">{apt.customerName}</p>
                  <p className="text-sm text-slate-500">{apt.projectName}</p>
                </div>

                <div className="flex-1 min-w-0 text-center">
                  {apt.roomName ? (
                    <p className="text-sm font-medium text-slate-700">{apt.roomName}</p>
                  ) : (
                    <p className="text-sm text-amber-600">待分配</p>
                  )}
                  {apt.allocationReason && (
                    <p className="text-xs text-slate-500 mt-1 truncate">{apt.allocationReason}</p>
                  )}
                </div>

                <div className="shrink-0">
                  <span
                    className={cn(
                      'inline-block px-3 py-1 rounded-full text-xs font-medium',
                      statusBadge[apt.status].cls
                    )}
                  >
                    {statusBadge[apt.status].label}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
