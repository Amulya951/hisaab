import { useEffect, useState, type ReactNode } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useHisaab } from './store/useHisaab';
import { useActiveGroupView } from './store/useGroupView';
import { buildSummaryText } from './lib/summary';
import { copyText } from './utils/clipboard';
import { Header } from './components/Header';
import { GroupSelector } from './components/GroupSelector';
import { GroupFormSheet } from './components/GroupFormSheet';
import { GroupHeader } from './components/GroupHeader';
import { MembersSheet } from './components/MembersSheet';
import { ExpenseForm } from './components/ExpenseForm';
import { BalancesList } from './components/BalancesList';
import { HistoryList } from './components/HistoryList';
import { Sheet } from './components/ui/Sheet';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { Toaster, toast } from './components/ui/Toast';
import { AvatarTones } from './components/ui/Avatar';
import { btn, chip, cx } from './components/ui/styles';

type Tab = 'balances' | 'history';
type OpenSheet = null | 'expense' | 'members' | 'newGroup' | 'renameGroup' | 'groupOptions' | 'deleteGroup';

export default function App() {
  const theme = useHisaab((s) => s.theme);
  const deleteGroup = useHisaab((s) => s.deleteGroup);
  const view = useActiveGroupView();

  const [tab, setTab] = useState<Tab>('balances');
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const close = () => setSheet(null);

  // Keep <html class="dark"> and the mobile browser chrome colour in sync with the toggle.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#06110d' : '#f2f5f3');
  }, [theme]);

  const openNewGroup = (preset = '') => {
    setNewGroupName(preset);
    setSheet('newGroup');
  };

  const copySummary = async () => {
    if (!view) return;
    const ok = await copyText(buildSummaryText(view));
    toast(ok ? 'Summary copied. Paste it in WhatsApp 📋' : "Couldn't copy on this browser");
  };

  return (
    <AvatarTones.Provider value={view?.tones ?? {}}>
      <div className="min-h-dvh pb-32">
        <Header />

        <main className="mx-auto max-w-xl">
          {view ? (
            <>
              <GroupSelector activeId={view.group.id} onNewGroup={() => openNewGroup()} />
              <GroupHeader
                view={view}
                onMembers={() => setSheet('members')}
                onCopySummary={copySummary}
                onOptions={() => setSheet('groupOptions')}
              />

              {/* Nudge to add friends: a group with only "Me" can't split anything */}
              {view.activeMembers.length === 1 && (
                <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-line p-3 text-sm">
                  <span className="text-xl" aria-hidden>
                    👥
                  </span>
                  <span className="flex-1 text-muted">Add friends to start splitting.</span>
                  <button type="button" className={btn.smallAccent} onClick={() => setSheet('members')}>
                    Add friends
                  </button>
                </div>
              )}

              <div role="tablist" aria-label="Group sections" className="mx-4 mt-5 mb-4 grid grid-cols-2 rounded-2xl bg-surface-2 p-1">
                {(['balances', 'history'] as const).map((t) => (
                  <button
                    key={t}
                    role="tab"
                    type="button"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cx(
                      'h-10 rounded-xl text-sm font-semibold transition',
                      tab === t ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                    )}
                  >
                    {t === 'balances' ? 'Balances' : 'History'}
                    {t === 'history' && view.entries.length > 0 && (
                      <span className="ml-1.5 text-xs font-normal text-muted" aria-label={`(${view.entries.length} entries)`}>
                        {view.entries.length}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {tab === 'balances' ? (
                <BalancesList view={view} onAddExpense={() => setSheet('expense')} />
              ) : (
                <HistoryList view={view} />
              )}
            </>
          ) : (
            <Welcome onCreate={openNewGroup} />
          )}

          <p className="px-6 pt-10 text-center text-xs text-muted/80">Your data stays on this device. No account, no paywall.</p>
        </main>

        {/* Floating "Add expense", the most common action, within thumb reach */}
        {view && (
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-xl justify-end px-5">
              <button
                type="button"
                onClick={() => setSheet('expense')}
                className="pointer-events-auto inline-flex h-14 items-center gap-2 rounded-full bg-accent pr-6 pl-5 font-semibold text-accent-ink shadow-xl shadow-black/30 transition active:scale-95"
              >
                <Plus className="size-6" strokeWidth={2.5} /> Add expense
              </button>
            </div>
          </div>
        )}

        {/* ---- Sheets ---- */}
        <GroupFormSheet mode="create" open={sheet === 'newGroup'} onClose={close} initialName={newGroupName} />

        {view && (
          <>
            <ExpenseForm
              open={sheet === 'expense'}
              onClose={close}
              view={view}
              onManageMembers={() => setSheet('members')}
            />
            <MembersSheet open={sheet === 'members'} onClose={close} view={view} />
            <GroupFormSheet
              mode="rename"
              open={sheet === 'renameGroup'}
              onClose={close}
              groupId={view.group.id}
              initialName={view.group.name}
            />

            <Sheet open={sheet === 'groupOptions'} onClose={close} title={view.group.name}>
              <div className="-mx-2 flex flex-col">
                <OptionRow icon={<Pencil className="size-5" />} label="Rename group" onClick={() => setSheet('renameGroup')} />
                <OptionRow icon={<Users className="size-5" />} label="Manage members" onClick={() => setSheet('members')} />
                <OptionRow
                  icon={<Trash2 className="size-5" />}
                  label="Delete group"
                  danger
                  onClick={() => setSheet('deleteGroup')}
                />
              </div>
            </Sheet>

            <ConfirmDialog
              open={sheet === 'deleteGroup'}
              title={`Delete "${view.group.name}"?`}
              message={
                <>
                  This permanently deletes the group and all{' '}
                  <strong className="text-ink">{view.entries.length}</strong> of its expenses and payments. This can't be
                  undone.
                </>
              }
              confirmLabel="Delete group"
              onConfirm={() => {
                toast(`Deleted "${view.group.name}"`);
                deleteGroup(view.group.id);
                setTab('balances');
                close();
              }}
              onCancel={() => setSheet('groupOptions')}
            />
          </>
        )}

        <Toaster />
      </div>
    </AvatarTones.Provider>
  );
}

function OptionRow({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex h-14 items-center gap-4 rounded-2xl px-3 text-left font-medium transition hover:bg-surface-2',
        danger ? 'text-danger' : 'text-ink',
      )}
    >
      <span className={danger ? 'text-danger' : 'text-muted'}>{icon}</span>
      {label}
    </button>
  );
}

/** First-run empty state: friendly, with one-tap group ideas. */
function Welcome({ onCreate }: { onCreate: (preset?: string) => void }) {
  return (
    <section className="px-6 pt-12 text-center">
      <img
        src="/icons/icon-192.png"
        alt=""
        width={88}
        height={88}
        className="mx-auto size-22 rounded-[26px] shadow-2xl shadow-brand/40"
      />
      <h2 className="mt-6 text-2xl font-bold tracking-tight">Welcome to Hisaab</h2>
      <p className="mx-auto mt-2 max-w-xs text-muted">
        Track shared expenses with flatmates, trips and office lunches. Free, private, and no paywall.
      </p>

      <button type="button" className={cx(btn.primary, 'mt-8 w-full max-w-xs')} onClick={() => onCreate()}>
        <Plus className="size-5" /> Create your first group
      </button>

      <p className="mt-8 mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Or start with</p>
      <div className="flex flex-wrap justify-center gap-2">
        {['🏠 PG', '🏖️ Goa trip', '🍱 Office lunch'].map((s) => (
          <button key={s} type="button" className={chip(false)} onClick={() => onCreate(s)}>
            {s}
          </button>
        ))}
      </div>
    </section>
  );
}
