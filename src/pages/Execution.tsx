import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import type { Appointment, Execution } from '@/lib/types';
import { ClipboardCheck, Play, CheckCircle2, Clock, X, Check } from 'lucide-react';

interface PreSurgeryForm {
  healthCondition: string;
  riskLevel: '低' | '中' | '高';
  precautions: string;
  doctorSignature: string;
}

interface CompleteForm {
  notes: string;
  abnormalRecord: string;
}

const emptyPreSurgery: PreSurgeryForm = {
  healthCondition: '',
  riskLevel: '低',
  precautions: '',
  doctorSignature: '',
};

const emptyComplete: CompleteForm = {
  notes: '',
  abnormalRecord: '',
};

const workflowSteps = [
  { key: 'approved', label: '已审批' },
  { key: 'pre_surgery', label: '术前评估' },
  { key: 'executing', label: '执行中' },
  { key: 'completed', label: '已完成' },
];

function ElapsedTime({ startedAt }: { startedAt: string }) {
  const [elapsed, setElapsed] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    const update = () => {
      const start = new Date(startedAt).getTime();
      const diff = Date.now() - start;
      const hours = Math.floor(diff / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setElapsed(
        `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
      );
    };
    update();
    timerRef.current = setInterval(update, 1000);
    return () => clearInterval(timerRef.current);
  }, [startedAt]);

  return (
    <div className="flex items-center gap-2 text-sm">
      <Clock className="w-4 h-4 text-primary-600" />
      <span className="font-mono text-primary-700 font-medium">{elapsed}</span>
    </div>
  );
}

function WorkflowIndicator({ status, hasPreSurgery }: { status: string; hasPreSurgery: boolean }) {
  const getStepIndex = () => {
    if (status === 'completed') return 3;
    if (status === 'executing') return 2;
    if (status === 'pre_surgery' || hasPreSurgery) return 1;
    if (status === 'approved') return 0;
    return 0;
  };

  const currentIndex = getStepIndex();

  return (
    <div className="flex items-center gap-1 py-2">
      {workflowSteps.map((step, idx) => (
        <div key={step.key} className="flex items-center flex-1">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <div
              className={`w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0 ${
                idx <= currentIndex
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-200 text-slate-400'
              }`}
            >
              {idx < currentIndex ? <Check className="w-3 h-3" /> : idx + 1}
            </div>
            <span
              className={`text-xs truncate ${
                idx <= currentIndex ? 'text-primary-700 font-medium' : 'text-slate-400'
              }`}
            >
              {step.label}
            </span>
          </div>
          {idx < workflowSteps.length - 1 && (
            <div
              className={`flex-1 h-0.5 mx-1 ${
                idx < currentIndex ? 'bg-primary-500' : 'bg-slate-200'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function ExecutionPage() {
  const [searchParams] = useSearchParams();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [preSurgeryModal, setPreSurgeryModal] = useState<number | null>(null);
  const [preSurgeryForm, setPreSurgeryForm] = useState<PreSurgeryForm>(emptyPreSurgery);
  const [completeModal, setCompleteModal] = useState<number | null>(null);
  const [completeForm, setCompleteForm] = useState<CompleteForm>(emptyComplete);
  const [actioning, setActioning] = useState<number | null>(null);

  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const targetAppointmentId = searchParams.get('appointmentId');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [apptsRes, execsRes] = await Promise.all([
        api.get<Appointment[]>('/appointments?status=approved,pre_surgery,executing'),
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
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (targetAppointmentId && !loading) {
      const id = Number(targetAppointmentId);
      const el = cardRefs.current[id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [targetAppointmentId, loading, appointments, executions]);

  const getExecution = (appointmentId: number) => executions.find((e) => e.appointmentId === appointmentId);

  const pendingAppointments = appointments.filter(
    (a) => a.status === 'pre_surgery' || a.status === 'approved'
  );
  const executingAppointments = appointments.filter((a) => a.status === 'executing');

  const handlePreSurgery = async () => {
    if (!preSurgeryModal || !preSurgeryForm.healthCondition.trim() || !preSurgeryForm.doctorSignature.trim()) return;
    setActioning(preSurgeryModal);
    try {
      await api.post(`/executions/${preSurgeryModal}/pre-surgery`, preSurgeryForm);
      setPreSurgeryModal(null);
      setPreSurgeryForm(emptyPreSurgery);
      fetchData();
    } catch {
    } finally {
      setActioning(null);
    }
  };

  const handleStart = async (appointmentId: number) => {
    setActioning(appointmentId);
    try {
      await api.post(`/executions/${appointmentId}/start`);
      fetchData();
    } catch {
    } finally {
      setActioning(null);
    }
  };

  const handleComplete = async () => {
    if (!completeModal || !completeForm.notes.trim()) return;
    setActioning(completeModal);
    try {
      await api.post(`/executions/${completeModal}/complete`, completeForm);
      setCompleteModal(null);
      setCompleteForm(emptyComplete);
      fetchData();
    } catch {
    } finally {
      setActioning(null);
    }
  };

  const isHighlighted = (id: number) => targetAppointmentId && Number(targetAppointmentId) === id;

  const renderCardBase = (apt: Appointment, exec: Execution | undefined) => {
    const hasPreSurgery = !!exec?.preSurgeryAssessment;
    return (
      <>
        <WorkflowIndicator status={apt.status} hasPreSurgery={hasPreSurgery} />
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="font-medium text-slate-800">
              {apt.customerName} - {apt.projectName}
            </div>
            <div className="flex items-center gap-4 text-sm text-slate-500">
              <span>{apt.date}</span>
              <span>{apt.startTime} - {apt.endTime}</span>
              {apt.roomName && <span>{apt.roomName}</span>}
            </div>
          </div>
          <span
            className={`text-xs px-2 py-1 rounded-full font-medium ${
              apt.status === 'approved'
                ? 'bg-green-100 text-green-700'
                : apt.status === 'pre_surgery'
                ? 'bg-blue-100 text-blue-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {apt.status === 'approved' ? '已审批' : apt.status === 'pre_surgery' ? '术前评估' : '执行中'}
          </span>
        </div>
      </>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="font-serif text-2xl">项目执行</h1>
        {[1, 2].map((s) => (
          <div key={s} className="space-y-3">
            <div className="h-6 bg-slate-200 rounded w-32 animate-pulse" />
            <div className="bg-white rounded-xl shadow-sm p-5 space-y-3 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-4 bg-slate-200 rounded w-2/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="font-serif text-2xl">项目执行</h1>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-700">待执行项目</h2>
        {pendingAppointments.length === 0 ? (
          <div className="text-center py-10 text-slate-400">暂无待执行项目</div>
        ) : (
          <div className="space-y-3">
            {pendingAppointments.map((apt) => {
              const exec = getExecution(apt.id);
              const hasPreSurgery = !!exec?.preSurgeryAssessment;
              const highlighted = isHighlighted(apt.id);

              return (
                <div
                  key={apt.id}
                  ref={(el) => { cardRefs.current[apt.id] = el; }}
                  className={`bg-white rounded-xl shadow-sm p-5 space-y-3 transition-all duration-300 ${
                    highlighted ? 'ring-2 ring-primary-500 ring-offset-2 shadow-md' : ''
                  }`}
                >
                  {renderCardBase(apt, exec)}

                  <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
                    {apt.status === 'approved' && !hasPreSurgery && (
                      <button
                        onClick={() => setPreSurgeryModal(apt.id)}
                        className="flex items-center gap-2 px-4 py-2 bg-primary-700 text-white text-sm rounded-lg hover:bg-primary-800 transition-colors"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        术前评估
                      </button>
                    )}
                    {hasPreSurgery && apt.status !== 'executing' && (
                      <button
                        onClick={() => handleStart(apt.id)}
                        disabled={actioning === apt.id}
                        className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                      >
                        <Play className="w-4 h-4" />
                        开始执行
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-700">执行中项目</h2>
        {executingAppointments.length === 0 ? (
          <div className="text-center py-10 text-slate-400">暂无执行中项目</div>
        ) : (
          <div className="space-y-3">
            {executingAppointments.map((apt) => {
              const exec = getExecution(apt.id);
              const highlighted = isHighlighted(apt.id);

              return (
                <div
                  key={apt.id}
                  ref={(el) => { cardRefs.current[apt.id] = el; }}
                  className={`bg-white rounded-xl shadow-sm p-5 space-y-3 border-l-4 border-primary-500 transition-all duration-300 ${
                    highlighted ? 'ring-2 ring-primary-500 ring-offset-2 shadow-md' : ''
                  }`}
                >
                  <WorkflowIndicator status={apt.status} hasPreSurgery={true} />
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <div className="font-medium text-slate-800">
                        {apt.customerName} - {apt.projectName}
                      </div>
                      <div className="flex items-center gap-4 text-sm text-slate-500">
                        <span>{apt.date}</span>
                        <span>{apt.startTime} - {apt.endTime}</span>
                        {apt.roomName && <span>{apt.roomName}</span>}
                      </div>
                    </div>
                    {exec?.startedAt && <ElapsedTime startedAt={exec.startedAt} />}
                  </div>

                  <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => setCompleteModal(apt.id)}
                      disabled={actioning === apt.id}
                      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      完成执行
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {preSurgeryModal !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-800">术前评估</h3>
              <button onClick={() => { setPreSurgeryModal(null); setPreSurgeryForm(emptyPreSurgery); }}>
                <X className="w-5 h-5 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">顾客健康状况 <span className="text-red-500">*</span></label>
                <textarea
                  value={preSurgeryForm.healthCondition}
                  onChange={(e) => setPreSurgeryForm((f) => ({ ...f, healthCondition: e.target.value }))}
                  rows={3}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">手术风险评估</label>
                <select
                  value={preSurgeryForm.riskLevel}
                  onChange={(e) => setPreSurgeryForm((f) => ({ ...f, riskLevel: e.target.value as '低' | '中' | '高' }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="低">低</option>
                  <option value="中">中</option>
                  <option value="高">高</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">注意事项</label>
                <textarea
                  value={preSurgeryForm.precautions}
                  onChange={(e) => setPreSurgeryForm((f) => ({ ...f, precautions: e.target.value }))}
                  rows={3}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">医师签字 <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={preSurgeryForm.doctorSignature}
                  onChange={(e) => setPreSurgeryForm((f) => ({ ...f, doctorSignature: e.target.value }))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="请输入医师姓名"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => { setPreSurgeryModal(null); setPreSurgeryForm(emptyPreSurgery); }}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handlePreSurgery}
                disabled={!preSurgeryForm.healthCondition.trim() || !preSurgeryForm.doctorSignature.trim() || actioning === preSurgeryModal}
                className="px-4 py-2 bg-primary-700 text-white text-sm rounded-lg hover:bg-primary-800 disabled:opacity-50 transition-colors"
              >
                提交评估
              </button>
            </div>
          </div>
        </div>
      )}

      {completeModal !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-800">完成执行</h3>
              <button onClick={() => { setCompleteModal(null); setCompleteForm(emptyComplete); }}>
                <X className="w-5 h-5 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">执行备注 <span className="text-red-500">*</span></label>
                <textarea
                  value={completeForm.notes}
                  onChange={(e) => setCompleteForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={3}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">异常记录 <span className="text-slate-400">(选填)</span></label>
                <textarea
                  value={completeForm.abnormalRecord}
                  onChange={(e) => setCompleteForm((f) => ({ ...f, abnormalRecord: e.target.value }))}
                  rows={3}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => { setCompleteModal(null); setCompleteForm(emptyComplete); }}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleComplete}
                disabled={!completeForm.notes.trim() || actioning === completeModal}
                className="px-4 py-2 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
              >
                确认完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
