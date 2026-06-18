import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, X, Clock, UserCircle, Stethoscope, Shield, AlertTriangle, MonitorSmartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import type { Appointment, Approval, Execution, AppointmentStatus } from '@/lib/types';

const sourceLabels: Record<string, string> = {
  approvals_page: '会签页',
  detail_page: '详情页',
  batch: '批量审批',
  api: '接口调用',
};

const statusBadge: Record<AppointmentStatus, { label: string; cls: string }> = {
  pending_approval: { label: '待审批', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: '已批准', cls: 'bg-green-100 text-green-700' },
  rejected: { label: '已否决', cls: 'bg-red-100 text-red-700' },
  pre_surgery: { label: '术前评估', cls: 'bg-blue-100 text-blue-700' },
  executing: { label: '执行中', cls: 'bg-purple-100 text-purple-700' },
  completed: { label: '已完成', cls: 'bg-slate-100 text-slate-700' },
  cancelled: { label: '已取消', cls: 'bg-slate-100 text-slate-500' },
};

const roleConfig: Record<string, { label: string; icon: typeof UserCircle; color: string }> = {
  consultant: { label: '咨询师', icon: UserCircle, color: 'bg-blue-500' },
  doctor: { label: '主诊医师', icon: Stethoscope, color: 'bg-purple-500' },
  dean: { label: '院长', icon: Shield, color: 'bg-primary-700' },
};

export default function AppointmentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [execution, setExecution] = useState<Execution | null>(null);
  const [loading, setLoading] = useState(true);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (errorMessage) {
      const t = setTimeout(() => setErrorMessage(null), 4000);
      return () => clearTimeout(t);
    }
  }, [errorMessage]);

  const fetchData = () => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      api.get<Appointment>(`/appointments/${id}`),
      api.get<Approval[]>(`/approvals?appointmentId=${id}`),
    ])
      .then(([apt, apprvs]) => {
        setAppointment(apt);
        setApprovals(apprvs);
        if (apt.status === 'approved' || apt.status === 'pre_surgery' || apt.status === 'executing' || apt.status === 'completed') {
          return api.get<Execution | Execution[]>(`/executions?appointmentId=${id}`)
            .then((data) => {
              if (Array.isArray(data)) {
                setExecution(data[0] || null);
              } else {
                setExecution(data);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => setAppointment(null))
      .finally(() => setLoading(false));
  };

  useEffect(fetchData, [id]);

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  const handleApprove = async (approvalId: number) => {
    const pendingApproval = getPendingApprovalForUser();
    if (!pendingApproval || actionLoading) return;
    setActionLoading(true);
    try {
      await api.post(`/approvals/${approvalId}/approve`, { role: pendingApproval.role, comment: '', source: 'detail_page' });
      setSuccessMessage('审批通过成功');
      fetchData();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '操作失败，请稍后重试');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (approvalId: number) => {
    const pendingApproval = getPendingApprovalForUser();
    if (!pendingApproval || !rejectReason.trim() || actionLoading) return;
    setActionLoading(true);
    try {
      await api.post(`/approvals/${approvalId}/reject`, { role: pendingApproval.role, reason: rejectReason, source: 'detail_page' });
      setRejectModalOpen(false);
      setRejectReason('');
      setSuccessMessage('已提交否决');
      fetchData();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '操作失败，请稍后重试');
    } finally {
      setActionLoading(false);
    }
  };

  const canApprove = (approval: Approval): boolean => {
    if (!user) return false;
    if (appointment?.status !== 'pending_approval') return false;
    return user.role === approval.role && approval.status === 'pending';
  };

  const getPendingApprovalForUser = (): Approval | undefined => {
    return approvals.find((a) => canApprove(a));
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 bg-slate-200 rounded w-48 animate-pulse" />
        <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />
        <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="text-center py-16 text-slate-400">
        <p className="text-lg">未找到预约信息</p>
      </div>
    );
  }

  const rejectedApproval = approvals.find((a) => a.status === 'rejected');

  return (
    <div className="space-y-6">
      {successMessage && (
        <div className="fixed top-4 right-4 z-50 bg-green-600 text-white px-5 py-3 rounded-lg shadow-lg animate-fade-in">
          {successMessage}
        </div>
      )}

      {errorMessage && (
        <div className="fixed top-4 right-4 z-50 bg-red-600 text-white px-5 py-3 rounded-lg shadow-lg animate-fade-in">
          {errorMessage}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/appointments')}
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </button>
        <h1 className="font-serif text-2xl">预约详情</h1>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-slate-500">客户姓名</p>
            <p className="font-medium text-slate-800">{appointment.customerName}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">项目名称</p>
            <p className="font-medium text-slate-800">{appointment.projectName}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">预约日期</p>
            <p className="font-medium text-slate-800">{appointment.date}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">预约时段</p>
            <p className="font-medium text-slate-800">{appointment.startTime} - {appointment.endTime}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">操作室</p>
            <p className="font-medium text-slate-800">
              {appointment.roomName || <span className="text-amber-600">待分配</span>}
            </p>
          </div>
          <div>
            <p className="text-sm text-slate-500">状态</p>
            <span className={cn('inline-block px-3 py-1 rounded-full text-xs font-medium', statusBadge[appointment.status].cls)}>
              {statusBadge[appointment.status].label}
            </span>
          </div>
          {appointment.allocationReason && (
            <div className="col-span-2">
              <p className="text-sm text-slate-500">分配原因</p>
              <p className="text-sm text-slate-700">{appointment.allocationReason}</p>
            </div>
          )}
        </div>
      </div>

      {appointment.status === 'rejected' && rejectedApproval && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <span className="font-medium text-red-700">否决原因</span>
          </div>
          <p className="text-red-600">{rejectedApproval.comment || '未提供否决原因'}</p>
          <p className="text-xs text-red-400 mt-2">
            否决人: {rejectedApproval.userName} | {new Date(rejectedApproval.createdAt).toLocaleString()}
          </p>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm p-6">
        <h2 className="font-serif text-lg mb-6">审批流程</h2>
        <div className="space-y-0">
          {['consultant', 'doctor', 'dean'].map((role, idx) => {
            const config = roleConfig[role];
            const Icon = config.icon;
            const approval = approvals.find((a) => a.role === role);
            const isLast = idx === 2;

            return (
              <div key={role} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0',
                      approval?.status === 'approved'
                        ? 'bg-green-500'
                        : approval?.status === 'rejected'
                        ? 'bg-red-500'
                        : 'bg-amber-400'
                    )}
                  >
                    {approval?.status === 'approved' ? (
                      <Check className="w-5 h-5" />
                    ) : approval?.status === 'rejected' ? (
                      <X className="w-5 h-5" />
                    ) : (
                      <Clock className="w-5 h-5" />
                    )}
                  </div>
                  {!isLast && <div className="w-0.5 h-16 bg-slate-200" />}
                </div>

                <div className={cn('flex-1 pb-6', isLast && 'pb-0')}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-slate-800">{config.label}</span>
                    {approval && (
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-xs font-medium',
                          approval.status === 'approved'
                            ? 'bg-green-100 text-green-700'
                            : approval.status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-700'
                        )}
                      >
                        {approval.status === 'approved'
                          ? '已通过'
                          : approval.status === 'rejected'
                          ? '已否决'
                          : '待审批'}
                      </span>
                    )}
                  </div>
                  {approval ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <UserCircle className="w-4 h-4 text-slate-400" />
                        <p className="text-sm text-slate-700 font-medium">{approval.userName}</p>
                      </div>
                      {approval.comment && (
                        <p className="text-xs text-slate-500 ml-6">备注: {approval.comment}</p>
                      )}
                      {approval.source && approval.source !== 'api' && (
                        <p className="text-xs text-slate-400 ml-6 flex items-center gap-1">
                          <MonitorSmartphone className="w-3 h-3" />
                          来源: {sourceLabels[approval.source] || approval.source}
                        </p>
                      )}
                      <p className="text-xs text-slate-400 ml-6">{new Date(approval.createdAt).toLocaleString()}</p>
                      {approval.failReason && (
                        <p className="text-xs text-red-500 bg-red-50 ml-6 px-2 py-1 rounded">
                          失败记录: {approval.failReason}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400">等待审批</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {appointment.status === 'pending_approval' && getPendingApprovalForUser() && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleApprove(getPendingApprovalForUser()!.id)}
            disabled={actionLoading}
            className="flex items-center gap-2 bg-green-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            通过
          </button>
          <button
            onClick={() => setRejectModalOpen(true)}
            disabled={actionLoading}
            className="flex items-center gap-2 bg-red-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-red-700 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            否决
          </button>
        </div>
      )}

      {appointment.status === 'approved' && (
        <button
          onClick={() => navigate(`/execution?appointmentId=${appointment.id}`)}
          className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm hover:bg-blue-700 transition-colors"
        >
          进入术前评估
        </button>
      )}

      {execution && (
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="font-serif text-lg mb-4">执行信息</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-slate-500">执行状态</p>
              <span className={cn(
                'inline-block px-3 py-1 rounded-full text-xs font-medium',
                execution.status === 'pre_surgery' ? 'bg-blue-100 text-blue-700' :
                execution.status === 'executing' ? 'bg-purple-100 text-purple-700' :
                'bg-slate-100 text-slate-700'
              )}>
                {execution.status === 'pre_surgery' ? '术前评估' :
                 execution.status === 'executing' ? '执行中' : '已完成'}
              </span>
            </div>
            {execution.preSurgeryAssessment && (
              <div>
                <p className="text-sm text-slate-500">术前评估</p>
                <p className="text-sm text-slate-700">{execution.preSurgeryAssessment}</p>
              </div>
            )}
            {execution.doctorSignature && (
              <div>
                <p className="text-sm text-slate-500">医师签名</p>
                <p className="text-sm text-slate-700">{execution.doctorSignature}</p>
              </div>
            )}
            {execution.startedAt && (
              <div>
                <p className="text-sm text-slate-500">开始时间</p>
                <p className="text-sm text-slate-700">{new Date(execution.startedAt).toLocaleString()}</p>
              </div>
            )}
            {execution.completedAt && (
              <div>
                <p className="text-sm text-slate-500">完成时间</p>
                <p className="text-sm text-slate-700">{new Date(execution.completedAt).toLocaleString()}</p>
              </div>
            )}
            {execution.notes && (
              <div className="col-span-2">
                <p className="text-sm text-slate-500">备注</p>
                <p className="text-sm text-slate-700">{execution.notes}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {rejectModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <h3 className="font-serif text-lg mb-4">否决预约</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="请输入否决原因..."
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 min-h-[100px] resize-none"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => { setRejectModalOpen(false); setRejectReason(''); }}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => handleReject(getPendingApprovalForUser()!.id)}
                disabled={!rejectReason.trim() || actionLoading}
                className={cn(
                  'px-4 py-2 text-sm rounded-lg transition-colors',
                  rejectReason.trim()
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-red-200 text-red-400 cursor-not-allowed'
                )}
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
