import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import { initDb } from './database.js'
import authRoutes from './routes/auth.js'
import roomRoutes from './routes/rooms.js'
import appointmentRoutes from './routes/appointments.js'
import allocationRoutes from './routes/allocation.js'
import approvalRoutes from './routes/approvals.js'
import executionRoutes from './routes/executions.js'
import dashboardRoutes from './routes/dashboard.js'
import customerRoutes from './routes/customers.js'
import projectRoutes from './routes/projects.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config()

const app: express.Application = express()

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

app.use('/api/auth', authRoutes)
app.use('/api/rooms', roomRoutes)
app.use('/api/appointments', appointmentRoutes)
app.use('/api/allocation', allocationRoutes)
app.use('/api/approvals', approvalRoutes)
app.use('/api/executions', executionRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/customers', customerRoutes)
app.use('/api/projects', projectRoutes)

app.use(
  '/api/health',
  (req: Request, res: Response, next: NextFunction): void => {
    res.status(200).json({
      success: true,
      message: 'ok',
    })
  },
)

app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  res.status(500).json({
    success: false,
    error: 'Server internal error',
  })
})

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API not found',
  })
})

export { initDb }
export default app
