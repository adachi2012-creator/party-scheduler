import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';
import { CandidateDate, CreateEventInput } from '../types';
import { generateShortId } from '../lib/storageService';

interface CreateEventFormProps {
  onSubmit: (input: CreateEventInput) => Promise<void>;
  onOpenSample: () => void;
}

const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
const TIME_PRESETS = ['18:30〜', '19:00〜', '19:30〜', '20:00〜', '時間未定'];

/**
 * 日付オブジェクトと開始時刻から見やすい日本語ラベル（例: 12/26 (金) 19:30〜）を作る
 */
function formatCandidateLabel(dateObj: Date, timeSlot: string): string {
  const month = dateObj.getMonth() + 1;
  const day = dateObj.getDate();
  const weekday = WEEKDAY_LABELS[dateObj.getDay()];
  return timeSlot === '時間未定'
    ? `${month}/${day} (${weekday})`
    : `${month}/${day} (${weekday}) ${timeSlot}`;
}

/**
 * YYYY-MM-DD形式の文字列を生成する
 */
function toIsoDateString(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 新規飲み会イベントを作成するフォームコンポーネント
 */
export const CreateEventForm: React.FC<CreateEventFormProps> = ({ onSubmit, onOpenSample }) => {
  const [title, setTitle] = useState('');
  const [organizerName, setOrganizerName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTimePreset, setSelectedTimePreset] = useState('19:30〜');
  const [customCandidateText, setCustomCandidateText] = useState('');
  const [candidateDates, setCandidateDates] = useState<CandidateDate[]>([]);
  const [enablePreferencePoll, setEnablePreferencePoll] = useState(true);
  const [enableBillSplitter, setEnableBillSplitter] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // カレンダー表示用の年月ステート
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // 表示中の月のカレンダーセル配列を計算する
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    const cells: Array<Date | null> = [];
    for (let i = 0; i < firstDayWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= lastDate; day += 1) {
      cells.push(new Date(year, month, day));
    }
    return cells;
  }, [calendarMonth]);

  // カレンダーの日付をタップしたときに候補日を追加または解除する
  const handleDateClick = (dateObj: Date) => {
    const isoDate = toIsoDateString(dateObj);
    const label = formatCandidateLabel(dateObj, selectedTimePreset);
    const alreadyExists = candidateDates.some((d) => d.label === label);

    if (alreadyExists) {
      setCandidateDates((prev) => prev.filter((d) => d.label !== label));
    } else {
      setCandidateDates((prev) => [
        ...prev,
        {
          id: generateShortId(6),
          label,
          isoDate,
          startTime: selectedTimePreset,
        },
      ]);
    }
  };

  // 自由入力で候補日程を追加する
  const handleAddCustomCandidate = () => {
    const trimmed = customCandidateText.trim();
    if (!trimmed) return;
    setCandidateDates((prev) => [
      ...prev,
      {
        id: generateShortId(6),
        label: trimmed,
      },
    ]);
    setCustomCandidateText('');
  };

  // フォーム送信処理
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!title.trim()) {
      setErrorMessage('イベント名を入力してください（例：年末お疲れさま飲み会！）');
      return;
    }
    if (candidateDates.length === 0) {
      setErrorMessage('カレンダーをタップして、候補日程を1つ以上選んでください');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        title,
        description,
        organizerName,
        candidateDates,
        enablePreferencePoll,
        enableBillSplitter,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '作成中にエラーが発生しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ヒーローバナー */}
      <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 rounded-3xl p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/20 backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" />
              ログイン不要・URLを送るだけで全員回答OK
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              日程調整からお店選び・割り勘まで、30秒で作成🍻
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">
              LINEやSlackにURLを貼るだけ！みんなの出欠（◯△×）だけでなく、食べたいもの投票や当日の傾斜割り勘・PayPay集金まで1ページで完結します。
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSample}
            className="px-4 py-2.5 rounded-2xl bg-white text-orange-600 font-bold text-sm shadow-md hover:bg-amber-50 transition cursor-pointer shrink-0"
          >
            👀 サンプル画面を見てみる
          </button>
        </div>
      </div>

      {/* イベント作成メインカード */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-8 space-y-7"
      >
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            ✨ 新しい飲み会・イベントをつくる
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            後から日程の確定やお店URL・割り勘金額の追加も自由にできます
          </p>
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            ⚠️ {errorMessage}
          </div>
        )}

        {/* STEP 1: 基本情報 */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-sm font-bold text-slate-800">
              ① イベント名 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：🍻 年末お疲れさま飲み会！ / 新年会＆歓迎会"
              className="w-full px-4 py-3 rounded-2xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-slate-800">幹事のお名前（任意）</label>
            <input
              type="text"
              value={organizerName}
              onChange={(e) => setOrganizerName(e.target.value)}
              placeholder="例：足立"
              className="w-full px-4 py-3 rounded-2xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-bold text-slate-800">メモ・案内文（任意）</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="例：新宿か渋谷あたりで19:30スタート予定！金曜までに回答お願いします🙌"
            className="w-full px-4 py-3 rounded-2xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none text-sm"
          />
        </div>

        {/* STEP 2: カレンダーで候補日程を選択 */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4 text-orange-500" />
              ② カレンダーをタップして候補日を追加 <span className="text-rose-500">*</span>
            </label>

            {/* 開始時間プリセット */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                開始時間:
              </span>
              {TIME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSelectedTimePreset(preset)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                    selectedTimePreset === preset
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-5 items-start">
            {/* ミニカレンダー */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60">
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                    )
                  }
                  className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-sm text-slate-800">
                  {calendarMonth.getFullYear()}年 {calendarMonth.getMonth() + 1}月
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                    )
                  }
                  className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-500 mb-1">
                {WEEKDAY_LABELS.map((w, idx) => (
                  <div
                    key={w}
                    className={idx === 0 ? 'text-rose-500' : idx === 6 ? 'text-blue-500' : ''}
                  >
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((dateObj, idx) => {
                  if (!dateObj) {
                    return <div key={`empty-${idx}`} className="h-9" />;
                  }
                  const isoDate = toIsoDateString(dateObj);
                  const isSelected = candidateDates.some((d) => d.isoDate === isoDate);
                  const dayOfWeek = dateObj.getDay();

                  return (
                    <button
                      key={isoDate}
                      type="button"
                      onClick={() => handleDateClick(dateObj)}
                      className={`h-9 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? 'bg-orange-500 text-white shadow-sm scale-105'
                          : 'bg-white border border-slate-200/80 hover:border-orange-400 hover:bg-orange-50 ' +
                            (dayOfWeek === 0
                              ? 'text-rose-600'
                              : dayOfWeek === 6
                              ? 'text-blue-600'
                              : 'text-slate-700')
                      }`}
                    >
                      {dateObj.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 選択済み候補リスト */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-slate-600">
                選択中の候補日程（{candidateDates.length}件）
              </div>

              {candidateDates.length === 0 ? (
                <div className="p-6 rounded-2xl border-2 border-dashed border-slate-200 text-center text-xs text-slate-400">
                  左のカレンダーの日付をタップするとここに候補日が追加されます
                </div>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {candidateDates.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-amber-50/70 border border-amber-200 text-sm font-semibold text-slate-800"
                    >
                      <span>
                        <span className="text-xs text-orange-600 mr-2">候補{idx + 1}</span>
                        {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCandidateDates((prev) => prev.filter((d) => d.id !== item.id))
                        }
                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                        title="削除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* 自由記述での候補追加 */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customCandidateText}
                  onChange={(e) => setCustomCandidateText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomCandidate();
                    }
                  }}
                  placeholder="自由入力で追加（例：来週金曜ランチ）"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomCandidate}
                  className="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 cursor-pointer"
                >
                  ＋追加
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* STEP 3: プラスアルファ機能のON/OFF */}
        <div className="space-y-2.5">
          <label className="block text-sm font-bold text-slate-800">
            ③ 飲み会お助けオプション（必要なものだけONにできます）
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label
              className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer transition ${
                enablePreferencePoll
                  ? 'border-orange-400 bg-orange-50/50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={enablePreferencePoll}
                onChange={(e) => setEnablePreferencePoll(e.target.checked)}
                className="mt-1 accent-orange-500 w-4 h-4"
              />
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-orange-500" />
                  お店・予算・NG食材アンケート
                </div>
                <p className="text-xs text-slate-500">
                  「焼肉・海鮮」などの希望ジャンル、予算感、アレルギーを日程と同時に集計します
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer transition ${
                enableBillSplitter
                  ? 'border-orange-400 bg-orange-50/50'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <input
                type="checkbox"
                checked={enableBillSplitter}
                onChange={(e) => setEnableBillSplitter(e.target.checked)}
                className="mt-1 accent-orange-500 w-4 h-4"
              />
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-orange-500" />
                  遅刻/2次会タグ＆傾斜割り勘・集金チェック
                </div>
                <p className="text-xs text-slate-500">
                  「遅れて参加・ノンアル」の傾斜割り勘計算とPayPayリンク・集金チェックが使えます
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* 作成ボタン */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-extrabold text-base shadow-md hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
        >
          {isSubmitting ? '作成しています...' : '🎉 イベントを作成して招待URLを発行する'}
        </button>
      </form>
    </div>
  );
};
