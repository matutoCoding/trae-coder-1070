import { Router, type Request, type Response } from 'express'
import { all, get as dbGet } from '../database.js'

const router = Router()

interface RoomRow {
  id: number
  name: string
  equipment: string
  floor: number
  status: string
}

interface AppointmentRow {
  id: number
  roomId: number | null
  startTime: string
  endTime: string
  status: string
}

interface ProjectRow {
  id: number
  name: string
  category: string
  durationMinutes: number
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function computeContinuity(existingBookings: AppointmentRow[], newStart: string, newEnd: string): number {
  if (existingBookings.length === 0) return 1

  const newStartMin = timeToMinutes(newStart)
  const newEndMin = timeToMinutes(newEnd)
  let minGap = Infinity

  for (const booking of existingBookings) {
    const existStart = timeToMinutes(booking.startTime)
    const existEnd = timeToMinutes(booking.endTime)

    let gap: number
    if (newStartMin >= existEnd) {
      gap = newStartMin - existEnd
    } else if (newEndMin <= existStart) {
      gap = existStart - newEndMin
    } else {
      return 0
    }
    minGap = Math.min(minGap, gap)
  }

  if (minGap <= 15) return 1
  if (minGap <= 30) return 0.8
  if (minGap <= 60) return 0.5
  return 0.2
}

function computeLoadBalance(existingBookings: AppointmentRow[], totalBookingsDay: number): number {
  if (totalBookingsDay === 0) return 1
  const roomLoad = existingBookings.length
  const avgLoad = totalBookingsDay / Math.max(1, 5)
  if (avgLoad === 0) return 1
  const ratio = 1 - (roomLoad / (avgLoad * 2))
  return Math.max(0, Math.min(1, ratio))
}

function computeFloorPreference(floor: number, category: string): number {
  if (category === '光电') {
    if (floor === 1 || floor === 2) return 1
    return 0.3
  }
  if (category === '注射') {
    if (floor === 1) return 1
    if (floor === 2) return 0.5
    return 0.2
  }
  if (category === '手术') {
    if (floor === 3) return 1
    if (floor === 2) return 0.5
    return 0.2
  }
  return 0.5
}

function computeEquipmentMatch(equipment: string, category: string): number {
  if (!equipment || !category) return 0.5

  const categoryKeywords: Record<string, string[]> = {
    '光电': ['激光', '光子', '超声', '嫩肤', '冷风'],
    '注射': ['微针', '消毒', '注射'],
    '手术': ['吸脂', '麻醉', '监护'],
  }

  const keywords = categoryKeywords[category]
  if (!keywords) return 0.5

  let matchCount = 0
  for (const kw of keywords) {
    if (equipment.includes(kw)) matchCount++
  }

  if (matchCount === 0) return 0.2
  if (matchCount >= keywords.length) return 1
  return 0.4 + 0.6 * (matchCount / keywords.length)
}

router.post('/recommend', async (req: Request, res: Response): Promise<void> => {
  const { date, startTime, endTime, projectId } = req.body

  if (!date || !startTime || !projectId) {
    res.status(400).json({ success: false, error: '缺少必要参数' })
    return
  }

  const project = dbGet('SELECT * FROM Project WHERE id = ?', [projectId]) as unknown as ProjectRow | undefined
  if (!project) {
    res.status(404).json({ success: false, error: '项目不存在' })
    return
  }

  const finalEndTime = endTime || (() => {
    const [h, m] = startTime.split(':').map(Number)
    const total = h * 60 + m + (project.durationMinutes || 60)
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  })()

  const rooms = all('SELECT * FROM Room WHERE status = \'available\'') as RoomRow[]
  const allBookings = all(
    'SELECT * FROM Appointment WHERE date = ? AND status NOT IN (\'rejected\', \'cancelled\')',
    [date]
  ) as AppointmentRow[]

  const totalBookingsDay = allBookings.length

  const recommendations = rooms.map(room => {
    const roomBookings = allBookings.filter(b => b.roomId === room.id)

    const newStartMin = timeToMinutes(startTime)
    const newEndMin = timeToMinutes(finalEndTime)
    let hasConflict = false
    for (const booking of roomBookings) {
      const bStart = timeToMinutes(booking.startTime)
      const bEnd = timeToMinutes(booking.endTime)
      if (newStartMin < bEnd && newEndMin > bStart) {
        hasConflict = true
        break
      }
    }

    if (hasConflict) {
      return { room, score: 0, reason: '该时段已有预约冲突', breakdown: null }
    }

    const continuity = computeContinuity(roomBookings, startTime, finalEndTime)
    const loadBalance = computeLoadBalance(roomBookings, totalBookingsDay)
    const floorPreference = computeFloorPreference(room.floor, project.category)
    const equipmentMatch = computeEquipmentMatch(room.equipment, project.category)

    const score = 0.4 * continuity + 0.3 * loadBalance + 0.2 * floorPreference + 0.1 * equipmentMatch

    const reasonParts: string[] = []
    if (continuity >= 0.8) reasonParts.push('时段连续性好')
    if (loadBalance >= 0.7) reasonParts.push('负载均衡')
    if (floorPreference >= 0.8) reasonParts.push('楼层匹配度高')
    if (equipmentMatch >= 0.8) reasonParts.push('设备匹配度高')
    const reason = reasonParts.length > 0 ? reasonParts.join('，') : '综合评分最优'

    return {
      room,
      score: Math.round(score * 100),
      reason,
      breakdown: {
        continuity: Math.round(continuity * 100) / 100,
        loadBalance: Math.round(loadBalance * 100) / 100,
        floorPreference: Math.round(floorPreference * 100) / 100,
        equipmentMatch: Math.round(equipmentMatch * 100) / 100,
      },
    }
  })

  const availableRooms = recommendations.filter(r => r.score > 0)
  availableRooms.sort((a, b) => b.score - a.score)

  res.json({ success: true, data: availableRooms })
})

export default router
