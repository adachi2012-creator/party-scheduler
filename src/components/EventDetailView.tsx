import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Edit3,
  ExternalLink,
  LayoutGrid,
  MapPin,
  MessageSquareShare,
  Sparkles,
  Table,
  Trash2,
  UserPlus,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  AttendanceStatus,
  BillWeightType,
  ParticipantResponse,
  PartyEvent,
  UpsertResponseInput,
} from '../types';

interface EventDetailViewProps {
  event: PartyEvent;
  responses: ParticipantResponse[];
  onSaveResponse: (input: UpsertResponseInput) => Promise<void>;
  onDeleteResponse: (responseId: string) => Promise<void>;
  onUpdateEventDetails: (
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
  ) => Promise<void>;
}

const PARTICIPATION_TAG_OPTIONS = [
  '1次会から参加',
  '少し遅れて合流',
  '2次会も行く！',
  '2次会から参加',
  'ノンアル希望',
];

const CUISINE_OPTIONS = [
  '焼肉・肉バル',
  '海鮮・居酒屋',
  '焼き鳥・串焼き',
  'イタリアン・ビストロ',
  '中華・餃子',
  '鍋・しゃぶしゃぶ',
];

const BUDGET_OPTIONS = ['3,000〜4,000円', '4,000円前後', '5,000円前後', '6,000円以上でもOK'];

/**
 * 出欠記号と配色を返すヘルパー
 */
function getStatusBadge(status: AttendanceStatus | undefined) {
  if (status === 'yes') {
    return { symbol: '◯', label: '参加', className: 'bg-emerald-100 text-emerald-700 border-emerald-300' };
  }
  if (status === 'maybe') {
    return { symbol: '△', label: '調整中', className: 'bg-amber-100 text-amber-700 border-amber-300' };
  }
  if (status === 'no') {
    return { symbol: '×', label: 'NG', className: 'bg-rose-100 text-rose-600 border-rose-200' };
  }
  return { symbol: '-', label: '未選択', className: 'bg-slate-100 text-slate-400 border-slate-200' };
}

/**
 * イベント詳細・出欠回答・お店アンケート集計・傾斜割り勘コンポーネント
 */
export const EventDetailView: React.FC<EventDetailViewProps> = ({
  event,
  responses,
  onSaveResponse,
  onDeleteResponse,
  onUpdateEventDetails,
}) => {
  // 画面上のアクティブタブ（schedule: 日程・出欠、preferences: お店アンケート、split: 割り勘・集金）
  const [activeSection, setActiveSection] = useState<'schedule' | 'preferences' | 'split'>('schedule');
  // 出欠一覧の表示モード（table: 全体マトリクス表、cards: スマホ向け日程カード）
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // コピー通知メッセージ
  const [copiedType, setCopiedType] = useState<'url' | 'invite' | null>(null);

  // 出欠入力フォームのステート
  const [editingResponseId, setEditingResponseId] = useState<string | undefined>(undefined);
  const [participantName, setParticipantName] = useState('');
  const [answers, setAnswers] = useState<Record<string, AttendanceStatus>>(() => {
    const initial: Record<string, AttendanceStatus> = {};
    event.candidateDates.forEach((d) => {
      initial[d.id] = 'yes';
    });
    return initial;
  });
  const [participationTags, setParticipationTags] = useState<string[]>(['1次会から参加']);
  const [favoriteCuisines, setFavoriteCuisines] = useState<string[]>([]);
  const [budgetPreference, setBudgetPreference] = useState('5,000円前後');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [comment, setComment] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // 会場・お店メモ編集用のステート
  const [venueNameInput, setVenueNameInput] = useState(event.venueName);
  const [venueUrlInput, setVenueUrlInput] = useState(event.venueUrl);
  const [venueSavedToast, setVenueSavedToast] = useState(false);

  // 割り勘用の入力ステート
  const [billAmountInput, setBillAmountInput] = useState(
    event.totalBillAmount > 0 ? String(event.totalBillAmount) : ''
  );
  const [paymentLinkInput, setPaymentLinkInput] = useState(event.paymentLink);

  // 各候補日程ごとの集計スコアを計算し、ベスト日程を特定する
  const dateSummaries = useMemo(() => {
    return event.candidateDates.map((dateItem) => {
      let yesCount = 0;
      let maybeCount = 0;
      let noCount = 0;
      responses.forEach((resp) => {
        const ans = resp.answers[dateItem.id];
        if (ans === 'yes') yesCount += 1;
        else if (ans === 'maybe') maybeCount += 1;
        else if (ans === 'no') noCount += 1;
      });
      // スコア: ◯を重視し、△を補助加点、×が少ない日を優先する
      const score = yesCount * 100 + maybeCount * 25 - noCount * 10;
      return {
        dateItem,
        yesCount,
        maybeCount,
        noCount,
        score,
      };
    });
  }, [event.candidateDates, responses]);

  const topScore = useMemo(() => {
    if (responses.length === 0 || dateSummaries.length === 0) return -9999;
    return Math.max(...dateSummaries.map((s) => s.score));
  }, [dateSummaries, responses.length]);

  // お店ジャンル・予算・NG食材の集計
  const preferenceSummary = useMemo(() => {
    const cuisineCounts: Record<string, number> = {};
    const budgetCounts: Record<string, number> = {};
    const dietaryList: Array<{ name: string; note: string }> = [];

    responses.forEach((r) => {
      r.favoriteCuisines.forEach((c) => {
        cuisineCounts[c] = (cuisineCounts[c] ?? 0) + 1;
      });
      if (r.budgetPreference) {
        budgetCounts[r.budgetPreference] = (budgetCounts[r.budgetPreference] ?? 0) + 1;
      }
      if (r.dietaryNotes) {
        dietaryList.push({ name: r.participantName, note: r.dietaryNotes });
      }
    });

    const sortedCuisines = Object.entries(cuisineCounts).sort((a, b) => b[1] - a[1]);
    const sortedBudgets = Object.entries(budgetCounts).sort((a, b) => b[1] - a[1]);
    return { sortedCuisines, sortedBudgets, dietaryList };
  }, [responses]);

  // 割り勘対象メンバー（確定日があれば確定日に◯または△の人、未確定ならいずれか◯がある人）
  const billParticipants = useMemo(() => {
    const targetDateId =
      event.confirmedDateId ??
      dateSummaries.find((s) => s.score === topScore)?.dateItem.id ??
      event.candidateDates[0]?.id;

    return responses.filter((r) => {
      if (!targetDateId) return true;
      return r.answers[targetDateId] === 'yes' || r.answers[targetDateId] === 'maybe';
    });
  }, [event.confirmedDateId, event.candidateDates, dateSummaries, topScore, responses]);

  // 傾斜割り勘の計算結果（100円単位で綺麗に丸め、端数も表示）
  const splitCalculation = useMemo(() => {
    const total = Number(billAmountInput) || 0;
    if (total <= 0 || billParticipants.length === 0) {
      return { perPersonMap: {} as Record<string, number>, collectedTotal: 0, remainder: 0 };
    }

    const weightFactorMap: Record<BillWeightType, number> = {
      more: 1.25,
      normal: 1.0,
      less: 0.75,
    };

    const participantWeights = billParticipants.map((p) => {
      // 明示的なオーバーライドがなければタグ（「遅れて」「ノンアル」）から自動で少なめ初期値を判定
      const defaultWeight: BillWeightType =
        p.participationTags.includes('少し遅れて合流') ||
        p.participationTags.includes('ノンアル希望') ||
        p.participationTags.includes('2次会から参加')
          ? 'less'
          : 'normal';
      const weightType = event.weightOverrides[p.id] ?? defaultWeight;
      return { id: p.id, weightType, factor: weightFactorMap[weightType] };
    });

    const totalFactor = participantWeights.reduce((acc, cur) => acc + cur.factor, 0);
    const perPersonMap: Record<string, number> = {};
    let sumRounded = 0;

    participantWeights.forEach((pw) => {
      const rawShare = (total * pw.factor) / totalFactor;
      const rounded = Math.ceil(rawShare / 100) * 100;
      perPersonMap[pw.id] = rounded;
      sumRounded += rounded;
    });

    return {
      perPersonMap,
      collectedTotal: sumRounded,
      remainder: sumRounded - total,
    };
  }, [billAmountInput, billParticipants, event.weightOverrides]);

  // URLやLINE案内文をクリップボードへコピーする
  const handleCopyShare = async (mode: 'url' | 'invite') => {
    const shareUrl = window.location.href;
    const textToCopy =
      mode === 'url'
        ? shareUrl
        : `【出欠確認】${event.title}\n${
            event.description ? `${event.description}\n` : ''
          }候補日：\n${event.candidateDates
            .map((d) => `・${d.label}`)
            .join('\n')}\n\n👇こちらのリンクから15秒で回答お願いします！（ログイン不要）\n${shareUrl}`;

    await navigator.clipboard.writeText(textToCopy);
    setCopiedType(mode);
    setTimeout(() => setCopiedType(null), 2200);
  };

  // 既存の参加者をクリックして回答を編集モードに読み込む
  const handleLoadForEdit = (resp: ParticipantResponse) => {
    setEditingResponseId(resp.id);
    setParticipantName(resp.participantName);
    const mergedAnswers: Record<string, AttendanceStatus> = {};
    event.candidateDates.forEach((d) => {
      mergedAnswers[d.id] = resp.answers[d.id] ?? 'yes';
    });
    setAnswers(mergedAnswers);
    setParticipationTags(resp.participationTags);
    setFavoriteCuisines(resp.favoriteCuisines);
    setBudgetPreference(resp.budgetPreference || '5,000円前後');
    setDietaryNotes(resp.dietaryNotes);
    setComment(resp.comment);
    document.getElementById('attendance-form-card')?.scrollIntoView({ behavior: 'smooth' });
  };

  // フォーム入力内容をリセットする
  const resetForm = () => {
    setEditingResponseId(undefined);
    setParticipantName('');
    const resetAns: Record<string, AttendanceStatus> = {};
    event.candidateDates.forEach((d) => {
      resetAns[d.id] = 'yes';
    });
    setAnswers(resetAns);
    setParticipationTags(['1次会から参加']);
    setFavoriteCuisines([]);
    setBudgetPreference('5,000円前後');
    setDietaryNotes('');
    setComment('');
    setFormError('');
  };

  // 出欠回答の保存送信
  const handleResponseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!participantName.trim()) {
      setFormError('お名前（ニックネーム可）を入力してください');
      return;
    }
    setFormError('');
    setIsSaving(true);
    try {
      await onSaveResponse({
        id: editingResponseId,
        eventId: event.id,
        participantName,
        answers,
        participationTags,
        favoriteCuisines,
        budgetPreference,
        dietaryNotes,
        comment,
      });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '保存に失敗しました');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmedDateObj = event.candidateDates.find((d) => d.id === event.confirmedDateId);

  return (
    <div className="space-y-6">
      {/* イベントヘッダー＆共有カード */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {confirmedDateObj ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  開催日決定：{confirmedDateObj.label}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                  募集中 • 現在 {responses.length} 名が回答
                </span>
              )}
              {event.organizerName && (
                <span className="text-xs text-slate-500 font-medium">
                  幹事：{event.organizerName}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{event.title}</h1>
            {event.description && (
              <p className="text-sm text-slate-600 whitespace-pre-wrap leading-relaxed">
                {event.description}
              </p>
            )}
          </div>

          {/* 共有ボタン群 */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopyShare('url')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              {copiedType === 'url' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  URLをコピー完了！
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-500" />
                  URLをコピー
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopyShare('invite')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
            >
              {copiedType === 'invite' ? (
                <>
                  <Check className="w-4 h-4" />
                  LINE/Slack案内文をコピーしました！
                </>
              ) : (
                <>
                  <MessageSquareShare className="w-4 h-4" />
                  LINE / Slack用の案内文をコピー
                </>
              )}
            </button>
          </div>
        </div>

        {/* お店・会場が決まったときの案内バー */}
        {(event.venueName || confirmedDateObj) && (
          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-sm">
              {confirmedDateObj && (
                <div className="font-extrabold text-emerald-900">
                  📅 確定日時：{confirmedDateObj.label}
                </div>
              )}
              {event.venueName && (
                <div className="text-emerald-800 flex items-center gap-1.5 font-medium">
                  <MapPin className="w-4 h-4 shrink-0" />
                  会場：{event.venueName}
                  {event.venueUrl && (
                    <a
                      href={event.venueUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold underline ml-2 text-emerald-700"
                    >
                      地図・お店ページを開く <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* セクション切り替えタブ */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setActiveSection('schedule')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeSection === 'schedule'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            📅 出欠表＆回答（{responses.length}名）
          </button>

          {event.enablePreferencePoll && (
            <button
              type="button"
              onClick={() => setActiveSection('preferences')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeSection === 'preferences'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              お店・予算アンケート＆会場登録
            </button>
          )}

          {event.enableBillSplitter && (
            <button
              type="button"
              onClick={() => setActiveSection('split')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeSection === 'split'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              傾斜割り勘＆集金チェック
            </button>
          )}
        </div>
      </div>

      {/* ==================== タブ1: 日程・出欠セクション ==================== */}
      {activeSection === 'schedule' && (
        <div className="space-y-6">
          {/* 出欠集計カード */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">📊 みんなの出欠状況</h2>
                <p className="text-xs text-slate-500">
                  お名前をクリックすると後からいつでも回答を修正できます。幹事さんは「確定」ボタンで日程を決定できます。
                </p>
              </div>

              {/* 表示切替（表ビュー ⇄ カードビュー） */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Table className="w-3.5 h-3.5" />
                  一覧表
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  スマホカード
                </button>
              </div>
            </div>

            {viewMode === 'table' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b-2 border-slate-100 text-slate-500">
                      <th className="text-left py-3 pr-4 min-w-44">候補日程</th>
                      <th className="text-center py-3 px-2 text-emerald-600 font-extrabold">◯</th>
                      <th className="text-center py-3 px-2 text-amber-600 font-extrabold">△</th>
                      <th className="text-center py-3 px-2 text-rose-500 font-extrabold">×</th>
                      {responses.map((resp) => (
                        <th key={resp.id} className="text-center py-3 px-2.5 min-w-20">
                          <button
                            type="button"
                            onClick={() => handleLoadForEdit(resp)}
                            className="inline-flex items-center gap-1 font-bold text-slate-800 hover:text-orange-600 underline decoration-dotted cursor-pointer"
                            title="クリックして回答を編集"
                          >
                            {resp.participantName}
                            <Edit3 className="w-3 h-3 opacity-60" />
                          </button>
                        </th>
                      ))}
                      <th className="text-right py-3 pl-3 min-w-24">幹事操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dateSummaries.map(({ dateItem, yesCount, maybeCount, noCount, score }) => {
                      const isBest = responses.length > 0 && score === topScore && yesCount > 0;
                      const isConfirmed = event.confirmedDateId === dateItem.id;

                      return (
                        <tr
                          key={dateItem.id}
                          className={
                            isConfirmed
                              ? 'bg-emerald-50/90'
                              : isBest
                              ? 'bg-amber-50/70'
                              : 'hover:bg-slate-50/60'
                          }
                        >
                          <td className="py-3.5 pr-4 font-bold text-slate-900">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isConfirmed && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold">
                                  決定
                                </span>
                              )}
                              {!isConfirmed && isBest && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-400/90 text-slate-900 text-[11px] font-extrabold">
                                  <Crown className="w-3 h-3" /> ベスト候補
                                </span>
                              )}
                              <span>{dateItem.label}</span>
                            </div>
                          </td>
                          <td className="text-center py-3.5 px-2 font-extrabold text-emerald-700">
                            {yesCount}
                          </td>
                          <td className="text-center py-3.5 px-2 font-bold text-amber-600">
                            {maybeCount}
                          </td>
                          <td className="text-center py-3.5 px-2 font-semibold text-rose-500">
                            {noCount}
                          </td>
                          {responses.map((resp) => {
                            const badge = getStatusBadge(resp.answers[dateItem.id]);
                            return (
                              <td key={resp.id} className="text-center py-3.5 px-2.5">
                                <span
                                  className={`inline-flex items-center justify-center w-7 h-7 rounded-full border font-extrabold text-xs ${badge.className}`}
                                >
                                  {badge.symbol}
                                </span>
                              </td>
                            );
                          })}
                          <td className="text-right py-3.5 pl-3">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateEventDetails({
                                  confirmedDateId: isConfirmed ? null : dateItem.id,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                isConfirmed
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              {isConfirmed ? '確定解除' : 'この日に確定'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* スマホ向けカードビュー */
              <div className="grid sm:grid-cols-2 gap-3">
                {dateSummaries.map(({ dateItem, yesCount, maybeCount, noCount, score }) => {
                  const isBest = responses.length > 0 && score === topScore && yesCount > 0;
                  return (
                    <div
                      key={dateItem.id}
                      className={`p-4 rounded-2xl border space-y-2.5 ${
                        isBest ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-slate-900">{dateItem.label}</span>
                        {isBest && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-xs font-extrabold">
                            👑 最多◯
                          </span>
                        )}
                      </div>
                      <div className="flex gap-3 text-xs font-bold">
                        <span className="text-emerald-700">◯ 参加: {yesCount}名</span>
                        <span className="text-amber-700">△ 調整中: {maybeCount}名</span>
                        <span className="text-rose-600">× NG: {noCount}名</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {responses.map((r) => {
                          const b = getStatusBadge(r.answers[dateItem.id]);
                          return (
                            <span
                              key={r.id}
                              className={`px-2 py-0.5 rounded-lg border text-xs font-semibold ${b.className}`}
                            >
                              {b.symbol} {r.participantName}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 参加者ごとのコメント＆参加スタイル一覧 */}
            {responses.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="text-xs font-bold text-slate-500">💬 みんなのひとこと＆参加スタイル</div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {responses.map((resp) => (
                    <div
                      key={resp.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                          <span>{resp.participantName}</span>
                          {resp.participationTags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[11px] font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        {resp.comment && <p className="text-slate-600">「{resp.comment}」</p>}
                        {resp.dietaryNotes && (
                          <p className="text-rose-600 font-medium">⚠️ NG食材等: {resp.dietaryNotes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadForEdit(resp)}
                        className="text-xs text-slate-500 hover:text-orange-600 font-bold shrink-0 cursor-pointer"
                      >
                        編集
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 出欠入力・編集フォーム */}
          <form
            id="attendance-form-card"
            onSubmit={handleResponseSubmit}
            className="bg-white rounded-3xl border-2 border-orange-200 shadow-sm p-5 sm:p-7 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-orange-500" />
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editingResponseId
                    ? `✏️ ${participantName} さんの回答を編集中`
                    : '🙋 あなたの出欠を入力する（15秒）'}
                </h3>
              </div>
              {editingResponseId && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteResponse(editingResponseId);
                      resetForm();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 回答を削除
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    新規入力に戻る
                  </button>
                </div>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                ⚠️ {formError}
              </div>
            )}

            {/* 名前入力 */}
            <div className="space-y-1.5 max-w-md">
              <label className="block text-sm font-bold text-slate-800">
                お名前（ニックネームOK） <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder="例：山田"
                className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none text-sm"
              />
            </div>

            {/* 各候補日の◯△×ワンタップ選択 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-800">候補日程ごとの出欠</label>
                <div className="flex gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const allYes: Record<string, AttendanceStatus> = {};
                      event.candidateDates.forEach((d) => (allYes[d.id] = 'yes'));
                      setAnswers(allYes);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold hover:bg-emerald-100 cursor-pointer"
                  >
                    すべて◯にする
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5">
                {event.candidateDates.map((d) => {
                  const current = answers[d.id] ?? 'yes';
                  return (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80"
                    >
                      <span className="font-bold text-sm text-slate-900">{d.label}</span>
                      <div className="grid grid-cols-3 gap-2 w-full sm:w-72">
                        {(
                          [
                            { key: 'yes', text: '◯ いける', active: 'bg-emerald-600 text-white border-emerald-600' },
                            { key: 'maybe', text: '△ 調整中', active: 'bg-amber-500 text-white border-amber-500' },
                            { key: 'no', text: '× NG', active: 'bg-rose-500 text-white border-rose-500' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [d.id]: opt.key }))}
                            className={`py-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                              current === opt.key
                                ? opt.active + ' shadow-xs'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {opt.text}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 参加スタイルタグ */}
            {event.enableBillSplitter && (
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-800">
                  参加スタイル（当てはまるものをタップ）
                </label>
                <div className="flex flex-wrap gap-2">
                  {PARTICIPATION_TAG_OPTIONS.map((tag) => {
                    const active = participationTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setParticipationTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* お店・予算アンケート入力欄 */}
            {event.enablePreferencePoll && (
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-4">
                <div className="text-xs font-extrabold text-orange-800 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  お店選びアンケート（任意・複数選択OK）
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-700">食べたいジャンル</div>
                  <div className="flex flex-wrap gap-1.5">
                    {CUISINE_OPTIONS.map((cuisine) => {
                      const selected = favoriteCuisines.includes(cuisine);
                      return (
                        <button
                          key={cuisine}
                          type="button"
                          onClick={() =>
                            setFavoriteCuisines((prev) =>
                              prev.includes(cuisine)
                                ? prev.filter((c) => c !== cuisine)
                                : [...prev, cuisine]
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            selected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {cuisine}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">希望の予算感</label>
                    <select
                      value={budgetPreference}
                      onChange={(e) => setBudgetPreference(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                    >
                      {BUDGET_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">
                      アレルギー・苦手なもの（任意）
                    </label>
                    <input
                      type="text"
                      value={dietaryNotes}
                      onChange={(e) => setDietaryNotes(e.target.value)}
                      placeholder="例：パクチー苦手、甲殻類NG"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ひとことコメント */}
            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800">ひとことメモ（任意）</label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="例：金曜だと嬉しいです！20時頃に駆けつけます！"
                className="w-full px-4 py-2.5 rounded-2xl border border-slate-300 focus:border-orange-500 outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-extrabold text-sm sm:text-base shadow-md hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
            >
              {isSaving
                ? '保存中...'
                : editingResponseId
                ? '✅ 回答を上書き保存する'
                : '✨ 出欠を登録する'}
            </button>
          </form>
        </div>
      )}

      {/* ==================== タブ2: お店・予算アンケート集計＆会場設定 ==================== */}
      {activeSection === 'preferences' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-5">
            <h2 className="text-lg font-extrabold text-slate-900">🍽️ みんなの食べたいもの＆予算集計</h2>

            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-500">人気ジャンルランキング</div>
              {preferenceSummary.sortedCuisines.length === 0 ? (
                <p className="text-xs text-slate-400">まだジャンル投票がありません</p>
              ) : (
                preferenceSummary.sortedCuisines.map(([cuisine, count]) => {
                  const pct = Math.round((count / Math.max(responses.length, 1)) * 100);
                  return (
                    <div key={cuisine} className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{cuisine}</span>
                        <span className="text-orange-600">{count} 票</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full"
                          style={{ width: `${Math.max(pct, 12)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-slate-500">希望予算の内訳</div>
              <div className="flex flex-wrap gap-2">
                {preferenceSummary.sortedBudgets.map(([budget, count]) => (
                  <span
                    key={budget}
                    className="px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-slate-800"
                  >
                    💰 {budget}：{count}名
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-bold text-rose-600">⚠️ アレルギー・NG食材メモ</div>
              {preferenceSummary.dietaryList.length === 0 ? (
                <p className="text-xs text-slate-400">特記事項はありません</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {preferenceSummary.dietaryList.map((item, i) => (
                    <li key={i} className="p-2 rounded-xl bg-rose-50 text-rose-800 font-medium">
                      <strong>{item.name}：</strong>
                      {item.note}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* 会場登録フォーム */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">📍 決まったお店・会場をみんなに共有</h2>
            <p className="text-xs text-slate-500">
              お店を予約したらここに入力しておくと、イベントページ最上部に地図・食べログ等のリンクが表示されます！
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">お店の名前・集合場所</label>
              <input
                type="text"
                value={venueNameInput}
                onChange={(e) => setVenueNameInput(e.target.value)}
                placeholder="例：焼肉 ◯◯ 新宿東口店（19:30予約名：足立）"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                お店ページ・GoogleマップのURL
              </label>
              <input
                type="url"
                value={venueUrlInput}
                onChange={(e) => setVenueUrlInput(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                await onUpdateEventDetails({
                  venueName: venueNameInput.trim(),
                  venueUrl: venueUrlInput.trim(),
                });
                setVenueSavedToast(true);
                setTimeout(() => setVenueSavedToast(false), 2000);
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
            >
              {venueSavedToast ? '✅ 会場情報を保存しました！' : '会場情報を保存してページ上部に表示'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== タブ3: 傾斜割り勘＆集金チェック ==================== */}
      {activeSection === 'split' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7 space-y-6">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">💴 ワンタップ傾斜割り勘＆PayPay集金管理</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              「少し遅れて合流」「ノンアル希望」を選んだ人は自動で「少なめ（0.75倍）」が初期設定されます（手動変更もOK）。
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">お会計の合計金額（円）</label>
              <input
                type="number"
                min={0}
                step={100}
                value={billAmountInput}
                onChange={(e) => setBillAmountInput(e.target.value)}
                onBlur={() =>
                  onUpdateEventDetails({ totalBillAmount: Number(billAmountInput) || 0 })
                }
                placeholder="例：28000"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                幹事のPayPay受け取りリンク等（任意）
              </label>
              <input
                type="url"
                value={paymentLinkInput}
                onChange={(e) => setPaymentLinkInput(e.target.value)}
                onBlur={() => onUpdateEventDetails({ paymentLink: paymentLinkInput.trim() })}
                placeholder="https://qr.paypay.ne.jp/..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {paymentLinkInput && (
            <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-sky-900">
                📱 送金リンクが設定されています。参加者はこちらから送金できます：
              </span>
              <a
                href={paymentLinkInput}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 shrink-0"
              >
                送金リンクを開く
              </a>
            </div>
          )}

          {/* メンバーごとの金額と集金チェック */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between text-xs font-bold text-slate-600">
              <span>参加メンバー（{billParticipants.length}名）</span>
              <span>
                集金済み：{event.paidParticipantIds.length} / {billParticipants.length} 名
              </span>
            </div>

            {billParticipants.length === 0 ? (
              <p className="text-xs text-slate-400">参加予定（◯または△）のメンバーがまだいません</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {billParticipants.map((person) => {
                  const autoLess =
                    person.participationTags.includes('少し遅れて合流') ||
                    person.participationTags.includes('ノンアル希望') ||
                    person.participationTags.includes('2次会から参加');
                  const weightType: BillWeightType =
                    event.weightOverrides[person.id] ?? (autoLess ? 'less' : 'normal');
                  const amount = splitCalculation.perPersonMap[person.id] ?? 0;
                  const isPaid = event.paidParticipantIds.includes(person.id);

                  return (
                    <div
                      key={person.id}
                      className={`p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                        isPaid ? 'bg-emerald-50/50' : 'bg-white'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-36">
                        <div className="font-bold text-sm text-slate-900">
                          {person.participantName}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {person.participationTags.map((t) => (
                            <span
                              key={t}
                              className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* 傾斜切替ボタン */}
                      <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
                        {(
                          [
                            { key: 'more', label: '多め' },
                            { key: 'normal', label: '通常' },
                            { key: 'less', label: '少なめ' },
                          ] as const
                        ).map((w) => (
                          <button
                            key={w.key}
                            type="button"
                            onClick={() =>
                              onUpdateEventDetails({
                                weightOverrides: { ...event.weightOverrides, [person.id]: w.key },
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                              weightType === w.key
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-500'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>

                      {/* 金額＆支払いチェック */}
                      <div className="flex items-center gap-3 ml-auto">
                        <span className="text-base font-extrabold text-slate-900 tabular-nums">
                          {amount.toLocaleString()} 円
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextPaid = isPaid
                              ? event.paidParticipantIds.filter((id) => id !== person.id)
                              : [...event.paidParticipantIds, person.id];
                            onUpdateEventDetails({ paidParticipantIds: nextPaid });
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                            isPaid
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          }`}
                        >
                          {isPaid ? '✓ 支払済' : '未払い'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {splitCalculation.collectedTotal > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 text-xs text-slate-600 flex flex-wrap justify-between gap-2">
                <span>
                  集金合計（100円単位切り上げ）：
                  <strong className="text-slate-900 ml-1">
                    {splitCalculation.collectedTotal.toLocaleString()} 円
                  </strong>
                </span>
                <span>
                  お釣り・幹事端数調整：
                  <strong className="text-emerald-700 ml-1">
                    +{splitCalculation.remainder.toLocaleString()} 円
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};