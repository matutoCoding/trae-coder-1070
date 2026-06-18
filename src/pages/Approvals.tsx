import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { Approval, Appointment } from '@/lib/types';
import { CheckCircle2, XCircle, Clock, ChevronRight } from 'lucide-react';

type TabKey = 'pending' | 'approved' | 'all';

interface ApprovalGroup {
  appointment: Appointment;
  approvals: Approval[];
}

interface GroupedApproval {
  appointmentId: number;
  customerName: string;
  projectName: string;
  date: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
  appointmentStatus: string;
  approvals: Approval[];
}

const roleOrder: ('consultant' | 'doctor' | 'dean')[] = ['consultant', 'doctor', 'dean'];
const roleLabels: Record<string, string> = { consultant: '咨询师', doctor: '主诊医师', dean: '院长' };
const roleFromUserRole: Record<string, 'consultant' | 'doctor' | 'dean' | null> = {
  consultant: 'consultant',
  doctor: 'doctor',
  dean: 'dean',
};

function StatusIcon({ status }: { status: 'pending' | 'approved' | 'rejected' }) {
  if (status === 'approved') return <CheckCircle2 className="w-4 h-4 text-green-500" />;
  if (status === 'rejected') return <XCircle className="w-4 h-4 text-red-500" />;
  return <Clock className="w-4 h-4 text-amber-500" />;
}

function transformGroupedToApprovalGroup(g: GroupedApproval): ApprovalGroup {
  return {
    appointment: {
      id: g.appointmentId,
      customerId: 0,
      customerName: g.customerName,
      projectId: 0,
      projectName: g.projectName,
      roomId: null,
      roomName: g.roomName,
      date: g.date,
      startTime: g.startTime,
      endTime: g.endTime,
      status: g.appointmentStatus as Appointment['status'],
      allocationReason: null,
      createdBy: 0,
      createdAt: '',
    },
    approvals: g.approvals,
  };
}

function groupFlatApprovals(flat: Approval[]): ApprovalGroup[] {
  const map = new Map<number, ApprovalGroup>();
  for (const a of flat) {
    let grp = map.get(a.appointmentId);
    if (!grp) {
      grp = {
        appointment: {
          id: a.appointmentId,
          customerId: 0,
          customerName: a.customerName ?? '',
          projectId: 0,
          projectName: a.projectName ?? '',
          roomId: null,
          roomName: null,
          date: a.appointmentDate ?? '',
          startTime: (a as any).startTime ?? '',
          endTime: (a as any).endTime ?? '',
          status: (a as any).appointmentStatus ?? 'pending_approval',
          allocationReason: null,
          createdBy: 0,
          createdAt: '',
        },
        approvals: [],
      };
      map.set(a.appointmentId, grp);
    }
    grp.approvals.push(a);
  }
  return Array.from(map.values());
}

export default function Approvals() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>('pending');
  const [groups, setGroups] = useState<ApprovalGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectModal, setRejectModal] = useState<{ approvalId: number; appointmentId: number; role: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [approveComment, setApproveComment] = useState('');
  const [actioning, setActioning] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (errorMessage) {
      const t = setTimeout(() => setErrorMessage(null), 4000);
      return () => clearTimeout(t);
    }
  }, [errorMessage]);

  const myRole = user ? roleFromUserRole[user.role] : null;

  const fetchApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<GroupedApproval[] | Approval[]>('/approvals?grouped=true');
      if (Array.isArray(data) && data.length > 0 && 'appointmentId' in data[0] && 'approvals' in data[0]) {
        const grouped = data as GroupedApproval[];
        setGroups(grouped.map(transformGroupedToApprovalGroup));
      } else if (Array.isArray(data) && data.length > 0 && 'userId' in data[0]) {
        setGroups(groupFlatApprovals(data as Approval[]));
      } else if (Array.isArray(data)) {
        setGroups(groupFlatApprovals(data as Approval[]));
      } else {
        setGroups([]);
      }
    } catch {
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  const pendingGroups = useMemo(
    () =>
      groups.filter(
        (g) =>
          g.appointment.status === 'pending_approval' &&
          g.approvals.some((a) => a.userId === user?.id && a.status === 'pending'),
      ),
    [groups, user],
  );

  const approvedGroups = useMemo(
    () =>
      groups.filter(
        (g) =>
          g.approvals.some((a) => a.userId === user?.id && a.status !== 'pending'),
      ),
    [groups, user],
  );

  const allGroups = useMemo(() => groups.filter((g) => g.approvals.length > 0), [groups]);

  const filteredGroups = tab === 'pending' ? pendingGroups : tab === 'approved' ? approvedGroups : allGroups;

  const counts = {
    pending: pendingGroups.length,
    approved: approvedGroups.length,
    all: allGroups.length,
  };

  const handleApprove = async (approvalId: number, appointmentId: number, role: string) => {
    if (role !== myRole) return;
    if (actioning === appointmentId) return;
    setActioning(appointmentId);
    try {
      await api.post(`/approvals/${approvalId}/approve`, { role, comment: approveComment || undefined });
      setApproveComment('');
      fetchApprovals();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '操作失败，请稍后重试');
    } finally {
      setActioning(null);
    }
  };

  const handleReject = async (approvalId: number) => {
    if (!rejectModal || !rejectReason.trim()) return;
    if (rejectModal.role !== myRole) return;
    if (actioning === rejectModal.appointmentId) return;
    setActioning(rejectModal.appointmentId);
    try {
      await api.post(`/approvals/${approvalId}/reject`, {
        role: rejectModal.role,
        reason: rejectReason,
      });
      setRejectModal(null);
      setRejectReason('');
      fetchApprovals();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '操作失败，请稍后重试');
    } finally {
      setActioning(null);
    }
  };

  const getApprovalStatus = (approvals: Approval[], role: string): 'pending' | 'approved' | 'rejected' => {
    const a = approvals.find((x) => x.role === role);
    return a?.status ?? 'pending';
  };

  const isMyPendingApproval = (approvals: Approval[]) => {
    return approvals.some((a) => a.userId === user?.id && a.status === 'pending');
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <h1 className="font-serif text-2xl">会签审批</h1>
        <div className="flex gap-2">
          {['待我审批', '我已审批', '全部'].map((_, i) => (
            <div key={i} className="h-9 w-24 bg-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-xl shadow-sm p-5 space-y-3 animate-pulse">
            <div className="h-4 bg-slate-200 rounded w-1/3" />
            <div className="h-4 bg-slate-200 rounded w-2/3" />
            <div className="h-3 bg-slate-200 rounded w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="fixed top-4 right-4 z-50 bg-red-600 text-white px-5 py-3 rounded-lg shadow-lg animate-fade-in">
          {errorMessage}
        </div>
      )}

      <h1 className="font-serif text-2xl">会签审批</h1>

      <div className="flex gap-2">
        {([
          { key: 'pending' as TabKey, label: '待我审批', count: counts.pending },
          { key: 'approved' as TabKey, label: '我已审批', count: counts.approved },
          { key: 'all' as TabKey, label: '全部', count: counts.all },
        ]).map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === key ? 'bg-primary-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {label} <span className="ml-1 opacity-75">({count})</span>
          </button>
        ))}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="text-center py-16 text-slate-400">暂无审批记录</div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const { appointment, approvals } = group;
            const myPending = isMyPendingApproval(approvals) && appointment.status === 'pending_approval';
            const myApproval = approvals.find((a) => a.userId === user?.id);
            const isTerminated = appointment.status === 'rejected';
            const isFullyApproved = appointment.status === 'approved';

            return (
              <div key={appointment.id} className="bg-white rounded-xl shadow-sm p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">{appointment.customerName}</span>
                      <ChevronRight className="w-4 h-4 text-slate-300" />
                      <span className="text-sm text-slate-600">{appointment.projectName}</span>
                      <span className="text-xs text-slate-400">#{appointment.id}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-500">
                      <span>{appointment.date}</span>
                      <span>{appointment.startTime} - {appointment.endTime}</span>
                      {appointment.roomName && <span>{appointment.roomName}</span>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {isTerminated && (
                      <span className="text-xs px-2 py-1 rounded-full font-medium bg-red-100 text-red-700">
                        已终止
                      </span>
                    )}
                    {isFullyApproved && (
                      <span className="text-xs px-2 py-1 rounded-full font-medium bg-green-100 text-green-700">
                        已完成审批
                      </span>
                    )}
                    {myApproval && (
                      <span
                        className={`text-xs px-2 py-1 rounded-full font-medium ${
                          myApproval.status === 'approved'
                            ? 'bg-green-100 text-green-700'
                            : myApproval.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {myApproval.status === 'approved' ? '已通过' : myApproval.status === 'rejected' ? '已否决' : '待审批'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs text-slate-500 mb-1">审批进度</div>
                  <div className="flex items-center gap-2">
                    {roleOrder.map((role, idx) => {
                      const status = getApprovalStatus(approvals, role);
                      const colorMap = { pending: 'bg-amber-400', approved: 'bg-green-500', rejected: 'bg-red-500' };
                      return (
                        <div key={role} className="flex items-center gap-2 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <StatusIcon status={status} />
                            <span className="text-xs text-slate-600 truncate">{roleLabels[role]}</span>
                          </div>
                          <div className={`h-2 flex-1 rounded-full ${colorMap[status]}`} />
                          {idx < roleOrder.length - 1 && <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {myPending && myRole && myApproval && (
                  <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleApprove(myApproval.id, appointment.id, myRole)}
                      disabled={actioning === appointment.id}
                      className="px-5 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                    >
                      通过
                    </button>
                    <button
                      onClick={() => setRejectModal({ approvalId: myApproval.id, appointmentId: appointment.id, role: myRole })}
                      disabled={actioning === appointment.id}
                      className="px-5 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                    >
                      否决
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rejectModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-800">否决审批</h3>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">否决原因 <span className="text-red-500">*</span></label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                placeholder="请输入否决原因..."
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setRejectModal(null); setRejectReason(''); }}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => handleReject(rejectModal.approvalId)}
                disabled={!rejectReason.trim() || actioning === rejectModal.appointmentId}
                className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                确认否决
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
