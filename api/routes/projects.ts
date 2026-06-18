import { Router, type Request, type Response } from 'express'
import { all } from '../database.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const projects = all('SELECT * FROM Project ORDER BY id')
  res.json({ success: true, data: projects })
})

export default router
