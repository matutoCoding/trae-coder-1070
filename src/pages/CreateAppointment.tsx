import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Star, AlertTriangle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Customer, Project, Room, RoomRecommendation, Appointment } from '@/lib/types';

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

const timeToMinutes = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const hasOverlap = (
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean => {
  return startA < endB && startB < endA;
};

export default function CreateAppointment() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [dayAppointments, setDayAppointments] = useState<Appointment[]>([]);
  const [recommendations, setRecommendations] = useState<RoomRecommendation[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [slotsLoading, setSlotsLoading] = useState(false);

  useEffect(() => {
    api.get<Customer[]>('/customers').then(setCustomers).catch(() => {});
    api.get<Project[]>('/projects').then(setProjects).catch(() => {});
    api.get<Room[]>('/rooms').then(setRooms).catch(() => {});
  }, []);

  const selectedProject = projects.find((p) => p.id === Number(projectId));
  const activeRooms = useMemo(() => rooms.filter((r) => r.status === 'available'), [rooms]);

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

  useEffect(() => {
    if (date && step >= 1) {
      setSlotsLoading(true);
      api.get<Appointment[]>(`/appointments?date=${date}`)
        .then((appts) => {
          const filtered = appts.filter(
            (a) => a.status !== 'cancelled' && a.status !== 'rejected'
          );
          setDayAppointments(filtered);
        })
        .catch(() => setDayAppointments([]))
        .finally(() => setSlotsLoading(false));
    } else {
      setDayAppointments([]);
    }
  }, [date, step]);

  const isSlotFullyOccupied = (slot: string): boolean => {
    if (!selectedProject || activeRooms.length === 0) return true;
    const slotStart = timeToMinutes(slot);
    const slotEnd = slotStart + selectedProject.durationMinutes;
    const busyRoomIds = new Set<number>();

    for (const appt of dayAppointments) {
      if (!appt.roomId) continue;
      const apptStart = timeToMinutes(appt.startTime);
      const apptEnd = timeToMinutes(appt.endTime);
      if (hasOverlap(slotStart, slotEnd, apptStart, apptEnd)) {
        busyRoomIds.add(appt.roomId);
      }
    }

    const freeRoomCount = activeRooms.filter((r) => !busyRoomIds.has(r.id)).length;
    return freeRoomCount === 0;
  };

  const isRoomAvailable = (roomId: number): boolean => {
    if (!selectedProject) return false;
    const slotStart = timeToMinutes(startTime);
    const slotEnd = slotStart + selectedProject.durationMinutes;

    for (const appt of dayAppointments) {
      if (appt.roomId !== roomId) continue;
      const apptStart = timeToMinutes(appt.startTime);
      const apptEnd = timeToMinutes(appt.endTime);
      if (hasOverlap(slotStart, slotEnd, apptStart, apptEnd)) {
        return false;
      }
    }
    return true;
  };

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
          } else {
            setSelectedRoomId(null);
          }
        })
        .catch(() => {
          setRecommendations([]);
          setSelectedRoomId(null);
        })
        .finally(() => setLoading(false));
    }
  }, [step, date, startTime, projectId]);

  const noRoomsAvailable = step === 2 && !loading && recommendations.length === 0;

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
      if (recommendations.length === 0 && !loading) {
        newErrors.roomId = '该时段无可用操作室';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    if (step === 1 && startTime) {
      if (isSlotFullyOccupied(startTime)) {
        setErrors({ startTime: '该时段所有操作室均已被占用，请选择其他时间' });
        return;
      }
    }
    setStep((s) => Math.min(s + 1, 2));
  };

  const handlePrev = () => {
    setStep((s) => Math.max(s - 1, 0));
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!validateStep()) return;
    if (recommendations.length === 0) return;

    const endTime = selectedProject ? getEndTime(startTime, selectedProject.durationMinutes) : startTime;

    try {
      const conflictCheck = await api.post<{ hasAvailableRoom: boolean; availableRoomCount: number }>('/appointments/check-conflict', {
        date,
        startTime,
        endTime,
      });

      if (!conflictCheck.hasAvailableRoom || conflictCheck.availableRoomCount === 0) {
        setErrors({ submit: '该时段所有操作室均已被占用，请更换时间' });
        return;
      }

      if (selectedRoomId && !isRoomAvailable(selectedRoomId)) {
        setErrors({ submit: '所选操作室在该时段已被占用，请重新选择' });
        return;
      }
    } catch (err: any) {
      setErrors({ submit: err?.message || '冲突检查失败，请重试' });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/appointments', {
        customerId: Number(customerId),
        projectId: Number(projectId),
        date,
        startTime,
        endTime,
        roomId: selectedRoomId,
      });
      navigate('/appointments');
    } catch (err: any) {
      setErrors({ submit: err?.message || '创建预约失败，请重试' });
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
                onChange={(e) => { setCustomerId(e.target.value); setStartTime(''); setRecommendations([]); setSelectedRoomId(null); }}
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
                onChange={(e) => { setProjectId(e.target.value); setStartTime(''); setRecommendations([]); setSelectedRoomId(null); }}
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
                onChange={(e) => { setDate(e.target.value); setStartTime(''); setRecommendations([]); setSelectedRoomId(null); }}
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
            {slotsLoading ? (
              <div className="grid grid-cols-6 gap-2">
                {getAvailableSlots().map((slot) => (
                  <div
                    key={slot}
                    className="px-3 py-2 rounded-lg text-sm border border-slate-100 bg-slate-50 text-slate-300 animate-pulse"
                  >
                    {slot}
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-2">
                {getAvailableSlots().map((slot) => {
                  const fullyOccupied = isSlotFullyOccupied(slot);
                  const selected = startTime === slot;
                  const disabled = fullyOccupied;
                  return (
                    <button
                      key={slot}
                      disabled={disabled}
                      onClick={() => setStartTime(slot)}
                      className={cn(
                        'px-3 py-2 rounded-lg text-sm border transition-colors',
                        disabled
                          ? 'bg-slate-100 text-slate-400 border-slate-100 opacity-50 cursor-not-allowed'
                          : selected
                          ? 'bg-primary-700 text-white border-primary-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-primary-300 hover:bg-primary-50'
                      )}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
            {selectedProject && startTime && (
              <p className="text-sm text-slate-500 mt-3">
                预计时段: {startTime} - {getEndTime(startTime, selectedProject.durationMinutes)}（{selectedProject.durationMinutes}分钟）
              </p>
            )}
            <p className="text-xs text-slate-400 mt-2">
              灰色时段表示该时段所有操作室均已被占用
            </p>
          </div>
        )}

        {step === 2 && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-3">推荐操作室</label>
            {errors.roomId && <p className="text-red-500 text-xs mb-3">{errors.roomId}</p>}

            {noRoomsAvailable && (
              <div className="mb-4 flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
                <div className="space-y-1">
                  <p className="font-medium text-sm">该时段所有操作室均已被占用，请更换时间</p>
                  <p className="text-xs text-red-600">请返回上一步选择其他日期或时间段</p>
                </div>
              </div>
            )}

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
            disabled={submitting || noRoomsAvailable}
            className={cn(
              'px-6 py-2 rounded-lg text-sm font-medium transition-colors',
              submitting || noRoomsAvailable
                ? 'bg-slate-300 text-white cursor-not-allowed'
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
