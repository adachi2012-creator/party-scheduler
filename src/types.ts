/**
 * 出欠のステータスを表す型（yes: ◯ 参加、maybe: △ 調整中、no: × 不参加）
 */
export type AttendanceStatus = 'yes' | 'maybe' | 'no';

/**
 * 候補日程1件のデータ構造
 */
export interface CandidateDate {
  id: string;
  label: string;
  isoDate?: string;
  startTime?: string;
}

/**
 * 傾斜割り勘の重み種別（more: 多め、normal: 通常、less: 少なめ）
 */
export type BillWeightType = 'more' | 'normal' | 'less';

/**
 * イベント本体のデータ構造
 */
export interface PartyEvent {
  id: string;
  title: string;
  description: string;
  organizerName: string;
  candidateDates: CandidateDate[];
  enablePreferencePoll: boolean;
  enableBillSplitter: boolean;
  confirmedDateId: string | null;
  venueName: string;
  venueUrl: string;
  totalBillAmount: number;
  paymentLink: string;
  paidParticipantIds: string[];
  weightOverrides: Record<string, BillWeightType>;
  createdAt: string;
}

/**
 * 参加者1名分の出欠・アンケート回答データ構造
 */
export interface ParticipantResponse {
  id: string;
  eventId: string;
  participantName: string;
  answers: Record<string, AttendanceStatus>;
  participationTags: string[];
  favoriteCuisines: string[];
  budgetPreference: string;
  dietaryNotes: string;
  comment: string;
  updatedAt: string;
}

/**
 * 新規イベント作成時の入力ペイロード
 */
export interface CreateEventInput {
  title: string;
  description: string;
  organizerName: string;
  candidateDates: CandidateDate[];
  enablePreferencePoll: boolean;
  enableBillSplitter: boolean;
}

/**
 * 出欠登録・更新時の入力ペイロード
 */
export interface UpsertResponseInput {
  id?: string;
  eventId: string;
  participantName: string;
  answers: Record<string, AttendanceStatus>;
  participationTags: string[];
  favoriteCuisines: string[];
  budgetPreference: string;
  dietaryNotes: string;
  comment: string;
}
