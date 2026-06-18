import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { status, userId } = req.query
  let sql = `SELECT av.*, u.name as userName, a.date as appointmentDate, a.startTime, a.endTime,
     c.name as customerName, p.name as projectName
     FROM Approval av
     LEFT JOIN User u ON av.userId = u.id
     LEFT JOIN Appointment a ON av.appointmentId = a.id
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id`
  const params: unknown[] = []
  const conditions: string[] = []

  if (status) {
    conditions.push('av.status = ?')
    params.push(status)
  }
  if (userId) {
    conditions.push('av.userId = ?')
    params.push(userId)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }
  sql += ' ORDER BY av.createdAt DESC'

  const approvals = all(sql, params)
  res.json({ success: true, data: approvals })
})

router.post('/:appointmentId/approve', async (req: Request, res: Response): Promise<void> => {
  const appointmentId = parseInt(req.params.appointmentId, 10)
  const { role, comment, userId } = req.body

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId])
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const existingApproval = dbGet(
    'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
    [appointmentId, role]
  ) as Record<string, unknown> | undefined

  if (!existingApproval) {
    res.status(404).json({ success: false, error: '审批记录不存在' })
    return
  }

  if ((existingApproval as Record<string, unknown>).status !== 'pending') {
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  const approvalUserId = userId || (existingApproval as Record<string, unknown>).userId

  run(
    'UPDATE Approval SET status = ?, comment = ? WHERE appointmentId = ? AND role = ?',
    ['approved', comment || null, appointmentId, role]
  )

  const allApprovals = all(
    'SELECT * FROM Approval WHERE appointmentId = ?',
    [appointmentId]
  ) as Record<string, unknown>[]

  const allApproved = allApprovals.every(a => a.status === 'approved')
  if (allApproved) {
    run('UPDATE Appointment SET status = ? WHERE id = ?', ['approved', appointmentId])
  }

  res.json({
    success: true,
    data: {
      appointmentId,
      role,
      status: 'approved',
      allApproved,
    },
  })
})

router.post('/:appointmentId/reject', async (req: Request, res: Response): Promise<void> => {
  const appointmentId = parseInt(req.params.appointmentId, 10)
  const { role, reason, userId } = req.body

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId]) as Record<string, unknown> | undefined
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const existingApproval = dbGet(
    'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
    [appointmentId, role]
  ) as Record<string, unknown> | undefined

  if (!existingApproval) {
    res.status(404).json({ success: false, error: '审批记录不存在' })
    return
  }

  if ((existingApproval as Record<string, unknown>).status !== 'pending') {
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  run(
    'UPDATE Approval SET status = ?, comment = ? WHERE appointmentId = ? AND role = ?',
    ['rejected', reason || null, appointmentId, role]
  )

  run('UPDATE Appointment SET status = ?, roomId = NULL WHERE id = ?', ['rejected', appointmentId])

  res.json({
    success: true,
    data: {
      appointmentId,
      role,
      status: 'rejected',
      appointmentStatus: 'rejected',
    },
  })
})

export default router
