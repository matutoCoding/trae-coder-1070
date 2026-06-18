export type UserRole = 'admin' | 'consultant' | 'doctor' | 'dean' | 'receptionist';

export interface User {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}

export interface Room {
  id: number;
  name: string;
  equipment: string;
  floor: number;
  status: 'available' | 'maintenance' | 'disabled';
  createdAt: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  notes: string;
}

export interface Project {
  id: number;
  name: string;
  durationMinutes: number;
  category: string;
  description: string;
}

export type AppointmentStatus = 'pending_approval' | 'approved' | 'rejected' | 'pre_surgery' | 'executing' | 'completed' | 'cancelled';

export interface Appointment {
  id: number;
  customerId: number;
  customerName: string;
  projectId: number;
  projectName: string;
  roomId: number | null;
  roomName: string | null;
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  allocationReason: string | null;
  createdBy: number;
  createdAt: string;
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ApprovalSource = 'approvals_page' | 'detail_page' | 'api' | 'batch';

export interface Approval {
  id: number;
  appointmentId: number;
  userId: number;
  userName: string;
  role: 'consultant' | 'doctor' | 'dean';
  status: ApprovalStatus;
  comment: string | null;
  source: ApprovalSource;
  failReason: string | null;
  createdAt: string;
  appointmentDate?: string;
  customerName?: string;
  projectName?: string;
}

export type ExecutionStatus = 'pre_surgery' | 'executing' | 'completed';

export interface Execution {
  id: number;
  appointmentId: number;
  preSurgeryAssessment: string | null;
  doctorSignature: string | null;
  startedAt: string | null;
  completedAt: string | null;
  notes: string | null;
  status: ExecutionStatus;
  customerName?: string;
  projectName?: string;
  roomName?: string;
  appointmentDate?: string;
  startTime?: string;
  endTime?: string;
}

export interface RoomRecommendation {
  room: Room;
  score: number;
  reason: string;
}

export interface DashboardStats {
  todayAppointments: Appointment[];
  pendingApprovals: Approval[];
  roomOccupancy: number;
  upcomingAppointments: Appointment[];
}
