import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const rooms = all('SELECT * FROM Room ORDER BY floor, id')
  res.json({ success: true, data: rooms })
})

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const { name, equipment, floor, status } = req.body
  if (!name) {
    res.status(400).json({ success: false, error: '房间名称不能为空' })
    return
  }

  run(
    'INSERT INTO Room (name, equipment, floor, status) VALUES (?, ?, ?, ?)',
    [name, equipment || '', floor || 1, status || 'available']
  )

  const room = dbGet('SELECT * FROM Room ORDER BY id DESC LIMIT 1')
  res.json({ success: true, data: room })
})

router.put('/:id', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const existing = dbGet('SELECT * FROM Room WHERE id = ?', [id])
  if (!existing) {
    res.status(404).json({ success: false, error: '房间不存在' })
    return
  }

  const { name, equipment, floor, status } = req.body
  run(
    'UPDATE Room SET name = ?, equipment = ?, floor = ?, status = ? WHERE id = ?',
    [
      name ?? (existing as Record<string, unknown>).name,
      equipment ?? (existing as Record<string, unknown>).equipment,
      floor ?? (existing as Record<string, unknown>).floor,
      status ?? (existing as Record<string, unknown>).status,
      id,
    ]
  )

  const room = dbGet('SELECT * FROM Room WHERE id = ?', [id])
  res.json({ success: true, data: room })
})

router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const existing = dbGet('SELECT * FROM Room WHERE id = ?', [id])
  if (!existing) {
    res.status(404).json({ success: false, error: '房间不存在' })
    return
  }

  run('DELETE FROM Room WHERE id = ?', [id])
  res.json({ success: true, data: null })
})

router.get('/:id/schedule', async (req: Request, res: Response): Promise<void> => {
  const id = parseInt(req.params.id, 10)
  const date = req.query.date as string
  if (!date) {
    res.status(400).json({ success: false, error: '日期参数不能为空' })
    return
  }

  const appointments = all(
    `SELECT a.*, c.name as customerName, p.name as projectName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     WHERE a.roomId = ? AND a.date = ? AND a.status NOT IN ('rejected', 'cancelled')
     ORDER BY a.startTime`,
    [id, date]
  )
  res.json({ success: true, data: appointments })
})

export default router
