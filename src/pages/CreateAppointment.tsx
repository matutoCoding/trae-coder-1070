import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Customer, Project, Room, RoomRecommendation } from '@/lib/types';

const steps = ['选择信息', '选择时间', '分配操作室'];

function generateTimeSlots(): string[] {
  const slots: string[] = [];
  for (let h = 8; h < 20; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
    slots.push(`${String(h).padStart(2, '0')}:30`);
  }
  return slots;
}

const timeSlots = generateTimeSlots();

export default function CreateAppointment() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<RoomRecommendation[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    api.get<Customer[]>('/customers').then(setCustomers).catch(() => {});
    api.get<Project[]>('/projects').then(setProjects).catch(() => {});
  }, []);

  const selectedProject = projects.find((p) => p.id === Number(projectId));

  const getEndTime = (start: string, duration: number): string => {
    const [h, m] = start.split(':').map(Number);
    const totalMinutes = h * 60 + m + duration;
    const eh = Math.floor(totalMinutes / 60);
    const em = totalMinutes % 60;
    return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
  };

  const getAvailableSlots = (): string[] => {
    if (!selectedProject) return timeSlots;
    return timeSlots.filter((slot) => {
      const [h] = slot.split(':').map(Number);
      const endMinutes = h * 60 + selectedProject.durationMinutes;
      return endMinutes <= 20 * 60;
    });
  };

  const isSlotBooked = (slot: string): boolean => {
    if (!selectedProject) return bookedSlots.includes(slot);
    const slotMinutes = parseInt(slot.split(':')[0]) * 60 + parseInt(slot.split(':')[1]);
    return bookedSlots.some((booked) => {
      const bookedStart = parseInt(booked.split(':')[0]) * 60 + parseInt(booked.split(':')[1]);
      const bookedEnd = bookedStart + selectedProject.durationMinutes;
      return slotMinutes >= bookedStart && slotMinutes < bookedEnd;
    });
  };

  useEffect(() => {
    if (date && projectId && step >= 1) {
      api.get<string[]>(`/appointments/slots?date=${date}&projectId=${projectId}`)
        .then(setBookedSlots)
        .catch(() => setBookedSlots([]));
    }
  }, [date, projectId, step]);

  useEffect(() => {
    if (step === 2 && date && startTime && projectId) {
      setLoading(true);
      api.post<RoomRecommendation[]>('/allocation/recommend', {
        date,
        startTime,
        projectId: Number(projectId),
      })
        .then((recs) => {
          setRecommendations(recs);
          if (recs.length > 0) {
            setSelectedRoomId(recs[0].room.id);
          }
        })
        .catch(() => setRecommendations([]))
        .finally(() => setLoading(false));
    }
  }, [step, date, startTime, projectId]);

  const validateStep = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (step === 0) {
      if (!customerId) newErrors.customerId = '请选择客户';
      if (!projectId) newErrors.projectId = '请选择项目';
      if (!date) newErrors.date = '请选择日期';
    } else if (step === 1) {
      if (!startTime) newErrors.startTime = '请选择时间';
    } else if (step === 2) {
      if (!selectedRoomId) newErrors.roomId = '请选择操作室';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(s + 1, 2));
  };

  const handlePrev = () => {
    setStep((s) => Math.max(s - 1, 0));
  };

  const handleSubmit = async () => {
    if (!validateStep()) return;
    setSubmitting(true);
    try {
      await api.post('/appointments', {
        customerId: Number(customerId),
        projectId: Number(projectId),
        date,
        startTime,
        endTime: selectedProject ? getEndTime(startTime, selectedProject.durationMinutes) : startTime,
        roomId: selectedRoomId,
      });
      navigate('/appointments');
    } catch {
      setErrors({ submit: '创建预约失败，请重试' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl">创建预约</h1>

      <div className="flex items-center gap-2">
        {steps.map((label, i) => (
          <div key={i} className="flex items-center flex-1">
            <div
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium w-full',
                i < step
                  ? 'bg-primary-700 text-white'
                  : i === step
                  ? 'bg-primary-100 text-primary-800 border border-primary-300'
                  : 'bg-slate-100 text-slate-400'
              )}
            >
              <span
                className={cn(
                  'w-6 h-6 rounded-full flex items-center justify-center text-xs',
                  i < step
                    ? 'bg-white text-primary-700'
                    : i === step
                    ? 'bg-primary-700 text-white'
                    : 'bg-slate-300 text-slate-500'
                )}
              >
                {i + 1}
              </span>
              {label}
            </div>
            {i < steps.length - 1 && (
              <ChevronRight className="w-4 h-4 text-slate-300 mx-1 shrink-0" />
            )}
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">选择客户</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className={cn(
                  'w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500',
                  errors.customerId ? 'border-red-300' : 'border-slate-200'
                )}
              >
                <option value="">请选择客户</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} - {c.phone}
                  </option>
                ))}
              </select>
              {errors.customerId && <p className="text-red-500 text-xs mt-1">{errors.customerId}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">选择项目</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={cn(
                  'w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500',
                  errors.projectId ? 'border-red-300' : 'border-slate-200'
                )}
              >
                <option value="">请选择项目</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.durationMinutes}分钟) - {p.category}
                  </option>
                ))}
              </select>
              {errors.projectId && <p className="text-red-500 text-xs mt-1">{errors.projectId}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">选择日期</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={cn(
                  'w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500',
                  errors.date ? 'border-red-300' : 'border-slate-200'
                )}
              />
              {errors.date && <p className="text-red-500 text-xs mt-1">{errors.date}</p>}
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-3">选择时间</label>
            {errors.startTime && <p className="text-red-500 text-xs mb-3">{errors.startTime}</p>}
            <div className="grid grid-cols-6 gap-2">
              {getAvailableSlots().map((slot) => {
                const booked = isSlotBooked(slot);
                const selected = startTime === slot;
                return (
                  <button
                    key={slot}
                    disabled={booked}
                    onClick={() => setStartTime(slot)}
                    className={cn(
                      'px-3 py-2 rounded-lg text-sm border transition-colors',
                      booked
                        ? 'bg-slate-100 text-slate-300 border-slate-100 cursor-not-allowed'
                        : selected
                        ? 'bg-primary-700 text-white border-primary-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-primary-300'
                    )}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
            {selectedProject && startTime && (
              <p className="text-sm text-slate-500 mt-3">
                预计时段: {startTime} - {getEndTime(startTime, selectedProject.durationMinutes)}（{selectedProject.durationMinutes}分钟）
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-3">推荐操作室</label>
            {errors.roomId && <p className="text-red-500 text-xs mb-3">{errors.roomId}</p>}
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-24 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : recommendations.length === 0 ? (
              <p className="text-slate-400 text-sm">暂无可用操作室推荐</p>
            ) : (
              <div className="space-y-3">
                {recommendations.map((rec, idx) => (
                  <div
                    key={rec.room.id}
                    onClick={() => setSelectedRoomId(rec.room.id)}
                    className={cn(
                      'border rounded-lg p-4 cursor-pointer transition-colors',
                      selectedRoomId === rec.room.id
                        ? 'border-primary-500 bg-primary-50'
                        : idx === 0
                        ? 'border-accent-500 bg-accent-50/30'
                        : 'border-slate-200 hover:border-primary-300'
                    )}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-800">{rec.room.name}</span>
                        {idx === 0 && (
                          <span className="flex items-center gap-1 px-2 py-0.5 bg-accent-500 text-white text-xs rounded-full">
                            <Star className="w-3 h-3" />
                            推荐
                          </span>
                        )}
                      </div>
                      <span className="text-sm text-slate-500">{rec.room.floor}层</span>
                    </div>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            rec.score >= 80 ? 'bg-green-500' : rec.score >= 50 ? 'bg-amber-500' : 'bg-red-500'
                          )}
                          style={{ width: `${rec.score}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium text-slate-600">{rec.score}%</span>
                    </div>
                    <p className="text-xs text-slate-500">{rec.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {errors.submit && (
        <div className="bg-red-50 text-red-600 px-4 py-2 rounded-lg text-sm">{errors.submit}</div>
      )}

      <div className="flex justify-between">
        <button
          onClick={handlePrev}
          disabled={step === 0}
          className={cn(
            'flex items-center gap-1 px-4 py-2 rounded-lg text-sm transition-colors',
            step === 0
              ? 'text-slate-300 cursor-not-allowed'
              : 'text-slate-600 hover:bg-slate-100'
          )}
        >
          <ChevronLeft className="w-4 h-4" />
          上一步
        </button>

        {step < 2 ? (
          <button
            onClick={handleNext}
            className="flex items-center gap-1 bg-primary-700 text-white px-4 py-2 rounded-lg text-sm hover:bg-primary-800 transition-colors"
          >
            下一步
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className={cn(
              'px-6 py-2 rounded-lg text-sm font-medium transition-colors',
              submitting
                ? 'bg-primary-300 text-white cursor-not-allowed'
                : 'bg-primary-700 text-white hover:bg-primary-800'
            )}
          >
            {submitting ? '提交中...' : '提交预约'}
          </button>
        )}
      </div>
    </div>
  );
}
