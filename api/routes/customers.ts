import { Router, type Request, type Response } from 'express'
import { all, get as dbGet, run } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const customers = all('SELECT * FROM Customer ORDER BY id DESC')
  res.json({ success: true, data: customers })
})

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const { name, phone, notes } = req.body
  if (!name) {
    res.status(400).json({ success: false, error: '客户名称不能为空' })
    return
  }

  run(
    'INSERT INTO Customer (name, phone, notes) VALUES (?, ?, ?)',
    [name, phone || '', notes || '']
  )

  const customer = dbGet('SELECT * FROM Customer ORDER BY id DESC LIMIT 1')
  res.json({ success: true, data: customer })
})

export default router
