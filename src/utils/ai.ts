 import type { PlannerRequest, PlannerResponse, TripPlan, TripDay, ModelConfig, GeoPoint } from '../types'

const DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/v1/chat/completions'
const DEEPSEEK_MODEL = 'deepseek-chat'

const normalizeGeoPoint = (value: unknown): GeoPoint | undefined => {
  if (!value) return undefined

  const coercePair = (first: number, second: number): GeoPoint | undefined => {
    if (!Number.isFinite(first) || !Number.isFinite(second)) return undefined
    const latFirst = Math.abs(first) <= 90 && Math.abs(second) <= 180
    const latSecond = Math.abs(second) <= 90 && Math.abs(first) <= 180

    if (latFirst) {
      return { lat: first, lng: second }
    }
    if (latSecond) {
      return { lat: second, lng: first }
    }
    return undefined
  }

  if (typeof value === 'string') {
    const parts = value.split(',').map((item) => Number.parseFloat(item.trim()))
    if (parts.length >= 2) {
      return coercePair(parts[0], parts[1])
    }
    return undefined
  }

  if (Array.isArray(value)) {
    if (value.length >= 2) {
      const first = Number.parseFloat(String(value[0]))
      const second = Number.parseFloat(String(value[1]))
      return coercePair(first, second)
    }
    return undefined
  }

  if (typeof value === 'object') {
    const candidate = value as Record<string, unknown>
    const lat = candidate.lat ?? candidate.latitude
    const lng = candidate.lng ?? candidate.longitude
    if (typeof lat === 'number' && typeof lng === 'number') {
      return coercePair(lat, lng)
    }
    if (typeof lat === 'string' && typeof lng === 'string') {
      return coercePair(Number.parseFloat(lat), Number.parseFloat(lng))
    }
  }

  return undefined
}

const buildPrompt = (request: PlannerRequest) => {
  const freeform = request.freeformPrompt?.trim()

  if (freeform) {
    const structuredHints: string[] = [
      '务必以用户自由描述（包含语音文本）中的目的地为主要规划城市，若出现多个城市请以描述中出现频次最高或最新提到者为准，严禁默认北京或任何未明确提及的城市。',
    ]
    if (request.destination && request.destination !== '未指定目的地') {
      structuredHints.push(`目的地（仅供参考，可覆盖）：${request.destination}`)
    }
    if (request.startDate) {
      structuredHints.push(`出发日期（若提及）：${request.startDate}`)
    }
    if (request.endDate) {
      structuredHints.push(`结束日期（若提及）：${request.endDate}`)
    }
    if (request.travelers) {
      structuredHints.push(`预计同行人数：${request.travelers}`)
    }
    if (request.budget) {
      structuredHints.push(`预算范围：${request.budget} 元`)
    }
    if (request.interests.length) {
      structuredHints.push(`兴趣偏好：${request.interests.join('、')}`)
    }
    if (request.notes) {
      structuredHints.push(`补充说明：${request.notes}`)
    }
    if (request.selectedLocation) {
      const { name, coordinates } = request.selectedLocation
      structuredHints.push(
        `地图选定位置：${name}（坐标 ${coordinates.lng.toFixed(4)}, ${coordinates.lat.toFixed(4)}）`
      )
    }

    const hintBlock = structuredHints.length
      ? `\n附加参考信息（若与用户自由描述冲突，请以语音原意为准）：\n${structuredHints.join('\n')}\n`
      : ''

  return `你是一名专业旅行策划师。用户以自由描述提供需求，该描述可能包含语音文本与表单选项的汇总，请基于该描述生成详尽、可执行的旅行计划，并仅输出符合下列结构的合法 JSON：\n核心指引：务必以自由描述（语音优先）中的目的地为主要规划城市，禁止默认北京或任何未提及的城市。\n输出要求：请在 plan 中额外包含 "destinationAddress"（尽量详细的地址字符串，可包含国家/城市/行政区）以及 "mapCenter"（包含 "lat" 与 "lng" 两个浮点数）的字段，用于后续地图与天气定位。\n自由描述汇总：${freeform}${hintBlock}\nJSON 输出结构示例（仅供结构参考，请替换为真实内容）：\n{\n  "plan": {\n    "id": "字符串",\n    "destination": "字符串",\n    "destinationAddress": "字符串",\n    "startDate": "YYYY-MM-DD",\n    "endDate": "YYYY-MM-DD",\n    "travelers": 2,\n    "budget": 12000,\n    "interests": ["美食", "艺术"],\n    "pace": "relaxed",\n    "notes": "可选说明",\n    "summary": "行程摘要",\n    "highlights": ["亮点 A", "亮点 B"],\n    "mapCenter": { "lat": 35.6895, "lng": 139.6917 },\n    "days": [\n      {\n        "date": "YYYY-MM-DD",\n        "headline": "每日概览",\n        "summary": "每日摘要",\n        "activities": [\n          {\n            "time": "上午",\n            "title": "活动标题",\n            "description": "活动描述",\n            "location": "活动地点",\n            "tips": "活动提示"\n          }\n        ]\n      }\n    ],\n    "tips": ["建议 1", "建议 2"]\n  }\n}`
  }

  const interestList = request.interests.join(', ')
  const locationHint = request.selectedLocation
    ? `地图选定位置：${request.selectedLocation.name}（坐标 ${request.selectedLocation.coordinates.lng.toFixed(4)}, ${request.selectedLocation.coordinates.lat.toFixed(4)}）\n`
    : ''
  const destinationDirective = `请以用户提供的目的地（若为空则结合自由描述）为核心规划，禁止默认北京或与用户描述不符的城市。`

  return `你是一名专业旅行策划师。请根据以下结构化信息生成详细、可执行的旅行计划，并仅输出符合下列结构的合法 JSON：\n${destinationDirective}\n输出要求：请在 plan 中额外包含 "destinationAddress"（尽量详细的地址字符串，可包含国家/城市/行政区）以及 "mapCenter"（包含 "lat" 与 "lng" 两个浮点数）的字段，用于后续地图与天气定位。\n目的地：${request.destination || '未指定目的地'}\n出发日期：${request.startDate || '未提供'}\n结束日期：${request.endDate || '未提供'}\n出行人数：${request.travelers || '未提供'}\n预算金额：${request.budget || '未提供'} 元\n旅行节奏：${request.pace}\n兴趣偏好：${interestList || '无特殊偏好'}\n${locationHint}补充说明：${request.notes || '无'}\n\nJSON 输出结构示例（仅供结构参考，请替换为真实内容）：\n{\n  "plan": {\n    "id": "字符串",\n    "destination": "字符串",\n    "destinationAddress": "字符串",\n    "startDate": "YYYY-MM-DD",\n    "endDate": "YYYY-MM-DD",\n    "travelers": 2,\n    "budget": 12000,\n    "interests": ["美食", "艺术"],\n    "pace": "relaxed",\n    "notes": "可选说明",\n    "summary": "行程摘要",\n    "highlights": ["亮点 A", "亮点 B"],\n    "mapCenter": { "lat": 35.6895, "lng": 139.6917 },\n    "days": [\n      {\n        "date": "YYYY-MM-DD",\n        "headline": "每日概览",\n        "summary": "每日摘要",\n        "activities": [\n          {\n            "time": "上午",\n            "title": "活动标题",\n            "description": "活动描述",\n            "location": "活动地点",\n            "tips": "活动提示"\n          }\n        ]\n      }\n    ],\n    "tips": ["建议 1", "建议 2"]\n  }\n}`
}
const fallbackPlan = (request: PlannerRequest): TripPlan => {
  const start = request.startDate ? new Date(request.startDate) : null
  const end = request.endDate ? new Date(request.endDate) : null

  const startIsValid = start instanceof Date && !Number.isNaN(start.getTime())
  const endIsValid = end instanceof Date && !Number.isNaN(end.getTime())

  const startDate = startIsValid ? start : new Date()
  const endDate = endIsValid && end!.getTime() >= startDate.getTime() ? end! : new Date(startDate.getTime() + 24 * 60 * 60 * 1000)

  const millisPerDay = 24 * 60 * 60 * 1000
  const span = Math.max(endDate.getTime() - startDate.getTime(), millisPerDay)
  const dayCount = Math.max(1, Math.ceil(span / millisPerDay))

  const days: TripDay[] = Array.from({ length: dayCount }).map((_, index) => {
    const date = new Date(startDate)
    date.setDate(date.getDate() + index)
    return {
      date: date.toISOString().split('T')[0],
      headline: `${request.destination || '旅行'} · 第 ${index + 1} 天`,
      summary: '探索当地景点，自由安排时光。',
      activities: [
        {
          time: '上午',
          title: '抵达与入住',
          description: '安排交通与酒店入住，稍作休息。',
        },
        {
          time: '下午',
          title: '城市漫步',
          description: '体验当地街区与文化，感受日常生活。',
        },
        {
          time: '晚上',
          title: '特色餐厅品尝',
          description: '选择一家评价不错的餐厅，品尝当地特色美食。',
        },
      ],
    }
  })

  return {
    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
    destination: request.destination || '未指定目的地',
    destinationAddress: request.destination || '未提供详细地址',
    startDate: startDate.toISOString().split('T')[0],
    endDate: endDate.toISOString().split('T')[0],
    travelers: Number.isFinite(request.travelers) && request.travelers > 0 ? request.travelers : 2,
    budget: Number.isFinite(request.budget) && request.budget > 0 ? request.budget : 8000,
    interests: request.interests?.length ? request.interests : ['景点探索', '美食体验'],
    pace: request.pace ?? 'balanced',
    notes: request.notes,
    summary: `${request.destination || '旅行目的地'} ${dayCount} 天行程（自动生成占位方案）`,
    highlights: ['自动生成占位方案——请配置模型以获取真实规划'],
    days,
    tips: ['配置模型后重新生成以获取定制化行程', '提前预订核心景点与餐厅'],
    createdAt: new Date().toISOString(),
    mapCenter: request.selectedLocation?.coordinates,
  }
}

const extractJsonPayload = (raw: string): string | null => {
  if (!raw) return null
  let candidate = raw.trim()

  const fencedMatch = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fencedMatch?.[1]) {
    candidate = fencedMatch[1].trim()
  }

  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    candidate = candidate.slice(firstBrace, lastBrace + 1)
  }

  return candidate || null
}

const isTripPlan = (value: unknown): value is TripPlan => {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<TripPlan>
  return typeof candidate.destination === 'string' && Array.isArray(candidate.days)
}

const parseResponse = (text: string, request: PlannerRequest): PlannerResponse => {
  if (!text) {
    return {
      plan: fallbackPlan(request),
      rawText: '',
    }
  }

  const payload = extractJsonPayload(text)

  if (payload) {
    try {
      const parsed = JSON.parse(payload) as PlannerResponse | TripPlan | { plan: TripPlan }
      const planCandidate: TripPlan | undefined = (parsed as PlannerResponse).plan
        ? (parsed as PlannerResponse).plan
        : isTripPlan(parsed)
          ? (parsed as TripPlan)
          : undefined

      if (planCandidate) {
        const parsedBudget = Number((planCandidate as any).budget)
        const budget = Number.isFinite(parsedBudget) ? parsedBudget : request.budget
        const rawAddress = (planCandidate as any).destinationAddress ?? (planCandidate as any).destination_address
        const destinationAddress = typeof rawAddress === 'string' && rawAddress.trim().length > 0
          ? rawAddress.trim()
          : planCandidate.destination

        const mapCenterCandidate =
          (planCandidate as any).mapCenter ??
          (planCandidate as any).map_center ??
          (planCandidate as any).destinationCoordinates ??
          (planCandidate as any).coordinates ??
          null

        const normalizedCenter = normalizeGeoPoint(mapCenterCandidate)

        return {
          plan: {
            ...planCandidate,
            budget,
            id: planCandidate.id ?? (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)),
            createdAt: planCandidate.createdAt || new Date().toISOString(),
            destinationAddress,
            mapCenter: normalizedCenter ?? planCandidate.mapCenter ?? request.selectedLocation?.coordinates,
          },
          rawText: text,
        }
      }
    } catch (error) {
      console.warn('parseResponse fallback', error)
    }
  }

  return {
    plan: fallbackPlan(request),
    rawText: text,
  }
}

export async function generatePlan(request: PlannerRequest, config: ModelConfig): Promise<PlannerResponse> {
  const prompt = buildPrompt(request)

  if (!config.apiKey) {
    throw new Error('请在设置中提供 DeepSeek API Key')
  }

  const response = await fetch(DEEPSEEK_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: [
        {
          role: 'system',
          content: '你是一名旅行策划师，请仅输出符合 JSON Schema 的旅行计划 JSON。',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.7,
      response_format: {
        type: 'json_object',
      },
      max_tokens: 1800,
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`DeepSeek 请求失败：${response.status} ${errorText}`)
  }

  const data = await response.json()
  const text = data.choices?.[0]?.message?.content ?? ''
  return parseResponse(text, request)
}
