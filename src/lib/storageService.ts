import { supabaseClient, isSupabaseConfigured } from './supabaseClient';
import {
  PartyEvent,
  ParticipantResponse,
  CreateEventInput,
  UpsertResponseInput,
  BillWeightType,
} from '../types';

const LOCAL_EVENTS_KEY = 'party_scheduler_events_v1';
const LOCAL_RESPONSES_KEY = 'party_scheduler_responses_v1';
const RECENT_EVENT_IDS_KEY = 'party_scheduler_recent_ids_v1';

/**
 * 短くて共有しやすいランダムIDを生成する
 */
export function generateShortId(length = 10): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
  const randomValues = new Uint32Array(length);
  crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (val) => chars[val % chars.length]).join('');
}

/**
 * 初回起動時にすぐ触って試せるサンプルイベントを初期化する
 */
function ensureSampleDataInLocal(): void {
  const existingRaw = localStorage.getItem(LOCAL_EVENTS_KEY);
  if (existingRaw) return;

  const sampleEventId = 'demo-year-end-party';
  const sampleEvent: PartyEvent = {
    id: sampleEventId,
    title: '🍻 年末お疲れさま飲み会！',
    description: '今年もお疲れさまでした！新宿・渋谷あたりで19:30頃から楽しく飲みましょう！遅れての合流や2次会からの参加も大歓迎です✨',
    organizerName: '足立',
    candidateDates: [
      { id: 'd1', label: '12/25 (木) 19:30〜', isoDate: '2026-12-25', startTime: '19:30〜' },
      { id: 'd2', label: '12/26 (金) 19:30〜', isoDate: '2026-12-26', startTime: '19:30〜' },
      { id: 'd3', label: '12/27 (土) 18:30〜', isoDate: '2026-12-27', startTime: '18:30〜' },
    ],
    enablePreferencePoll: true,
    enableBillSplitter: true,
    confirmedDateId: null,
    venueName: '',
    venueUrl: '',
    totalBillAmount: 24000,
    paymentLink: '',
    paidParticipantIds: ['r1'],
    weightOverrides: { r3: 'less' },
    createdAt: new Date().toISOString(),
  };

  const sampleResponses: ParticipantResponse[] = [
    {
      id: 'r1',
      eventId: sampleEventId,
      participantName: '足立（幹事）',
      answers: { d1: 'yes', d2: 'yes', d3: 'yes' },
      participationTags: ['1次会から参加', '2次会も行く！'],
      favoriteCuisines: ['焼肉・肉バル', '海鮮・居酒屋'],
      budgetPreference: '5,000円前後',
      dietaryNotes: '',
      comment: 'お店予約しておきます！希望あればぜひ！',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'r2',
      eventId: sampleEventId,
      participantName: '佐藤',
      answers: { d1: 'maybe', d2: 'yes', d3: 'yes' },
      participationTags: ['1次会から参加'],
      favoriteCuisines: ['焼肉・肉バル', '焼き鳥・串焼き'],
      budgetPreference: '5,000円前後',
      dietaryNotes: '',
      comment: '金曜が一番ありがたいです！お肉食べたい🍖',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'r3',
      eventId: sampleEventId,
      participantName: '鈴木',
      answers: { d1: 'no', d2: 'yes', d3: 'maybe' },
      participationTags: ['少し遅れて合流', 'ノンアル希望'],
      favoriteCuisines: ['海鮮・居酒屋', 'イタリアン・ビストロ'],
      budgetPreference: '4,000円前後',
      dietaryNotes: 'エビ・カニ（甲殻類アレルギー）',
      comment: '金曜なら20時頃に駆けつけます！',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'r4',
      eventId: sampleEventId,
      participantName: '田中',
      answers: { d1: 'yes', d2: 'yes', d3: 'no' },
      participationTags: ['1次会から参加', '2次会も行く！'],
      favoriteCuisines: ['焼肉・肉バル'],
      budgetPreference: '5,000円前後',
      dietaryNotes: '',
      comment: '楽しみにしてます🍻',
      updatedAt: new Date().toISOString(),
    },
  ];

  localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify({ [sampleEventId]: sampleEvent }));
  localStorage.setItem(LOCAL_RESPONSES_KEY, JSON.stringify(sampleResponses));
  saveRecentEventId(sampleEventId);
}

/**
 * SupabaseのDB行データをアプリのPartyEvent型へ変換する
 */
function mapRowToEvent(row: Record<string, unknown>): PartyEvent {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    organizerName: String(row.organizer_name ?? ''),
    candidateDates: (row.candidate_dates as PartyEvent['candidateDates']) ?? [],
    enablePreferencePoll: Boolean(row.enable_preference_poll ?? true),
    enableBillSplitter: Boolean(row.enable_bill_splitter ?? true),
    confirmedDateId: (row.confirmed_date_id as string | null) ?? null,
    venueName: String(row.venue_name ?? ''),
    venueUrl: String(row.venue_url ?? ''),
    totalBillAmount: Number(row.total_bill_amount ?? 0),
    paymentLink: String(row.payment_link ?? ''),
    paidParticipantIds: (row.paid_participant_ids as string[]) ?? [],
    weightOverrides: (row.weight_overrides as Record<string, BillWeightType>) ?? {},
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/**
 * SupabaseのDB行データをParticipantResponse型へ変換する
 */
function mapRowToResponse(row: Record<string, unknown>): ParticipantResponse {
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    participantName: String(row.participant_name ?? ''),
    answers: (row.answers as ParticipantResponse['answers']) ?? {},
    participationTags: (row.participation_tags as string[]) ?? [],
    favoriteCuisines: (row.favorite_cuisines as string[]) ?? [],
    budgetPreference: String(row.budget_preference ?? ''),
    dietaryNotes: String(row.dietary_notes ?? ''),
    comment: String(row.comment ?? ''),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

/**
 * 自分が最近閲覧・作成したイベントIDをブラウザに記録する
 */
export function saveRecentEventId(eventId: string): void {
  try {
    const raw = localStorage.getItem(RECENT_EVENT_IDS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const updated = [eventId, ...list.filter((id) => id !== eventId)].slice(0, 10);
    localStorage.setItem(RECENT_EVENT_IDS_KEY, JSON.stringify(updated));
  } catch {
    // ストレージ制限時は無視する
  }
}

/**
 * 最近閲覧・作成したイベント一覧を取得する
 */
export async function fetchRecentEvents(): Promise<PartyEvent[]> {
  ensureSampleDataInLocal();
  const rawIds = localStorage.getItem(RECENT_EVENT_IDS_KEY);
  const recentIds: string[] = rawIds ? JSON.parse(rawIds) : [];
  if (recentIds.length === 0) return [];

  if (isSupabaseConfigured && supabaseClient) {
    const { data, error } = await supabaseClient
      .from('party_events')
      .select('*')
      .in('id', recentIds);
    if (!error && data && data.length > 0) {
      const mapped = data.map((r) => mapRowToEvent(r as Record<string, unknown>));
      return recentIds
        .map((id) => mapped.find((ev) => ev.id === id))
        .filter((ev): ev is PartyEvent => Boolean(ev));
    }
  }

  const localMapRaw = localStorage.getItem(LOCAL_EVENTS_KEY);
  const localMap: Record<string, PartyEvent> = localMapRaw ? JSON.parse(localMapRaw) : {};
  return recentIds.map((id) => localMap[id]).filter(Boolean);
}

/**
 * 新しい飲み会イベントを作成する
 */
export async function createPartyEvent(input: CreateEventInput): Promise<PartyEvent> {
  const newEvent: PartyEvent = {
    id: generateShortId(10),
    title: input.title.trim(),
    description: input.description.trim(),
    organizerName: input.organizerName.trim(),
    candidateDates: input.candidateDates,
    enablePreferencePoll: input.enablePreferencePoll,
    enableBillSplitter: input.enableBillSplitter,
    confirmedDateId: null,
    venueName: '',
    venueUrl: '',
    totalBillAmount: 0,
    paymentLink: '',
    paidParticipantIds: [],
    weightOverrides: {},
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabaseClient) {
    const { error } = await supabaseClient.from('party_events').insert({
      id: newEvent.id,
      title: newEvent.title,
      description: newEvent.description,
      organizer_name: newEvent.organizerName,
      candidate_dates: newEvent.candidateDates,
      enable_preference_poll: newEvent.enablePreferencePoll,
      enable_bill_splitter: newEvent.enableBillSplitter,
    });
    if (error) {
      throw new Error(`イベント作成に失敗しました: ${error.message}`);
    }
  } else {
    ensureSampleDataInLocal();
    const raw = localStorage.getItem(LOCAL_EVENTS_KEY);
    const eventsMap: Record<string, PartyEvent> = raw ? JSON.parse(raw) : {};
    eventsMap[newEvent.id] = newEvent;
    localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(eventsMap));
  }

  saveRecentEventId(newEvent.id);
  return newEvent;
}

/**
 * 指定IDのイベント詳細と全参加者の回答を取得する
 */
export async function fetchEventWithResponses(eventId: string): Promise<{
  event: PartyEvent | null;
  responses: ParticipantResponse[];
}> {
  ensureSampleDataInLocal();

  if (isSupabaseConfigured && supabaseClient && eventId !== 'demo-year-end-party') {
    const [eventRes, responsesRes] = await Promise.all([
      supabaseClient.from('party_events').select('*').eq('id', eventId).maybeSingle(),
      supabaseClient
        .from('party_responses')
        .select('*')
        .eq('event_id', eventId)
        .order('updated_at', { ascending: true }),
    ]);

    if (eventRes.error) {
      throw new Error(`イベント取得エラー: ${eventRes.error.message}`);
    }
    if (!eventRes.data) {
      return { event: null, responses: [] };
    }

    saveRecentEventId(eventId);
    return {
      event: mapRowToEvent(eventRes.data as Record<string, unknown>),
      responses: (responsesRes.data ?? []).map((r) =>
        mapRowToResponse(r as Record<string, unknown>)
      ),
    };
  }

  // ローカルストレージ（または内蔵サンプル）から取得する
  const eventsRaw = localStorage.getItem(LOCAL_EVENTS_KEY);
  const eventsMap: Record<string, PartyEvent> = eventsRaw ? JSON.parse(eventsRaw) : {};
  const foundEvent = eventsMap[eventId] ?? null;

  const responsesRaw = localStorage.getItem(LOCAL_RESPONSES_KEY);
  const allResponses: ParticipantResponse[] = responsesRaw ? JSON.parse(responsesRaw) : [];
  const filteredResponses = allResponses.filter((r) => r.eventId === eventId);

  if (foundEvent) {
    saveRecentEventId(eventId);
  }
  return { event: foundEvent, responses: filteredResponses };
}

/**
 * イベント情報（確定日程・会場情報・割り勘設定など）を更新する
 */
export async function updatePartyEventDetails(
  eventId: string,
  patch: Partial<
    Pick<
      PartyEvent,
      | 'confirmedDateId'
      | 'venueName'
      | 'venueUrl'
      | 'totalBillAmount'
      | 'paymentLink'
      | 'paidParticipantIds'
      | 'weightOverrides'
    >
  >
): Promise<void> {
  if (isSupabaseConfigured && supabaseClient && eventId !== 'demo-year-end-party') {
    const dbPatch: Record<string, unknown> = {};
    if (patch.confirmedDateId !== undefined) dbPatch.confirmed_date_id = patch.confirmedDateId;
    if (patch.venueName !== undefined) dbPatch.venue_name = patch.venueName;
    if (patch.venueUrl !== undefined) dbPatch.venue_url = patch.venueUrl;
    if (patch.totalBillAmount !== undefined) dbPatch.total_bill_amount = patch.totalBillAmount;
    if (patch.paymentLink !== undefined) dbPatch.payment_link = patch.paymentLink;
    if (patch.paidParticipantIds !== undefined)
      dbPatch.paid_participant_ids = patch.paidParticipantIds;
    if (patch.weightOverrides !== undefined) dbPatch.weight_overrides = patch.weightOverrides;

    const { error } = await supabaseClient.from('party_events').update(dbPatch).eq('id', eventId);
    if (error) {
      throw new Error(`イベント更新エラー: ${error.message}`);
    }
    return;
  }

  const eventsRaw = localStorage.getItem(LOCAL_EVENTS_KEY);
  const eventsMap: Record<string, PartyEvent> = eventsRaw ? JSON.parse(eventsRaw) : {};
  if (!eventsMap[eventId]) return;
  eventsMap[eventId] = { ...eventsMap[eventId], ...patch };
  localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(eventsMap));
}

/**
 * 参加者の出欠・アンケート回答を新規登録または上書き更新する
 */
export async function upsertParticipantResponse(
  input: UpsertResponseInput
): Promise<ParticipantResponse> {
  const responseRecord: ParticipantResponse = {
    id: input.id ?? generateShortId(10),
    eventId: input.eventId,
    participantName: input.participantName.trim(),
    answers: input.answers,
    participationTags: input.participationTags,
    favoriteCuisines: input.favoriteCuisines,
    budgetPreference: input.budgetPreference,
    dietaryNotes: input.dietaryNotes.trim(),
    comment: input.comment.trim(),
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabaseClient && input.eventId !== 'demo-year-end-party') {
    const { error } = await supabaseClient.from('party_responses').upsert({
      id: responseRecord.id,
      event_id: responseRecord.eventId,
      participant_name: responseRecord.participantName,
      answers: responseRecord.answers,
      participation_tags: responseRecord.participationTags,
      favorite_cuisines: responseRecord.favoriteCuisines,
      budget_preference: responseRecord.budgetPreference,
      dietary_notes: responseRecord.dietaryNotes,
      comment: responseRecord.comment,
      updated_at: responseRecord.updatedAt,
    });
    if (error) {
      throw new Error(`回答の保存に失敗しました: ${error.message}`);
    }
    return responseRecord;
  }

  const raw = localStorage.getItem(LOCAL_RESPONSES_KEY);
  const allResponses: ParticipantResponse[] = raw ? JSON.parse(raw) : [];
  const existingIndex = allResponses.findIndex((r) => r.id === responseRecord.id);
  if (existingIndex >= 0) {
    allResponses[existingIndex] = responseRecord;
  } else {
    allResponses.push(responseRecord);
  }
  localStorage.setItem(LOCAL_RESPONSES_KEY, JSON.stringify(allResponses));
  return responseRecord;
}

/**
 * 参加者の回答を削除する
 */
export async function deleteParticipantResponse(
  eventId: string,
  responseId: string
): Promise<void> {
  if (isSupabaseConfigured && supabaseClient && eventId !== 'demo-year-end-party') {
    const { error } = await supabaseClient
      .from('party_responses')
      .delete()
      .eq('id', responseId);
    if (error) {
      throw new Error(`削除に失敗しました: ${error.message}`);
    }
    return;
  }

  const raw = localStorage.getItem(LOCAL_RESPONSES_KEY);
  const allResponses: ParticipantResponse[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(
    LOCAL_RESPONSES_KEY,
    JSON.stringify(allResponses.filter((r) => r.id !== responseId))
  );
}
