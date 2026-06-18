import { Router, type Request, type Response } from 'express'
import { all, get as dbGet } from '../database.js'

const router = Router()

interface AuthUser {
  id: number
  name: string
  username: string
  password: string
  role: string
}

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body
  if (!username || !password) {
    res.status(400).json({ success: false, error: '用户名和密码不能为空' })
    return
  }

  const user = dbGet('SELECT * FROM User WHERE username = ? AND password = ?', [username, password]) as unknown as AuthUser | undefined
  if (!user) {
    res.status(401).json({ success: false, error: '用户名或密码错误' })
    return
  }

  const token = String(user.id)
  res.json({
    success: true,
    data: {
      token,
      user: { id: user.id, name: user.name, role: user.role },
    },
  })
})

router.get('/me', async (req: Request, res: Response): Promise<void> => {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: '未提供认证令牌' })
    return
  }

  const token = authHeader.substring(7)
  const userId = parseInt(token, 10)
  if (isNaN(userId)) {
    res.status(401).json({ success: false, error: '无效的认证令牌' })
    return
  }

  const user = dbGet('SELECT * FROM User WHERE id = ?', [userId]) as unknown as AuthUser | undefined
  if (!user) {
    res.status(401).json({ success: false, error: '用户不存在' })
    return
  }

  res.json({
    success: true,
    data: { id: user.id, name: user.name, role: user.role },
  })
})

export default router
