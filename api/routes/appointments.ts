import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { status, date } = req.query
  let sql = `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id`
  const params: unknown[] = []
  const conditions: string[] = []

  if (status) {
    const statuses = String(status).split(',').filter(s => s.trim())
    if (statuses.length === 1) {
      conditions.push('a.status = ?')
      params.push(statuses[0])
    } else {
      const placeholders = statuses.map(() => '?').join(',')
      conditions.push(`a.status IN (${placeholders})`)
      params.push(...statuses)
    }
  }
  if (date) {
    conditions.push('a.date = ?')
    params.push(date)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }
  sql += ' ORDER BY a.date DESC, a.startTime'

  const appointments = all(sql, params)
  res.json({ success: true, data: appointments })
})

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const { customerId, projectId, roomId, date, startTime, endTime, allocationReason } = req.body
  const authHeader = req.headers.authorization
  const createdBy = authHeader ? parseInt(authHeader.replace('Bearer ', ''), 10) : req.body.createdBy

  if (!customerId || !projectId || !date || !startTime || !endTime || !createdBy) {
    res.status(400).json({ success: false, error: '缺少必要参数' })
    return
  }

  run(
    'INSERT INTO Appointment (customerId, projectId, roomId, date, startTime, endTime, status, allocationReason, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [customerId, projectId, roomId || null, date, startTime, endTime, 'pending_approval', allocationReason || null, createdBy]
  )

  const appointment = dbGet('SELECT * FROM Appointment ORDER BY id DESC LIMIT 1') as Record<string, unknown> | undefined
  const appointmentId = appointment?.id

  const roles: string[] = ['consultant', 'doctor', 'dean']
  for (const role of roles) {
    const user = dbGet('SELECT * FROM User WHERE role = ? LIMIT 1', [role]) as Record<string, unknown> | undefined
    if (user) {
      run(
        'INSERT INTO Approval (appointmentId, userId, role, status) VALUES (?, ?, ?, ?)',
        [appointmentId, user.id, role, 'pending']
      )
    }
  }

  const result = dbGet(
    `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.id = ?`,
    [appointmentId]
  )
  res.json({ success: true, data: result })
})

router.put('/:id/room', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const { roomId, allocationReason } = req.body

  const existing = dbGet('SELECT * FROM Appointment WHERE id = ?', [id])
  if (!existing) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  run(
    'UPDATE Appointment SET roomId = ?, allocationReason = ? WHERE id = ?',
    [roomId, allocationReason || null, id]
  )

  const result = dbGet(
    `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.id = ?`,
    [id]
  )
  res.json({ success: true, data: result })
})

router.post('/check-conflict', async (req: Request, res: Response): Promise<void> => {
  const { date, startTime, endTime } = req.body

  if (!date || !startTime || !endTime) {
    res.status(400).json({ success: false, error: '缺少必要参数' })
    return
  }

  const conflictingAppointments = all(
    `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.date = ?
       AND a.status NOT IN ('cancelled', 'rejected')
       AND a.startTime < ?
       AND a.endTime > ?`,
    [date, endTime, startTime]
  )

  res.json({
    success: true,
    data: {
      hasConflict: conflictingAppointments.length > 0,
      conflictCount: conflictingAppointments.length,
      conflictingAppointments,
    },
  })
})

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)

  const appointment = dbGet(
    `SELECT a.*, c.name as customerName, c.phone as customerPhone, p.name as projectName, p.durationMinutes, p.category, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.id = ?`,
    [id]
  )

  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const approvals = all(
    `SELECT av.*, u.name as userName
     FROM Approval av
     LEFT JOIN User u ON av.userId = u.id
     WHERE av.appointmentId = ?`,
    [id]
  )

  const execution = dbGet('SELECT * FROM Execution WHERE appointmentId = ?', [id])

  res.json({
    success: true,
    data: {
      ...appointment,
      approvals,
      execution: execution || null,
    },
  })
})

export default router
