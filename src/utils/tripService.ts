import type { TripPlan } from '../types'
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient'

const TABLE_NAME = 'trip_plans'

interface TripRow {
  id: string
  user_id: string
  plan: TripPlan
  created_at: string
  updated_at?: string
}

const normalizePlan = (row: TripRow): TripPlan => {
  const plan = row.plan ?? ({} as TripPlan)
  return {
    ...plan,
    id: row.id,
    createdAt: plan.createdAt || row.created_at,
  }
}

export async function listRemoteTrips(userId: string): Promise<TripPlan[]> {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured() || !client) {
    throw new Error('Supabase 未配置，无法加载云端行程。')
  }
  const { data, error } = await client
    .from(TABLE_NAME)
    .select('id, user_id, plan, created_at, updated_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return ((data as TripRow[]) ?? []).map(normalizePlan)
}

export async function upsertRemoteTrip(plan: TripPlan, userId: string): Promise<TripPlan> {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured() || !client) {
    throw new Error('Supabase 未配置，无法同步行程。')
  }
  const payload = {
    id: plan.id,
    user_id: userId,
    plan,
    created_at: plan.createdAt ?? new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await client
    .from(TABLE_NAME)
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single()

  if (error) {
    throw error
  }

  return normalizePlan(data as TripRow)
}

export async function deleteRemoteTrip(id: string, userId: string): Promise<void> {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured() || !client) {
    throw new Error('Supabase 未配置，无法删除云端行程。')
  }
  const { error } = await client
    .from(TABLE_NAME)
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) {
    throw error
  }
}

export async function replaceRemoteTrip(id: string, nextPlan: TripPlan, userId: string): Promise<TripPlan> {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured() || !client) {
    throw new Error('Supabase 未配置，无法更新云端行程。')
  }
  const payload = {
    id,
    user_id: userId,
    plan: nextPlan,
    created_at: nextPlan.createdAt ?? new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await client
    .from(TABLE_NAME)
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single()

  if (error) {
    throw error
  }

  return normalizePlan(data as TripRow)
}

export async function clearRemoteTrips(userId: string): Promise<void> {
  const client = getSupabaseClient()
  if (!isSupabaseConfigured() || !client) {
    throw new Error('Supabase 未配置，无法清空云端行程。')
  }
  const { error } = await client
    .from(TABLE_NAME)
    .delete()
    .eq('user_id', userId)

  if (error) {
    throw error
  }
}
