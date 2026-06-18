## 1. 架构设计

```mermaid
flowchart TB
    subgraph Frontend["前端层"]
        R["React 18"]
        TW["Tailwind CSS"]
        ZS["Zustand 状态管理"]
        RR["React Router"]
    end

    subgraph Backend["后端层"]
        EX["Express.js"]
        MW["中间件层"]
        BS["业务服务层"]
    end

    subgraph Data["数据层"]
        DB["SQLite"]
        FS["文件存储"]
    end

    R --> RR
    R --> ZS
    R --> TW
    RR -->|API调用| EX
    EX --> MW
    MW --> BS
    BS --> DB
    BS --> FS
```

## 2. 技术说明

- 前端：React@18 + TailwindCSS@3 + Zustand + React Router + Vite
- 初始化工具：vite-init
- 后端：Express@4 + TypeScript（ESM格式）
- 数据库：SQLite（better-sqlite3），适合单机部署场景

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| /login | 登录页 |
| / | 仪表盘首页 |
| /rooms | 操作室管理 |
| /schedule | 排程看板 |
| /appointments | 预约列表 |
| /appointments/create | 创建预约 |
| /appointments/:id | 预约详情 |
| /approvals | 会签审批 |
| /execution | 项目执行 |
| /archive | 执行归档 |

## 4. API定义

### 4.1 认证

```typescript
POST /api/auth/login
  Request: { username: string; password: string }
  Response: { token: string; user: { id: number; name: string; role: "admin" | "consultant" | "doctor" | "dean" | "receptionist" } }

GET /api/auth/me
  Response: { id: number; name: string; role: string }
```

### 4.2 操作室

```typescript
GET /api/rooms
  Response: Room[]

POST /api/rooms
  Request: { name: string; equipment: string; floor: number; status: "available" | "maintenance" | "disabled" }
  Response: Room

PUT /api/rooms/:id
  Request: Partial<Room>
  Response: Room

DELETE /api/rooms/:id
  Response: { success: boolean }

GET /api/rooms/:id/schedule?date=YYYY-MM-DD
  Response: { roomId: number; slots: { start: string; end: string; status: string; appointmentId?: number }[] }

type Room = {
  id: number;
  name: string;
  equipment: string;
  floor: number;
  status: "available" | "maintenance" | "disabled";
  createdAt: string;
}
```

### 4.3 预约

```typescript
GET /api/appointments?status=pending&date=YYYY-MM-DD
  Response: Appointment[]

POST /api/appointments
  Request: {
    customerId: number;
    projectId: number;
    date: string;
    startTime: string;
    endTime: string;
    preferredRoomId?: number;
  }
  Response: Appointment & { recommendedRoom: Room; allocationReason: string }

PUT /api/appointments/:id/room
  Request: { roomId: number }
  Response: Appointment

type Appointment = {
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
  status: "pending_approval" | "approved" | "rejected" | "pre_surgery" | "executing" | "completed" | "cancelled";
  allocationReason: string | null;
  createdAt: string;
}
```

### 4.4 自动分配

```typescript
POST /api/allocation/recommend
  Request: { date: string; startTime: string; endTime: string; projectId: number }
  Response: { recommendedRooms: { room: Room; score: number; reason: string }[] }
```

### 4.5 会签审批

```typescript
GET /api/approvals?status=pending
  Response: Approval[]

POST /api/approvals/:appointmentId/approve
  Request: { role: "consultant" | "doctor" | "dean"; comment?: string }
  Response: { success: boolean; appointmentStatus: string }

POST /api/approvals/:appointmentId/reject
  Request: { role: "consultant" | "doctor" | "dean"; reason: string }
  Response: { success: boolean; appointmentStatus: string }

type Approval = {
  id: number;
  appointmentId: number;
  role: "consultant" | "doctor" | "dean";
  userId: number;
  userName: string;
  status: "pending" | "approved" | "rejected";
  comment: string | null;
  createdAt: string;
}
```

### 4.6 项目执行

```typescript
POST /api/executions/:appointmentId/pre-surgery
  Request: { assessmentData: string; doctorSignature: string }
  Response: { success: boolean }

POST /api/executions/:appointmentId/start
  Response: { success: boolean }

POST /api/executions/:appointmentId/complete
  Request: { notes?: string }
  Response: { success: boolean }

GET /api/executions?status=executing
  Response: Execution[]

type Execution = {
  id: number;
  appointmentId: number;
  preSurgeryAssessment: string | null;
  doctorSignature: string | null;
  startedAt: string | null;
  completedAt: string | null;
  notes: string | null;
  status: "pre_surgery" | "executing" | "completed";
}
```

### 4.7 仪表盘

```typescript
GET /api/dashboard/stats
  Response: {
    todayAppointments: number;
    pendingApprovals: number;
    roomOccupancy: number;
    upcomingAppointments: Appointment[];
  }
```

## 5. 服务端架构图

```mermaid
flowchart LR
    C["Controller\n路由处理"] --> S["Service\n业务逻辑"]
    S --> R["Repository\n数据访问"]
    R --> D["SQLite\n数据库"]
```

## 6. 数据模型

### 6.1 数据模型定义

```mermaid
erDiagram
    User {
        int id PK
        string name
        string username
        string password
        string role
        datetime createdAt
    }

    Room {
        int id PK
        string name
        string equipment
        int floor
        string status
        datetime createdAt
    }

    Customer {
        int id PK
        string name
        string phone
        string notes
        datetime createdAt
    }

    Project {
        int id PK
        string name
        int durationMinutes
        string category
        string description
    }

    Appointment {
        int id PK
        int customerId FK
        int projectId FK
        int roomId FK
        string date
        string startTime
        string endTime
        string status
        string allocationReason
        int createdBy FK
        datetime createdAt
    }

    Approval {
        int id PK
        int appointmentId FK
        int userId FK
        string role
        string status
        string comment
        datetime createdAt
    }

    Execution {
        int id PK
        int appointmentId FK
        string preSurgeryAssessment
        string doctorSignature
        datetime startedAt
        datetime completedAt
        string notes
        string status
    }

    Appointment ||--o{ Approval : "has"
    Appointment ||--|| Execution : "has"
    Appointment }o--|| Customer : "belongs to"
    Appointment }o--|| Project : "belongs to"
    Appointment }o--|| Room : "assigned to"
    Approval }o--|| User : "approved by"
```

### 6.2 数据定义语言

```sql
CREATE TABLE User (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'consultant', 'doctor', 'dean', 'receptionist')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE Room (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  equipment TEXT NOT NULL DEFAULT '',
  floor INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'maintenance', 'disabled')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE Customer (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE Project (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  durationMinutes INTEGER NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE Appointment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customerId INTEGER NOT NULL REFERENCES Customer(id),
  projectId INTEGER NOT NULL REFERENCES Project(id),
  roomId INTEGER REFERENCES Room(id),
  date TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK(status IN ('pending_approval', 'approved', 'rejected', 'pre_surgery', 'executing', 'completed', 'cancelled')),
  allocationReason TEXT,
  createdBy INTEGER NOT NULL REFERENCES User(id),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE Approval (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointmentId INTEGER NOT NULL REFERENCES Appointment(id),
  userId INTEGER NOT NULL REFERENCES User(id),
  role TEXT NOT NULL CHECK(role IN ('consultant', 'doctor', 'dean')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  comment TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE Execution (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointmentId INTEGER NOT NULL REFERENCES Appointment(id),
  preSurgeryAssessment TEXT,
  doctorSignature TEXT,
  startedAt TEXT,
  completedAt TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pre_surgery' CHECK(status IN ('pre_surgery', 'executing', 'completed'))
);

CREATE INDEX idx_appointment_date ON Appointment(date);
CREATE INDEX idx_appointment_room_date ON Appointment(roomId, date, startTime);
CREATE INDEX idx_approval_appointment ON Approval(appointmentId);
CREATE INDEX idx_approval_user ON Approval(userId);
CREATE INDEX idx_execution_appointment ON Execution(appointmentId);

INSERT INTO User (name, username, password, role) VALUES
  ('系统管理员', 'admin', 'admin123', 'admin'),
  ('张咨询师', 'consultant1', '123456', 'consultant'),
  ('李主诊', 'doctor1', '123456', 'doctor'),
  ('王院长', 'dean1', '123456', 'dean'),
  ('赵前台', 'receptionist1', '123456', 'receptionist');

INSERT INTO Room (name, equipment, floor, status) VALUES
  ('操作室A1', '激光仪、冷风机', 1, 'available'),
  ('操作室A2', '微针仪、消毒柜', 1, 'available'),
  ('操作室B1', '超声刀、监护仪', 2, 'available'),
  ('操作室B2', '光子嫩肤仪', 2, 'available'),
  ('操作室C1', '吸脂机、麻醉机', 3, 'available');

INSERT INTO Customer (name, phone, notes) VALUES
  ('陈女士', '13800001111', '过敏体质'),
  ('刘女士', '13800002222', ''),
  ('周先生', '13800003333', '首次到店');

INSERT INTO Project (name, durationMinutes, category, description) VALUES
  ('光子嫩肤', 60, '光电', '利用强脉冲光改善肤质'),
  ('超声刀紧致', 90, '光电', '聚焦超声提升紧致'),
  ('微针美塑', 45, '注射', '微针导入营养液'),
  ('玻尿酸填充', 30, '注射', '玻尿酸面部填充'),
  ('吸脂塑形', 120, '手术', '负压吸脂体雕');
```

## 7. 自动分配算法说明

### 碎片消除择优策略

系统在为预约分配操作室时，按以下优先级评分：

1. **连续性评分（权重40%）**：优先选择分配后该操作室空闲时段连续性最好的方案，减少碎片
2. **负载均衡评分（权重30%）**：优先选择当日预约数最少的操作室，均衡分配
3. **楼层偏好评分（权重20%）**：根据项目类型推荐对应楼层（手术类3楼、光电类1-2楼）
4. **设备匹配评分（权重10%）**：项目所需设备与操作室配置的匹配度

最终评分 = 0.4 × 连续性 + 0.3 × 负载均衡 + 0.2 × 楼层偏好 + 0.1 × 设备匹配，取评分最高的操作室推荐。
