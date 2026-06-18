import { useState, useEffect, useRef } from 'react';
import { api } from '@/lib/api';
import type { Room, Appointment, AppointmentStatus } from '@/lib/types';

interface ScheduleEntry {
  roomId: number;
  appointments: Appointment[];
}

const statusColor: Record<AppointmentStatus, string> = {
  pending_approval: 'bg-amber-200 border-amber-300',
  approved: 'bg-primary-200 border-primary-300',
  executing: 'bg-purple-200 border-purple-300',
  completed: 'bg-slate-200 border-slate-300',
  rejected: 'bg-red-200 border-red-300',
  pre_surgery: 'bg-blue-200 border-blue-300',
  cancelled: 'bg-slate-100 border-slate-200',
};

const roomStatusDot: Record<Room['status'], string> = {
  available: 'bg-green-500',
  maintenance: 'bg-amber-500',
  disabled: 'bg-red-500',
};

function toDateStr(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseHour(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h + m / 60;
}

export default function Schedule() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [schedules, setSchedules] = useState<ScheduleEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(toDateStr(new Date()));
  const [popup, setPopup] = useState<{ appointment: Appointment; rect: DOMRect } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const roomList = await api.get<Room[]>('/rooms');
      setRooms(roomList);
      const entries = await Promise.all(
        roomList.map(async (room) => {
          const appointments = await api.get<Appointment[]>(`/rooms/${room.id}/schedule?date=${date}`);
          return { roomId: room.id, appointments };
        })
      );
      setSchedules(entries);
    } catch {
      setRooms([]);
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [date]);

  const now = new Date();
  const currentHour = now.getHours() + now.getMinutes() / 60;
  const nowOffset = ((currentHour - 8) / 12) * 100;

  const hours = Array.from({ length: 13 }, (_, i) => i + 8);

  const handleBlockClick = (appt: Appointment, e: React.MouseEvent) => {
    e.stopPropagation();
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setPopup({ appointment: appt, rect });
  };

  useEffect(() => {
    const close = () => setPopup(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-serif text-2xl">排程看板</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
      </div>

      {loading ? (
        <div className="bg-white rounded-xl shadow-sm p-6 animate-pulse">
          <div className="h-10 bg-slate-200 rounded mb-4" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 bg-slate-100 rounded mb-2" />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden" ref={containerRef}>
          <div className="flex">
            <div className="w-40 shrink-0 border-r border-slate-200">
              <div className="h-10 border-b border-slate-200 flex items-center justify-center text-xs text-slate-500 font-medium">
                操作室
              </div>
              {rooms.map((room) => (
                <div key={room.id} className="h-16 border-b border-slate-100 flex items-center px-4 gap-2">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${roomStatusDot[room.status]}`} />
                  <span className="text-sm truncate">{room.name}</span>
                </div>
              ))}
            </div>

            <div className="flex-1 overflow-x-auto">
              <div className="relative" style={{ minWidth: '780px' }}>
                <div className="flex h-10 border-b border-slate-200">
                  {hours.map((h) => (
                    <div key={h} className="flex-1 border-l border-slate-200 flex items-start justify-center pt-1 text-xs text-slate-400">
                      {String(h).padStart(2, '0')}:00
                    </div>
                  ))}
                </div>

                {rooms.map((room) => {
                  const entry = schedules.find((s) => s.roomId === room.id);
                  const appts = entry?.appointments ?? [];
                  return (
                    <div key={room.id} className="relative h-16 border-b border-slate-100 bg-slate-50/50">
                      {hours.map((h) => (
                        <div key={h} className="absolute top-0 bottom-0 border-l border-slate-200" style={{ left: `${((h - 8) / 12) * 100}%` }} />
                      ))}
                      {appts.map((appt) => {
                        const start = parseHour(appt.startTime);
                        const end = parseHour(appt.endTime);
                        const left = ((start - 8) / 12) * 100;
                        const width = ((end - start) / 12) * 100;
                        const color = statusColor[appt.status] ?? 'bg-slate-200 border-slate-300';
                        return (
                          <div
                            key={appt.id}
                            className={`absolute top-1 bottom-1 rounded border cursor-pointer overflow-hidden ${color}`}
                            style={{ left: `${left}%`, width: `${width}%` }}
                            onClick={(e) => handleBlockClick(appt, e)}
                          >
                            <div className="px-1.5 py-0.5 truncate text-xs font-medium">
                              {appt.customerName} - {appt.projectName}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {nowOffset >= 0 && nowOffset <= 100 && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10 pointer-events-none"
                    style={{ left: `${nowOffset}%` }}
                  >
                    <div className="absolute -top-0.5 -left-1 w-2.5 h-2.5 bg-red-500 rounded-full" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {popup && (
        <div
          className="fixed z-50 bg-white rounded-xl shadow-lg border border-slate-200 p-4 w-64"
          style={{
            top: popup.rect.bottom + 8,
            left: Math.min(popup.rect.left, window.innerWidth - 280),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="font-semibold text-sm mb-2">{popup.appointment.customerName}</h3>
          <div className="space-y-1 text-xs text-slate-600">
            <p>项目：{popup.appointment.projectName}</p>
            <p>时间：{popup.appointment.startTime} - {popup.appointment.endTime}</p>
            <p>状态：{popup.appointment.status}</p>
            {popup.appointment.roomName && <p>操作室：{popup.appointment.roomName}</p>}
            {popup.appointment.allocationReason && <p>分配原因：{popup.appointment.allocationReason}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
