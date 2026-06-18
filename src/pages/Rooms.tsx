import { useState, useEffect } from 'react';
import { Pencil, Trash2, Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import type { Room } from '@/lib/types';

const statusConfig: Record<Room['status'], { label: string; color: string }> = {
  available: { label: '可用', color: 'bg-green-100 text-green-700' },
  maintenance: { label: '维护中', color: 'bg-amber-100 text-amber-700' },
  disabled: { label: '已停用', color: 'bg-red-100 text-red-700' },
};

const toggleTarget: Record<Room['status'], Room['status']> = {
  available: 'disabled',
  maintenance: 'available',
  disabled: 'available',
};

interface RoomForm {
  name: string;
  equipment: string;
  floor: number;
  status: Room['status'];
}

const emptyForm: RoomForm = { name: '', equipment: '', floor: 1, status: 'available' };

export default function Rooms() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<RoomForm>(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const fetchRooms = async () => {
    setLoading(true);
    try {
      const data = await api.get<Room[]>('/rooms');
      setRooms(data);
    } catch {
      setRooms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRooms(); }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (room: Room) => {
    setEditingId(room.id);
    setForm({ name: room.name, equipment: room.equipment, floor: room.floor, status: room.status });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (editingId) {
      await api.put(`/rooms/${editingId}`, form);
    } else {
      await api.post('/rooms', form);
    }
    setModalOpen(false);
    fetchRooms();
  };

  const handleToggleStatus = async (room: Room) => {
    await api.put(`/rooms/${room.id}`, { ...room, status: toggleTarget[room.status] });
    fetchRooms();
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    await api.del(`/rooms/${deleteId}`);
    setDeleteId(null);
    fetchRooms();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-serif text-2xl">操作室管理</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary-700 text-white px-4 py-2 rounded-lg hover:bg-primary-800 transition-colors">
          <Plus className="w-4 h-4" />
          新建操作室
        </button>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {loading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white rounded-xl shadow-sm p-6 animate-pulse">
                <div className="h-5 bg-slate-200 rounded w-1/3 mb-3" />
                <div className="h-4 bg-slate-200 rounded w-1/4 mb-4" />
                <div className="flex gap-2 mb-4">
                  <div className="h-6 bg-slate-200 rounded-full w-16" />
                  <div className="h-6 bg-slate-200 rounded-full w-20" />
                  <div className="h-6 bg-slate-200 rounded-full w-14" />
                </div>
                <div className="h-5 bg-slate-200 rounded w-1/4" />
              </div>
            ))
          : rooms.map((room) => {
              const sc = statusConfig[room.status];
              return (
                <div key={room.id} className="bg-white rounded-xl shadow-sm p-6">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-lg">{room.name}</h2>
                    <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{room.floor}F</span>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {room.equipment.split(',').map((eq, idx) => (
                      <span key={idx} className="bg-slate-100 rounded-full px-3 py-1 text-xs">{eq.trim()}</span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className={`text-xs rounded-full px-3 py-1 ${sc.color}`}>{sc.label}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(room)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-primary-700 transition-colors">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleToggleStatus(room)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-primary-700 transition-colors">
                        <span className="text-xs font-medium">{room.status === 'available' ? '停用' : '启用'}</span>
                      </button>
                      <button onClick={() => setDeleteId(room.id)} className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-red-600 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setModalOpen(false)}>
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-lg">{editingId ? '编辑操作室' : '新建操作室'}</h2>
              <button onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-slate-100 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">名称</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">设备（逗号分隔）</label>
                <input type="text" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">楼层</label>
                <input type="number" value={form.floor} onChange={(e) => setForm({ ...form, floor: Number(e.target.value) })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">状态</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Room['status'] })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="available">可用</option>
                  <option value="maintenance">维护中</option>
                  <option value="disabled">已停用</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">取消</button>
              <button onClick={handleSave} className="px-4 py-2 text-sm bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors">保存</button>
            </div>
          </div>
        </div>
      )}

      {deleteId != null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setDeleteId(null)}>
          <div className="bg-white rounded-xl shadow-lg w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-semibold text-lg mb-2">确认删除</h2>
            <p className="text-sm text-slate-600 mb-6">确定要删除该操作室吗？此操作不可撤销。</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">取消</button>
              <button onClick={handleDelete} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">删除</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
