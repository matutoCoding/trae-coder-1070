import { Router, type Request, type Response } from 'express'
import { all, get as dbGet } from '../database.js'

const router = Router()

router.get('/stats', async (req: Request, res: Response): Promise<void> => {
  const today = new Date().toISOString().split('T')[0]

  const todayAppointments = all(
    `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.date = ?
     ORDER BY a.startTime`,
    [today]
  )

  const pendingApprovals = all(
    `SELECT av.*, u.name as userName, a.date, a.startTime, a.endTime,
     c.name as customerName, p.name as projectName
     FROM Approval av
     LEFT JOIN User u ON av.userId = u.id
     LEFT JOIN Appointment a ON av.appointmentId = a.id
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     WHERE av.status = 'pending'
     ORDER BY av.createdAt DESC`
  )

  const totalRooms = dbGet('SELECT COUNT(*) as count FROM Room WHERE status = \'available\'') as Record<string, unknown> | undefined
  const occupiedRooms = dbGet(
    'SELECT COUNT(DISTINCT roomId) as count FROM Appointment WHERE date = ? AND status NOT IN (\'rejected\', \'cancelled\') AND roomId IS NOT NULL',
    [today]
  ) as Record<string, unknown> | undefined

  const totalRoomCount = (totalRooms?.count as number) || 0
  const occupiedRoomCount = (occupiedRooms?.count as number) || 0
  const roomOccupancy = totalRoomCount > 0 ? Math.round((occupiedRoomCount / totalRoomCount) * 100) : 0

  const upcomingAppointments = all(
    `SELECT a.*, c.name as customerName, p.name as projectName, r.name as roomName
     FROM Appointment a
     LEFT JOIN Customer c ON a.customerId = c.id
     LEFT JOIN Project p ON a.projectId = p.id
     LEFT JOIN Room r ON a.roomId = r.id
     WHERE a.date >= ? AND a.status IN ('approved', 'pre_surgery', 'executing')
     ORDER BY a.date, a.startTime
     LIMIT 10`,
    [today]
  )

  res.json({
    success: true,
    data: {
      todayAppointments,
      pendingApprovals,
      roomOccupancy,
      upcomingAppointments,
    },
  })
})

export default router
