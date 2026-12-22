import React, { useCallback, useEffect, useState } from 'react';
import { Beer, Cloud, HardDrive, Home, PlusCircle } from 'lucide-react';
import { isSupabaseConfigured, supabaseClient } from './lib/supabaseClient';
import {
  createPartyEvent,
  deleteParticipantResponse,
  fetchEventWithResponses,
  fetchRecentEvents,
  updatePartyEventDetails,
  upsertParticipantResponse,
} from './lib/storageService';
import { CreateEventInput, ParticipantResponse, PartyEvent, UpsertResponseInput } from './types';
import { CreateEventForm } from './components/CreateEventForm';
import { EventDetailView } from './components/EventDetailView';

/**
 * URLパス（/e/:eventId）またはクエリ（?event=:eventId）からイベントIDを読み取る
 */
function parseEventIdFromUrl(): string | null {
  const pathMatch = window.location.pathname.match(/^\/e\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  const params = new URLSearchParams(window.location.search);
  return params.get('event');
}

/**
 * アプリ全体のルートコンポーネント
 */
export const App: React.FC = () => {
  const [activeEventId, setActiveEventId] = useState<string | null>(() => parseEventIdFromUrl());
  const [currentEvent, setCurrentEvent] = useState<PartyEvent | null>(null);
  const [responses, setResponses] = useState<ParticipantResponse[]>([]);
  const [recentEvents, setRecentEvents] = useState<PartyEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');

  // URLを更新して画面遷移するヘルパー
  const navigateToEvent = useCallback((eventId: string | null) => {
    if (eventId) {
      window.history.pushState({}, '', `/e/${eventId}`);
    } else {
      window.history.pushState({}, '', '/');
    }
    setActiveEventId(eventId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // ブラウザの戻る・進むボタンへの対応
  useEffect(() => {
    const onPopState = () => {
      setActiveEventId(parseEventIdFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // 最近開いたイベント一覧を取得する
  const reloadRecentList = useCallback(async () => {
    const recents = await fetchRecentEvents();
    setRecentEvents(recents);
  }, []);

  // 選択中のイベント詳細を読み込む
  const reloadCurrentEvent = useCallback(async (eventId: string) => {
    setIsLoading(true);
    setLoadError('');
    try {
      const { event, responses: fetchedResponses } = await fetchEventWithResponses(eventId);
      setCurrentEvent(event);
      setResponses(fetchedResponses);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '読み込み中にエラーが発生しました');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadRecentList();
    if (activeEventId) {
      reloadCurrentEvent(activeEventId);
    } else {
      setCurrentEvent(null);
      setResponses([]);
    }
  }, [activeEventId, reloadCurrentEvent, reloadRecentList]);

  // Supabaseリアルタイム購読（他の参加者が回答したら自動で最新状態に更新する）
  useEffect(() => {
    const client = supabaseClient;
    if (!activeEventId || !isSupabaseConfigured || !client) return;
    if (activeEventId === 'demo-year-end-party') return;

    const channel = client
      .channel(`party-room-${activeEventId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'party_responses',
          filter: `event_id=eq.${activeEventId}`,
        },
        () => {
          reloadCurrentEvent(activeEventId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'party_events',
          filter: `id=eq.${activeEventId}`,
        },
        () => {
          reloadCurrentEvent(activeEventId);
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [activeEventId, reloadCurrentEvent]);

  // 新規イベント作成ハンドラ
  const handleCreateEvent = async (input: CreateEventInput) => {
    const created = await createPartyEvent(input);
    await reloadRecentList();
    navigateToEvent(created.id);
  };

  // 出欠回答の保存ハンドラ
  const handleSaveResponse = async (input: UpsertResponseInput) => {
    await upsertParticipantResponse(input);
    if (activeEventId) {
      await reloadCurrentEvent(activeEventId);
    }
  };

  // 出欠回答の削除ハンドラ
  const handleDeleteResponse = async (responseId: string) => {
    if (!activeEventId) return;
    await deleteParticipantResponse(activeEventId, responseId);
    await reloadCurrentEvent(activeEventId);
  };

  // イベント詳細（確定日・会場・割り勘設定）の更新ハンドラ
  const handleUpdateEventDetails = async (
    patch: Parameters<typeof updatePartyEventDetails>[1]
  ) => {
    if (!activeEventId) return;
    await updatePartyEventDetails(activeEventId, patch);
    await reloadCurrentEvent(activeEventId);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* ナビゲーションバー */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateToEvent(null)}
            className="flex items-center gap-2 font-extrabold text-lg text-slate-900 hover:text-orange-600 transition cursor-pointer"
          >
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-500 to-rose-500 text-white flex items-center justify-center shadow-xs">
              <Beer className="w-5 h-5" />
            </span>
            <span>カンパイ調整</span>
          </button>

          <div className="flex items-center gap-2.5">
            {/* データ同期状態インジケーター */}
            {isSupabaseConfigured ? (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <Cloud className="w-3.5 h-3.5" />
                クラウド同期ON
              </span>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold"
                title="Supabase環境変数を設定すると自動でクラウドDB同期に切り替わります"
              >
                <HardDrive className="w-3.5 h-3.5" />
                ローカルお試し動作中
              </span>
            )}

            {activeEventId && (
              <button
                type="button"
                onClick={() => navigateToEvent(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                新しくイベントを作る
              </button>
            )}
          </div>
        </div>
      </header>

      {/* メインコンテンツ */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 sm:py-8 space-y-8">
        {activeEventId ? (
          isLoading && !currentEvent ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm font-bold text-slate-500">
              イベント情報を読み込んでいます...
            </div>
          ) : loadError ? (
            <div className="bg-rose-50 rounded-3xl border border-rose-200 p-8 text-center space-y-3">
              <div className="text-rose-700 font-bold">⚠️ {loadError}</div>
              <button
                type="button"
                onClick={() => navigateToEvent(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                トップへ戻る
              </button>
            </div>
          ) : currentEvent ? (
            <EventDetailView
              event={currentEvent}
              responses={responses}
              onSaveResponse={handleSaveResponse}
              onDeleteResponse={handleDeleteResponse}
              onUpdateEventDetails={handleUpdateEventDetails}
            />
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-4">
              <div className="text-lg font-bold text-slate-800">
                指定されたイベントが見つかりませんでした
              </div>
              <p className="text-xs text-slate-500">
                URLが正しいかご確認いただくか、新しくイベントを作成してください。
              </p>
              <button
                type="button"
                onClick={() => navigateToEvent(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-500 text-white text-xs font-bold cursor-pointer"
              >
                <Home className="w-4 h-4" />
                トップページへ戻る
              </button>
            </div>
          )
        ) : (
          <>
            <CreateEventForm
              onSubmit={handleCreateEvent}
              onOpenSample={() => navigateToEvent('demo-year-end-party')}
            />

            {/* 最近閲覧・作成したイベント履歴 */}
            {recentEvents.length > 0 && (
              <section className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-800">
                  🕒 最近開いた・作成したイベント（この端末の履歴）
                </h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {recentEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => navigateToEvent(ev.id)}
                      className="text-left p-3.5 rounded-2xl border border-slate-200 hover:border-orange-400 hover:bg-orange-50/40 transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-sm text-slate-900">{ev.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          候補 {ev.candidateDates.length} 日程
                          {ev.organizerName ? ` • 幹事: ${ev.organizerName}` : ''}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-orange-600 shrink-0">開く →</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="py-6 text-center text-xs text-slate-400">
        カンパイ調整 — URLを送るだけで使える飲み会日程＆幹事サポートツール
      </footer>
    </div>
  );
};

export default App;
