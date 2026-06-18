import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { status } = req.query
  let sql = `SELECT e.*, a.date as appointmentDate, a.startTime, a.endTime,
     c.name as customerName, p.name as projectName, r.name as roomName
     FROM Execution e
     LEFT JOIN Appointment a ON e.appointmentId = a.id
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id`
  const params: unknown[] = []

  if (status) {
    sql += ' WHERE e.status = ?'
    params.push(status)
  }
  sql += ' ORDER BY e.id DESC'

  const executions = all(sql, params)
  res.json({ success: true, data: executions })
})

router.post('/:appointmentId/pre-surgery', async (req: Request, res: Response): Promise<void> => {
  const appointmentId = parseInt(req.params.appointmentId, 10)
  const { assessmentData, preSurgeryAssessment, healthCondition, riskLevel, precautions, doctorSignature } = req.body

  let finalAssessment: string | null = null
  if (assessmentData) {
    finalAssessment = typeof assessmentData === 'string' ? assessmentData : JSON.stringify(assessmentData)
  } else if (preSurgeryAssessment) {
    finalAssessment = preSurgeryAssessment
  } else if (healthCondition) {
    const parts: string[] = []
    parts.push(`健康状况: ${healthCondition}`)
    if (riskLevel) parts.push(`风险等级: ${riskLevel}`)
    if (precautions) parts.push(`注意事项: ${precautions}`)
    finalAssessment = parts.join('\n')
  }

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId])
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const existingExecution = dbGet('SELECT * FROM Execution WHERE appointmentId = ?', [appointmentId])

  if (existingExecution) {
    run(
      'UPDATE Execution SET preSurgeryAssessment = ?, doctorSignature = ? WHERE appointmentId = ?',
      [finalAssessment, doctorSignature || null, appointmentId]
    )
  } else {
    run(
      'INSERT INTO Execution (appointmentId, preSurgeryAssessment, doctorSignature, status) VALUES (?, ?, ?, ?)',
      [appointmentId, finalAssessment, doctorSignature || null, 'pre_surgery']
    )
  }

  run('UPDATE Appointment SET status = ? WHERE id = ?', ['pre_surgery', appointmentId])

  const execution = dbGet('SELECT * FROM Execution WHERE appointmentId = ?', [appointmentId])
  res.json({ success: true, data: execution })
})

router.post('/:appointmentId/start', async (req: Request, res: Response): Promise<void> => {
  const appointmentId = parseInt(req.params.appointmentId, 10)

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId])
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  run(
    'UPDATE Execution SET status = ?, startedAt = ? WHERE appointmentId = ?',
    ['executing', now, appointmentId]
  )
  run('UPDATE Appointment SET status = ? WHERE id = ?', ['executing', appointmentId])

  const execution = dbGet('SELECT * FROM Execution WHERE appointmentId = ?', [appointmentId])
  res.json({ success: true, data: execution })
})

router.post('/:appointmentId/complete', async (req: Request, res: Response): Promise<void> => {
  const appointmentId = parseInt(req.params.appointmentId, 10)
  const { notes } = req.body

  const appointment = dbGet('SELECT * FROM Appointment WHERE id = ?', [appointmentId])
  if (!appointment) {
    res.status(404).json({ success: false, error: '预约不存在' })
    return
  }

  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  run(
    'UPDATE Execution SET status = ?, completedAt = ?, notes = ? WHERE appointmentId = ?',
    ['completed', now, notes || null, appointmentId]
  )
  run('UPDATE Appointment SET status = ? WHERE id = ?', ['completed', appointmentId])

  const execution = dbGet('SELECT * FROM Execution WHERE appointmentId = ?', [appointmentId])
  res.json({ success: true, data: execution })
})

export default router
