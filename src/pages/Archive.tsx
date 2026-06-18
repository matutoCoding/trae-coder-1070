import { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import type { Appointment, Execution } from '@/lib/types';
import { Download, Search, ChevronDown, ChevronUp, Calendar, BarChart3, Clock, DoorOpen } from 'lucide-react';

const PAGE_SIZE = 10;

export default function Archive() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState('');
  const [searchName, setSearchName] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [apptsRes, execsRes] = await Promise.all([
          api.get<Appointment[]>('/appointments?status=completed'),
          api.get<Execution[]>('/executions'),
        ]);
        setAppointments(apptsRes);
        setExecutions(execsRes);
      } catch {
        setAppointments([]);
        setExecutions([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const categories = useMemo(() => {
    const cats = new Set(appointments.map((a) => a.projectName));
    return Array.from(cats);
  }, [appointments]);

  const filtered = useMemo(() => {
    let result = appointments;

    if (startDate) {
      result = result.filter((a) => a.date >= startDate);
    }
    if (endDate) {
      result = result.filter((a) => a.date <= endDate);
    }
    if (category) {
      result = result.filter((a) => a.projectName === category);
    }
    if (searchName.trim()) {
      const q = searchName.trim().toLowerCase();
      result = result.filter((a) => a.customerName.toLowerCase().includes(q));
    }

    return result.sort((a, b) => b.date.localeCompare(a.date));
  }, [appointments, startDate, endDate, category, searchName]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const getExecution = (appointmentId: number) => executions.find((e) => e.appointmentId === appointmentId);

  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const thisMonth = filtered.filter((a) => a.date >= monthStart);
    const total = thisMonth.length;

    let totalDurationMin = 0;
    let durationCount = 0;
    thisMonth.forEach((a) => {
      const exec = getExecution(a.id);
      if (exec?.startedAt && exec?.completedAt) {
        const diff = new Date(exec.completedAt).getTime() - new Date(exec.startedAt).getTime();
        totalDurationMin += diff / 60000;
        durationCount++;
      }
    });
    const avgDuration = durationCount > 0 ? Math.round(totalDurationMin / durationCount) : 0;

    const roomSet = new Set(thisMonth.filter((a) => a.roomName).map((a) => a.roomName));
    const roomUtilization = total > 0 ? Math.round((roomSet.size / Math.max(total, 1)) * 100) : 0;

    return { total, avgDuration, roomUtilization: Math.min(roomUtilization, 100) };
  }, [filtered, executions]);

  const formatDuration = (startedAt: string | null, completedAt: string | null) => {
    if (!startedAt || !completedAt) return '-';
    const diff = new Date(completedAt).getTime() - new Date(startedAt).getTime();
    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    if (hours > 0) return `${hours}小时${minutes}分钟`;
    return `${minutes}分钟`;
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="font-serif text-2xl">执行归档</h1>
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl shadow-sm p-5 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-20 mb-2" />
              <div className="h-6 bg-slate-200 rounded w-16" />
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl shadow-sm p-5 space-y-3 animate-pulse">
          <div className="h-10 bg-slate-200 rounded" />
          <div className="h-10 bg-slate-200 rounded" />
          <div className="h-10 bg-slate-200 rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl">执行归档</h1>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary-100 rounded-lg">
              <BarChart3 className="w-5 h-5 text-primary-700" />
            </div>
            <div>
              <div className="text-sm text-slate-500">本月完成</div>
              <div className="text-2xl font-semibold text-slate-800">{stats.total}</div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-accent-400/20 rounded-lg">
              <Clock className="w-5 h-5 text-accent-600" />
            </div>
            <div>
              <div className="text-sm text-slate-500">平均时长</div>
              <div className="text-2xl font-semibold text-slate-800">{stats.avgDuration}<span className="text-sm font-normal text-slate-500 ml-1">分钟</span></div>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm p-5">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <DoorOpen className="w-5 h-5 text-green-700" />
            </div>
            <div>
              <div className="text-sm text-slate-500">操作室利用率</div>
              <div className="text-2xl font-semibold text-slate-800">{stats.roomUtilization}<span className="text-sm font-normal text-slate-500 ml-1">%</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <span className="text-slate-400">至</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <select
            value={category}
            onChange={(e) => { setCategory(e.target.value); setPage(1); }}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="">全部项目</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchName}
              onChange={(e) => { setSearchName(e.target.value); setPage(1); }}
              placeholder="搜索顾客姓名"
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 w-full"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-1.5 bg-primary-700 text-white text-sm rounded-lg hover:bg-primary-800 transition-colors">
            <Download className="w-4 h-4" />
            导出
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-400">暂无已完成的归档记录</div>
      ) : (
        <>
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">日期</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">顾客</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">项目</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">操作室</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">开始时间</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">完成时间</th>
                  <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">执行备注</th>
                  <th className="text-center px-4 py-3 text-sm font-medium text-slate-600 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {paged.map((apt, idx) => {
                  const exec = getExecution(apt.id);
                  const isExpanded = expandedId === apt.id;

                  return (
                    <>
                      <tr
                        key={apt.id}
                        onClick={() => setExpandedId(isExpanded ? null : apt.id)}
                        className={`hover:bg-slate-50 border-b border-slate-100 cursor-pointer transition-colors ${
                          idx % 2 === 1 ? 'bg-slate-50/50' : ''
                        }`}
                      >
                        <td className="px-4 py-3 text-sm text-slate-700">{apt.date}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{apt.customerName}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{apt.projectName}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{apt.roomName || '-'}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{exec?.startedAt ? new Date(exec.startedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{exec?.completedAt ? new Date(exec.completedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                        <td className="px-4 py-3 text-sm text-slate-700 max-w-[200px] truncate">{exec?.notes || '-'}</td>
                        <td className="px-4 py-3 text-center">
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400 inline" /> : <ChevronDown className="w-4 h-4 text-slate-400 inline" />}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${apt.id}-detail`} className="bg-slate-50/80 border-b border-slate-100">
                          <td colSpan={8} className="px-6 py-4">
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <span className="text-slate-500">执行时长：</span>
                                <span className="text-slate-700">{formatDuration(exec?.startedAt ?? null, exec?.completedAt ?? null)}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">医师签字：</span>
                                <span className="text-slate-700">{exec?.doctorSignature || '-'}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500">术前评估：</span>
                                <span className="text-slate-700">{exec?.preSurgeryAssessment || '-'}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500">执行备注：</span>
                                <span className="text-slate-700">{exec?.notes || '-'}</span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-500">
              共 {filtered.length} 条记录，第 {currentPage}/{totalPages} 页
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                上一页
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
