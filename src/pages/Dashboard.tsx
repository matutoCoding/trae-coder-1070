import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, FileCheck, DoorOpen, CheckCircle, Clock, MapPin, User } from 'lucide-react';
import { api } from '@/lib/api';
import type { DashboardStats, Appointment, Approval, AppointmentStatus } from '@/lib/types';
import { useAuth } from '@/hooks/useAuth';

const statusConfig: Record<AppointmentStatus, { label: string; color: string }> = {
  pending_approval: { label: '待审批', color: 'bg-amber-100 text-amber-700' },
  approved: { label: '已批准', color: 'bg-green-100 text-green-700' },
  rejected: { label: '已拒绝', color: 'bg-red-100 text-red-700' },
  pre_surgery: { label: '术前准备', color: 'bg-blue-100 text-blue-700' },
  executing: { label: '执行中', color: 'bg-purple-100 text-purple-700' },
  completed: { label: '已完成', color: 'bg-slate-100 text-slate-600' },
  cancelled: { label: '已取消', color: 'bg-slate-100 text-slate-400' },
};

const roleLabels: Record<string, string> = {
  consultant: '咨询师',
  doctor: '医生',
  dean: '院长',
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function SkeletonCard() {
  return (
    <div className="bg-white rounded-xl shadow-sm p-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-4 w-20 bg-slate-200 rounded" />
          <div className="h-8 w-12 bg-slate-200 rounded" />
        </div>
        <div className="w-12 h-12 bg-slate-200 rounded-lg" />
      </div>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="bg-white rounded-xl shadow-sm p-6 animate-pulse space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-4 w-16 bg-slate-200 rounded" />
          <div className="h-4 w-20 bg-slate-200 rounded" />
          <div className="h-4 w-24 bg-slate-200 rounded" />
          <div className="h-5 w-14 bg-slate-200 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);

  useEffect(() => {
    api.get<DashboardStats>('/dashboard/stats')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const pendingApprovalGrouped: { appointmentId: number; customerName: string; projectName: string; startTime: string; endTime: string; waitingRoles: string[] }[] = [];
  if (data?.pendingApprovals) {
    const grouped: Record<number, { customerName: string; projectName: string; startTime: string; endTime: string; waitingRoles: string[] }> = {};
    for (const ap of data.pendingApprovals) {
      const aid = ap.appointmentId;
      if (!grouped[aid]) {
        grouped[aid] = {
          customerName: ap.customerName || '',
          projectName: ap.projectName || '',
          startTime: (ap as unknown as Record<string, string>).startTime || '',
          endTime: (ap as unknown as Record<string, string>).endTime || '',
          waitingRoles: [],
        };
      }
      grouped[aid].waitingRoles.push(ap.role);
    }
    for (const [aid, info] of Object.entries(grouped)) {
      pendingApprovalGrouped.push({ appointmentId: Number(aid), ...info });
    }
  }

  const stats = data
    ? [
        { label: '今日预约', value: data.todayAppointments.length, icon: CalendarCheck, bg: 'bg-primary-50', iconColor: 'text-primary-600', suffix: '' },
        { label: '待审批', value: data.pendingApprovals.length, icon: FileCheck, bg: 'bg-amber-50', iconColor: 'text-amber-600', suffix: '' },
        { label: '操作室占用率', value: data.roomOccupancy, icon: DoorOpen, bg: 'bg-blue-50', iconColor: 'text-blue-600', suffix: '%' },
        { label: '即将执行', value: data.upcomingAppointments.length, icon: CheckCircle, bg: 'bg-green-50', iconColor: 'text-green-600', suffix: '' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-slate-800">工作台</h1>
        <p className="text-slate-500 text-sm mt-1">{getGreeting()}，{user?.name ?? ''}</p>
      </div>

      <div className="grid grid-cols-4 gap-6">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
          : stats.map((s) => (
              <div key={s.label} className="bg-white rounded-xl shadow-sm p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-500">{s.label}</p>
                    <p className="text-3xl font-bold text-slate-800 mt-1">
                      {s.value}{s.suffix}
                    </p>
                  </div>
                  <div className={`w-12 h-12 ${s.bg} rounded-lg flex items-center justify-center`}>
                    <s.icon className={`w-6 h-6 ${s.iconColor}`} />
                  </div>
                </div>
              </div>
            ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 mb-4">即将开始</h2>
          {loading ? (
            <SkeletonList />
          ) : (
            <div className="space-y-3">
              {data?.upcomingAppointments.length ? data.upcomingAppointments.map((apt: Appointment) => (
                <div
                  key={apt.id}
                  onClick={() => navigate(`/appointments/${apt.id}`)}
                  className="bg-white rounded-xl shadow-sm p-4 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-sm text-slate-500">
                        <Clock className="w-4 h-4" />
                        <span>{apt.startTime}</span>
                      </div>
                      <span className="text-sm font-medium text-slate-800">{apt.customerName}</span>
                      <span className="text-sm text-slate-500">{apt.projectName}</span>
                      {apt.roomName && (
                        <span className="flex items-center gap-1 text-sm text-slate-400">
                          <MapPin className="w-3.5 h-3.5" />
                          {apt.roomName}
                        </span>
                      )}
                    </div>
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusConfig[apt.status].color}`}>
                      {statusConfig[apt.status].label}
                    </span>
                  </div>
                </div>
              )) : (
                <div className="bg-white rounded-xl shadow-sm p-8 text-center text-slate-400 text-sm">
                  暂无即将开始的预约
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <h2 className="text-lg font-semibold text-slate-800 mb-4">待审批事项</h2>
          {loading ? (
            <SkeletonList />
          ) : (
            <div className="space-y-3">
              {pendingApprovalGrouped.length ? pendingApprovalGrouped.map((item) => (
                <div
                  key={item.appointmentId}
                  onClick={() => navigate(`/appointments/${item.appointmentId}`)}
                  className="bg-white rounded-xl shadow-sm p-4 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-sm text-slate-500">
                        <Clock className="w-4 h-4" />
                        <span>{item.startTime}-{item.endTime}</span>
                      </div>
                      <span className="text-sm font-medium text-slate-800">{item.customerName}</span>
                      <span className="text-sm text-slate-500">{item.projectName}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {item.waitingRoles.map((role: string) => (
                        <span key={role} className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 font-medium flex items-center gap-1">
                          <User className="w-3 h-3" />
                          {roleLabels[role] ?? role}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )) : (
                <div className="bg-white rounded-xl shadow-sm p-8 text-center text-slate-400 text-sm">
                  暂无待审批事项
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
