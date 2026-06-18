import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { status, userId, appointmentId, grouped } = req.query
  let sql = `SELECT av.*, u.name as userName, a.date as appointmentDate, a.startTime, a.endTime,
     c.name as customerName, p.name as projectName, r.name as roomName, a.status as appointmentStatus
     FROM Approval av
     LEFT JOIN User u ON av.userId = u.id
     LEFT JOIN Appointment a ON av.appointmentId = a.id
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id`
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
  if (appointmentId) {
    conditions.push('av.appointmentId = ?')
    params.push(appointmentId)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }
  sql += ' ORDER BY av.createdAt DESC'

  const approvals = all(sql, params)

  if (grouped === 'true') {
    const groupedMap = new Map<number, { appointmentId: number; customerName: unknown; projectName: unknown; date: unknown; startTime: unknown; endTime: unknown; roomName: unknown; appointmentStatus: unknown; approvals: unknown[] }>()
    for (const approval of approvals as Record<string, unknown>[]) {
      const aptId = approval.appointmentId as number
      if (!groupedMap.has(aptId)) {
        groupedMap.set(aptId, {
          appointmentId: aptId,
          customerName: approval.customerName,
          projectName: approval.projectName,
          date: approval.appointmentDate,
          startTime: approval.startTime,
          endTime: approval.endTime,
          roomName: approval.roomName || null,
          appointmentStatus: approval.appointmentStatus,
          approvals: [],
        })
      }
      const group = groupedMap.get(aptId)!
      group.approvals.push({
        id: approval.id,
        userId: approval.userId,
        userName: approval.userName,
        role: approval.role,
        status: approval.status,
        comment: approval.comment || null,
        createdAt: approval.createdAt,
      })
    }
    res.json({ success: true, data: Array.from(groupedMap.values()) })
    return
  }

  res.json({ success: true, data: approvals })
})

router.post('/:id/approve', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  let { role, comment, userId } = req.body

  let targetApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [id]) as Record<string, unknown> | undefined
  let appointmentId: number
  let actualRole: string

  if (targetApproval) {
    appointmentId = targetApproval.appointmentId as number
    actualRole = role || (targetApproval.role as string)
  } else {
    appointmentId = id
    if (!role) {
      res.status(400).json({ success: false, error: '缺少role参数' })
      return
    }
    actualRole = role
  }

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId]) as Record<string, unknown> | undefined
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  if (appointment.status === 'rejected') {
    res.status(400).json({ success: false, error: '该预约已终止，无法再进行审批' })
    return
  }

  if (appointment.status === 'approved') {
    res.status(400).json({ success: false, error: '该预约已通过，无需重复审批' })
    return
  }

  if (appointment.status !== 'pending_approval') {
    res.status(400).json({ success: false, error: '该预约状态不允许审批' })
    return
  }

  const existingApproval = dbGet(
    'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
    [appointmentId, actualRole]
  ) as Record<string, unknown> | undefined

  if (!existingApproval) {
    res.status(404).json({ success: false, error: '审批记录不存在' })
    return
  }

  if (existingApproval.status === 'approved') {
    res.status(400).json({ success: false, error: '您已通过该审批，不可重复操作' })
    return
  }

  if (existingApproval.status === 'rejected') {
    res.status(400).json({ success: false, error: '您已否决该审批，不可重复操作' })
    return
  }

  if (existingApproval.status !== 'pending') {
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  const approvalUserId = userId || (existingApproval as Record<string, unknown>).userId

  run(
    'UPDATE Approval SET status = ?, comment = ? WHERE appointmentId = ? AND role = ?',
    ['approved', comment || null, appointmentId, actualRole]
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
      role: actualRole,
      status: 'approved',
      allApproved,
    },
  })
})

router.post('/:id/reject', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  let { role, reason, comment, userId } = req.body
  const rejectReason = reason || comment

  let targetApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [id]) as Record<string, unknown> | undefined
  let appointmentId: number
  let actualRole: string

  if (targetApproval) {
    appointmentId = targetApproval.appointmentId as number
    actualRole = role || (targetApproval.role as string)
  } else {
    appointmentId = id
    if (!role) {
      res.status(400).json({ success: false, error: '缺少role参数' })
      return
    }
    actualRole = role
  }

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId]) as Record<string, unknown> | undefined
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  if (appointment.status === 'rejected') {
    res.status(400).json({ success: false, error: '该预约已终止，无法再进行审批' })
    return
  }

  if (appointment.status === 'approved') {
    res.status(400).json({ success: false, error: '该预约已通过，无法再否决' })
    return
  }

  if (appointment.status !== 'pending_approval') {
    res.status(400).json({ success: false, error: '该预约状态不允许审批' })
    return
  }

  const existingApproval = dbGet(
    'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
    [appointmentId, actualRole]
  ) as Record<string, unknown> | undefined

  if (!existingApproval) {
    res.status(404).json({ success: false, error: '审批记录不存在' })
    return
  }

  if (existingApproval.status === 'approved') {
    res.status(400).json({ success: false, error: '您已通过该审批，不可再否决' })
    return
  }

  if (existingApproval.status === 'rejected') {
    res.status(400).json({ success: false, error: '您已否决该审批，不可重复操作' })
    return
  }

  if (existingApproval.status !== 'pending') {
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  run(
    'UPDATE Approval SET status = ?, comment = ? WHERE appointmentId = ? AND role = ?',
    ['rejected', rejectReason || null, appointmentId, actualRole]
  )

  run('UPDATE Appointment SET status = ?, roomId = NULL WHERE id = ?', ['rejected', appointmentId])

  res.json({
    success: true,
    data: {
      appointmentId,
      role: actualRole,
      status: 'rejected',
      appointmentStatus: 'rejected',
    },
  })
})

export default router
