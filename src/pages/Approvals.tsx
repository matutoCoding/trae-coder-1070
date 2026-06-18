import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { Approval, Appointment } from '@/lib/types';
import { CheckCircle2, XCircle, Clock, ChevronRight, CheckSquare, Square, Search, Calendar, User, FileText, Filter } from 'lucide-react';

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

interface BatchRejectItem {
  approvalId: number;
  appointmentId: number;
  customerName: string;
  reason: string;
}

interface FilterState {
  date: string;
  customerName: string;
  projectName: string;
  appointmentStatus: string;
}

interface BatchResult {
  total: number;
  successCount: number;
  failCount: number;
  results: Array<{
    approvalId: number;
    appointmentId?: number;
    success: boolean;
    error?: string;
  }>;
}

const roleOrder: ('consultant' | 'doctor' | 'dean')[] = ['consultant', 'doctor', 'dean'];
const roleLabels: Record<string, string> = { consultant: '咨询师', doctor: '主诊医师', dean: '院长' };
const roleFromUserRole: Record<string, 'consultant' | 'doctor' | 'dean' | null> = {
  consultant: 'consultant',
  doctor: 'doctor',
  dean: 'dean',
};

const sourceLabels: Record<string, string> = {
  approvals_page: '会签页',
  detail_page: '详情页',
  batch: '批量审批',
  api: '接口调用',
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
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchRejectModal, setBatchRejectModal] = useState(false);
  const [batchRejectItems, setBatchRejectItems] = useState<BatchRejectItem[]>([]);
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [batchActioning, setBatchActioning] = useState(false);

  const [filters, setFilters] = useState<FilterState>({
    date: '',
    customerName: '',
    projectName: '',
    appointmentStatus: '',
  });
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (errorMessage) {
      const t = setTimeout(() => setErrorMessage(null), 4000);
      return () => clearTimeout(t);
    }
  }, [errorMessage]);

  useEffect(() => {
    if (successMessage) {
      const t = setTimeout(() => setSuccessMessage(null), 3000);
      return () => clearTimeout(t);
    }
  }, [successMessage]);

  const myRole = user ? roleFromUserRole[user.role] : null;

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    params.set('grouped', 'true');
    if (filters.date) params.set('date', filters.date);
    if (filters.customerName) params.set('customerName', filters.customerName);
    if (filters.projectName) params.set('projectName', filters.projectName);
    if (filters.appointmentStatus) params.set('appointmentStatus', filters.appointmentStatus);
    return params.toString();
  }, [filters]);

  const fetchApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const query = buildQuery();
      const data = await api.get<GroupedApproval[] | Approval[]>(`/approvals?${query}`);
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
  }, [buildQuery]);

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

  const currentPendingMyApprovals = useMemo(() => {
    return pendingGroups
      .map(g => g.approvals.find(a => a.userId === user?.id && a.status === 'pending'))
      .filter(Boolean) as Approval[];
  }, [pendingGroups, user]);

  const allSelected = useMemo(() => {
    if (currentPendingMyApprovals.length === 0) return false;
    return currentPendingMyApprovals.every(a => selectedIds.has(a.id));
  }, [currentPendingMyApprovals, selectedIds]);

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(currentPendingMyApprovals.map(a => a.id)));
    }
  };

  const toggleSelect = (approvalId: number) => {
    const next = new Set(selectedIds);
    if (next.has(approvalId)) {
      next.delete(approvalId);
    } else {
      next.add(approvalId);
    }
    setSelectedIds(next);
  };

  const handleApprove = async (approvalId: number, appointmentId: number, role: string) => {
    if (role !== myRole) return;
    if (actioning === appointmentId) return;
    setActioning(appointmentId);
    try {
      await api.post(`/approvals/${approvalId}/approve`, {
        role,
        comment: approveComment || undefined,
        source: 'approvals_page',
      });
      setApproveComment('');
      setSuccessMessage('审批通过成功');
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
        source: 'approvals_page',
      });
      setRejectModal(null);
      setRejectReason('');
      setSuccessMessage('已提交否决');
      fetchApprovals();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '操作失败，请稍后重试');
    } finally {
      setActioning(null);
    }
  };

  const handleBatchApprove = async () => {
    if (selectedIds.size === 0 || batchActioning) return;
    setBatchActioning(true);
    try {
      const result = await api.post<BatchResult>('/approvals/batch/approve', {
        approvalIds: Array.from(selectedIds),
        comment: approveComment || undefined,
        source: 'batch',
      });
      setBatchResult(result);
      setSelectedIds(new Set());
      setBatchMode(false);
      fetchApprovals();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '批量操作失败');
    } finally {
      setBatchActioning(false);
    }
  };

  const openBatchReject = () => {
    const items: BatchRejectItem[] = [];
    for (const group of pendingGroups) {
      const myApproval = group.approvals.find(a => a.userId === user?.id && a.status === 'pending');
      if (myApproval && selectedIds.has(myApproval.id)) {
        items.push({
          approvalId: myApproval.id,
          appointmentId: group.appointment.id,
          customerName: group.appointment.customerName,
          reason: '',
        });
      }
    }
    setBatchRejectItems(items);
    setBatchRejectModal(true);
  };

  const updateBatchRejectReason = (approvalId: number, reason: string) => {
    setBatchRejectItems(prev =>
      prev.map(item =>
        item.approvalId === approvalId ? { ...item, reason } : item
      )
    );
  };

  const handleBatchReject = async () => {
    const validItems = batchRejectItems.filter(item => item.reason.trim());
    if (validItems.length === 0 || batchActioning) return;
    setBatchActioning(true);
    try {
      const result = await api.post<BatchResult>('/batch/reject', {
        items: validItems.map(item => ({
          approvalId: item.approvalId,
          reason: item.reason,
        })),
        source: 'batch',
      });
      setBatchResult(result);
      setBatchRejectModal(false);
      setBatchRejectItems([]);
      setSelectedIds(new Set());
      setBatchMode(false);
      fetchApprovals();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.error || '批量操作失败');
    } finally {
      setBatchActioning(false);
    }
  };

  const getApprovalStatus = (approvals: Approval[], role: string): 'pending' | 'approved' | 'rejected' => {
    const a = approvals.find((x) => x.role === role);
    return a?.status ?? 'pending';
  };

  const isMyPendingApproval = (approvals: Approval[]) => {
    return approvals.some((a) => a.userId === user?.id && a.status === 'pending');
  };

  const closeBatchResult = () => setBatchResult(null);

  const handleFilterChange = (key: keyof FilterState, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setFilters({ date: '', customerName: '', projectName: '', appointmentStatus: '' });
  };

  const hasActiveFilters = filters.date || filters.customerName || filters.projectName || filters.appointmentStatus;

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

      {successMessage && (
        <div className="fixed top-4 right-4 z-50 bg-green-600 text-white px-5 py-3 rounded-lg shadow-lg animate-fade-in">
          {successMessage}
        </div>
      )}

      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl">会签审批</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg transition-colors ${
              showFilters || hasActiveFilters
                ? 'bg-primary-100 text-primary-700'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Filter className="w-4 h-4" />
            筛选
            {hasActiveFilters && <span className="w-5 h-5 bg-primary-600 text-white text-xs rounded-full flex items-center justify-center">
              {[filters.date, filters.customerName, filters.projectName, filters.appointmentStatus].filter(Boolean).length}
            </span>}
          </button>
          {tab === 'pending' && (
            <button
              onClick={() => { setBatchMode(!batchMode); setSelectedIds(new Set()); }}
              className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                batchMode
                  ? 'bg-primary-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {batchMode ? '退出批量' : '批量审批'}
            </button>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="bg-white rounded-xl shadow-sm p-5 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <Calendar className="w-3.5 h-3.5" /> 预约日期
              </label>
              <input
                type="date"
                value={filters.date}
                onChange={(e) => handleFilterChange('date', e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <User className="w-3.5 h-3.5" /> 客户姓名
              </label>
              <input
                type="text"
                value={filters.customerName}
                onChange={(e) => handleFilterChange('customerName', e.target.value)}
                placeholder="输入客户姓名"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <FileText className="w-3.5 h-3.5" /> 项目名称
              </label>
              <input
                type="text"
                value={filters.projectName}
                onChange={(e) => handleFilterChange('projectName', e.target.value)}
                placeholder="输入项目名称"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-slate-600 mb-1">
                <Clock className="w-3.5 h-3.5" /> 审批状态
              </label>
              <select
                value={filters.appointmentStatus}
                onChange={(e) => handleFilterChange('appointmentStatus', e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
              >
                <option value="">全部状态</option>
                <option value="pending_approval">待审批</option>
                <option value="approved">已通过</option>
                <option value="rejected">已否决</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={resetFilters}
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
            >
              重置
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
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
      </div>

      {batchMode && tab === 'pending' && (
        <div className="bg-white rounded-xl shadow-sm p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSelectAll}
              className="flex items-center gap-2 text-sm text-slate-700"
            >
              {allSelected ? (
                <CheckSquare className="w-5 h-5 text-primary-600" />
              ) : (
                <Square className="w-5 h-5 text-slate-400" />
              )}
              全选
            </button>
            <span className="text-sm text-slate-500">
              已选 {selectedIds.size} 条
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBatchApprove}
              disabled={selectedIds.size === 0 || batchActioning}
              className="px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              批量通过
            </button>
            <button
              onClick={openBatchReject}
              disabled={selectedIds.size === 0 || batchActioning}
              className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
            >
              批量否决
            </button>
          </div>
        </div>
      )}

      {filteredGroups.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          {hasActiveFilters ? '没有符合筛选条件的记录' : '暂无审批记录'}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const { appointment, approvals } = group;
            const myPending = isMyPendingApproval(approvals) && appointment.status === 'pending_approval';
            const myApproval = approvals.find((a) => a.userId === user?.id);
            const isTerminated = appointment.status === 'rejected';
            const isFullyApproved = appointment.status === 'approved';
            const isSelected = myApproval ? selectedIds.has(myApproval.id) : false;
            const showCheckbox = batchMode && tab === 'pending' && myPending && myApproval;

            return (
              <div key={appointment.id} className={`bg-white rounded-xl shadow-sm p-5 space-y-4 transition-colors ${
                isSelected ? 'ring-2 ring-primary-500' : ''
              }`}>
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3 flex-1">
                    {showCheckbox && (
                      <button
                        onClick={() => toggleSelect(myApproval!.id)}
                        className="mt-0.5 shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5 text-primary-600" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-300" />
                        )}
                      </button>
                    )}
                    <div className="space-y-1 flex-1">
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
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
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
                    {myApproval && myApproval.source && myApproval.source !== 'api' && (
                      <span className="text-xs text-slate-400">
                        来源: {sourceLabels[myApproval.source] || myApproval.source}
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

                {myApproval?.failReason && myApproval.status === 'pending' && (
                  <div className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">
                    上次失败原因: {myApproval.failReason}
                  </div>
                )}

                {myPending && myRole && myApproval && !batchMode && (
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

      {batchRejectModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-800">批量否决</h3>
              <p className="text-sm text-slate-500 mt-1">请逐条填写否决原因，未填写的将跳过</p>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {batchRejectItems.map((item) => (
                <div key={item.approvalId} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-700 text-sm">{item.customerName}</span>
                    <span className="text-xs text-slate-400">#{item.appointmentId}</span>
                  </div>
                  <textarea
                    value={item.reason}
                    onChange={(e) => updateBatchRejectReason(item.approvalId, e.target.value)}
                    rows={2}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                    placeholder="请输入否决原因..."
                  />
                </div>
              ))}
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end gap-3">
              <button
                onClick={() => { setBatchRejectModal(false); setBatchRejectItems([]); }}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleBatchReject}
                disabled={batchRejectItems.every(i => !i.reason.trim()) || batchActioning}
                className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {batchActioning ? '处理中...' : '确认否决'}
              </button>
            </div>
          </div>
        </div>
      )}

      {batchResult && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md">
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-800">批量处理结果</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-around text-center">
                <div>
                  <div className="text-2xl font-bold text-slate-800">{batchResult.total}</div>
                  <div className="text-xs text-slate-500">总计</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-green-600">{batchResult.successCount}</div>
                  <div className="text-xs text-slate-500">成功</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-600">{batchResult.failCount}</div>
                  <div className="text-xs text-slate-500">失败</div>
                </div>
              </div>
              {batchResult.failCount > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  <div className="text-xs font-medium text-slate-600">失败详情:</div>
                  {batchResult.results.filter(r => !r.success).map((r) => (
                    <div key={r.approvalId} className="text-xs bg-red-50 text-red-700 px-3 py-2 rounded">
                      审批#{r.approvalId}: {r.error}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end">
              <button
                onClick={closeBatchResult}
                className="px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700 transition-colors"
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
