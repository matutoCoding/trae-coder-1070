import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

function recordFailReason(approvalId: number, failReason: string): void {
  try {
    run('UPDATE Approval SET failReason = ? WHERE id = ?', [failReason, approvalId])
  } catch (_) {}
}

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { status, userId, appointmentId, grouped, date, customerName, projectName, appointmentStatus } = req.query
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
  if (date) {
    conditions.push('a.date = ?')
    params.push(date)
  }
  if (customerName) {
    conditions.push('c.name LIKE ?')
    params.push(`%${customerName}%`)
  }
  if (projectName) {
    conditions.push('p.name LIKE ?')
    params.push(`%${projectName}%`)
  }
  if (appointmentStatus) {
    conditions.push('a.status = ?')
    params.push(appointmentStatus)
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
        source: approval.source || 'api',
        failReason: approval.failReason || null,
        createdAt: approval.createdAt,
      })
    }
    res.json({ success: true, data: Array.from(groupedMap.values()) })
    return
  }

  res.json({ success: true, data: approvals })
})

function validateApprovalState(
  id: number,
  role: string | undefined,
): { ok: boolean; error?: string; appointmentId?: number; actualRole?: string; approvalId?: number } {
  let targetApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [id]) as Record<string, unknown> | undefined
  let appointmentId: number
  let actualRole: string

  if (targetApproval) {
    appointmentId = targetApproval.appointmentId as number
    actualRole = role || (targetApproval.role as string)
  } else {
    appointmentId = id
    if (!role) {
      return { ok: false, error: '缺少role参数' }
    }
    actualRole = role
  }

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId]) as Record<string, unknown> | undefined
  if (!appointment) {
    return { ok: false, error: '预约不存在' }
  }

  if (appointment.status === 'rejected') {
    return { ok: false, error: '该预约已终止，无法再进行审批' }
  }

  if (appointment.status === 'approved') {
    return { ok: false, error: '该预约已通过，无需重复审批' }
  }

  if (appointment.status !== 'pending_approval') {
    return { ok: false, error: '该预约状态不允许审批' }
  }

  const existingApproval = dbGet(
    'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
    [appointmentId, actualRole]
  ) as Record<string, unknown> | undefined

  if (!existingApproval) {
    return { ok: false, error: '审批记录不存在' }
  }

  return {
    ok: true,
    appointmentId,
    actualRole,
    approvalId: existingApproval.id as number,
  }
}

router.post('/batch/approve', async (req: Request, res: Response): Promise<void> => {
  const { approvalIds, comment, source } = req.body
  if (!Array.isArray(approvalIds) || approvalIds.length === 0) {
    res.status(400).json({ success: false, error: '请选择要审批的记录' })
    return
  }

  const results: Array<{
    approvalId: number
    appointmentId?: number
    success: boolean
    error?: string
  }> = []

  for (const approvalId of approvalIds) {
    try {
      const existingApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId]) as Record<string, unknown> | undefined
      if (!existingApproval) {
        results.push({ approvalId, success: false, error: '审批记录不存在' })
        continue
      }

      const validation = validateApprovalState(approvalId, existingApproval.role as string)
      if (!validation.ok) {
        recordFailReason(approvalId, validation.error!)
        results.push({ approvalId, success: false, error: validation.error })
        continue
      }

      const { appointmentId } = validation

      const apt = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId]) as Record<string, unknown>
      if (apt.status !== 'pending') {
        const err = apt.status === 'approved' ? '您已通过该审批，不可重复操作' : '您已否决该审批，不可再通过'
        recordFailReason(approvalId, err)
        results.push({ approvalId, success: false, error: err })
        continue
      }

      const approvalSource = source || 'batch'
      run(
        'UPDATE Approval SET status = ?, comment = ?, source = ?, failReason = NULL WHERE id = ?',
        ['approved', comment || null, approvalSource, approvalId]
      )

      const allApprovals = all(
        'SELECT * FROM Approval WHERE appointmentId = ?',
        [appointmentId]
      ) as Record<string, unknown>[]

      const allApproved = allApprovals.every(a => a.status === 'approved')
      if (allApproved) {
        run('UPDATE Appointment SET status = ? WHERE id = ?', ['approved', appointmentId])
      }

      results.push({ approvalId, appointmentId, success: true })
    } catch (e: any) {
      results.push({ approvalId, success: false, error: e.message || '系统错误' })
    }
  }

  const successCount = results.filter(r => r.success).length
  const failCount = results.filter(r => !r.success).length

  res.json({
    success: true,
    data: {
      total: results.length,
      successCount,
      failCount,
      results,
    },
  })
})

router.post('/batch/reject', async (req: Request, res: Response): Promise<void> => {
  const { items, source } = req.body
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, error: '请选择要否决的记录' })
    return
  }

  const results: Array<{
    approvalId: number
    appointmentId?: number
    success: boolean
    error?: string
  }> = []

  for (const item of items) {
    const approvalId = item.approvalId || item.id
    const reason = item.reason || item.comment

    try {
      const existingApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId]) as Record<string, unknown> | undefined
      if (!existingApproval) {
        results.push({ approvalId, success: false, error: '审批记录不存在' })
        continue
      }

      const validation = validateApprovalState(approvalId, existingApproval.role as string)
      if (!validation.ok) {
        recordFailReason(approvalId, validation.error!)
        results.push({ approvalId, success: false, error: validation.error })
        continue
      }

      const { appointmentId } = validation

      const apt = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId]) as Record<string, unknown>
      if (apt.status !== 'pending') {
        const err = apt.status === 'rejected' ? '您已否决该审批，不可重复操作' : '您已通过该审批，不可再否决'
        recordFailReason(approvalId, err)
        results.push({ approvalId, success: false, error: err })
        continue
      }

      const approvalSource = source || 'batch'
      run(
        'UPDATE Approval SET status = ?, comment = ?, source = ?, failReason = NULL WHERE id = ?',
        ['rejected', reason || null, approvalSource, approvalId]
      )

      run('UPDATE Appointment SET status = ?, roomId = NULL WHERE id = ?', ['rejected', appointmentId])

      results.push({ approvalId, appointmentId, success: true })
    } catch (e: any) {
      results.push({ approvalId, success: false, error: e.message || '系统错误' })
    }
  }

  const successCount = results.filter(r => r.success).length
  const failCount = results.filter(r => !r.success).length

  res.json({
    success: true,
    data: {
      total: results.length,
      successCount,
      failCount,
      results,
    },
  })
})

router.post('/:id/approve', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const { role, comment, userId, source } = req.body

  const validation = validateApprovalState(id, role)
  if (!validation.ok) {
    if (validation.appointmentId) {
      const existingApproval = dbGet(
        'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
        [validation.appointmentId, validation.actualRole]
      ) as Record<string, unknown> | undefined
      if (existingApproval) {
        recordFailReason(existingApproval.id as number, validation.error!)
      }
    }
    res.status(400).json({ success: false, error: validation.error })
    return
  }

  const { appointmentId, actualRole, approvalId } = validation

  const existingApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId!]) as Record<string, unknown>
  if (existingApproval.status === 'approved') {
    recordFailReason(approvalId!, '您已通过该审批，不可重复操作')
    res.status(400).json({ success: false, error: '您已通过该审批，不可重复操作' })
    return
  }
  if (existingApproval.status === 'rejected') {
    recordFailReason(approvalId!, '您已否决该审批，不可再通过')
    res.status(400).json({ success: false, error: '您已否决该审批，不可再通过' })
    return
  }
  if (existingApproval.status !== 'pending') {
    recordFailReason(approvalId!, '该审批已处理')
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  const approvalUserId = userId || existingApproval.userId
  const approvalSource = source || 'api'

  run(
    'UPDATE Approval SET status = ?, comment = ?, source = ?, failReason = NULL WHERE id = ?',
    ['approved', comment || null, approvalSource, approvalId]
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
      id: approvalId,
      appointmentId,
      role: actualRole,
      status: 'approved',
      allApproved,
      source: approvalSource,
    },
  })
})

router.post('/:id/reject', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const { role, reason, comment, userId, source } = req.body
  const rejectReason = reason || comment

  const validation = validateApprovalState(id, role)
  if (!validation.ok) {
    if (validation.appointmentId) {
      const existingApproval = dbGet(
        'SELECT * FROM Approval WHERE appointmentId = ? AND role = ?',
        [validation.appointmentId, validation.actualRole]
      ) as Record<string, unknown> | undefined
      if (existingApproval) {
        recordFailReason(existingApproval.id as number, validation.error!)
      }
    }
    res.status(400).json({ success: false, error: validation.error })
    return
  }

  const { appointmentId, actualRole, approvalId } = validation

  const existingApproval = dbGet('SELECT * FROM Approval WHERE id = ?', [approvalId!]) as Record<string, unknown>
  if (existingApproval.status === 'rejected') {
    recordFailReason(approvalId!, '您已否决该审批，不可重复操作')
    res.status(400).json({ success: false, error: '您已否决该审批，不可重复操作' })
    return
  }
  if (existingApproval.status === 'approved') {
    recordFailReason(approvalId!, '您已通过该审批，不可再否决')
    res.status(400).json({ success: false, error: '您已通过该审批，不可再否决' })
    return
  }
  if (existingApproval.status !== 'pending') {
    recordFailReason(approvalId!, '该审批已处理')
    res.status(400).json({ success: false, error: '该审批已处理' })
    return
  }

  const approvalSource = source || 'api'

  run(
    'UPDATE Approval SET status = ?, comment = ?, source = ?, failReason = NULL WHERE id = ?',
    ['rejected', rejectReason || null, approvalSource, approvalId]
  )

  run('UPDATE Appointment SET status = ?, roomId = NULL WHERE id = ?', ['rejected', appointmentId])

  res.json({
    success: true,
    data: {
      id: approvalId,
      appointmentId,
      role: actualRole,
      status: 'rejected',
      appointmentStatus: 'rejected',
      source: approvalSource,
    },
  })
})

export default router
