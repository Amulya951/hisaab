import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { LogOut, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { isConfigured } from './firebase/app';
import { deleteGroup, leaveGroup, writeErrorMessage } from './firebase/actions';
import { useCloud } from './store/useCloud';
import { usePrefs } from './store/usePrefs';
import { useActiveGroupView } from './store/useGroupView';
import { buildSummaryText } from './lib/summary';
import { checkLeave } from './lib/leave';
import { formatINR } from './lib/money';
import { copyText } from './utils/clipboard';
import { Header } from './components/Header';
import { GroupSelector } from './components/GroupSelector';
import { GroupFormSheet } from './components/GroupFormSheet';
import { GroupHeader } from './components/GroupHeader';
import { MembersSheet } from './components/MembersSheet';
import { ADD_EXPENSE_MORPH, ExpenseForm } from './components/ExpenseForm';
import { BalancesList } from './components/BalancesList';
import { HistoryList } from './components/HistoryList';
import { ProfileSheet } from './components/ProfileSheet';
import { JoinSheet } from './components/JoinSheet';
import { AuthScreen } from './components/AuthScreen';
import { VerifyEmailScreen } from './components/VerifyEmailScreen';
import { SetupNeeded, Splash } from './components/StatusScreens';
import { Rail } from './components/layout/Rail';
import { SidePanel } from './components/layout/SidePanel';
import { DesktopFrame } from './components/layout/DesktopFrame';
import { CENTRE, COLUMN } from './components/layout/widths';
import {
  BalancesSkeleton,
  DesktopCentreSkeleton,
  HistoryHeadingSkeleton,
  HistorySkeleton,
  PhoneHomeSkeleton,
  SidePanelSkeleton,
} from './components/Skeletons';
import { HisaabMark } from './components/ui/HisaabMark';
import { DESKTOP_QUERY, useMediaQuery } from './utils/useMediaQuery';
import { MigrateBanner, OfflineBanner } from './components/Banners';
import { Sheet } from './components/ui/Sheet';
import { PaymentsToConfirm } from './components/PaymentsToConfirm';
import { SettleUpSheet } from './components/SettleUpSheet';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { Toaster, toast } from './components/ui/Toast';
import { AvatarContext, type AvatarInfo } from './components/ui/Avatar';
import { btn, chip, cx } from './components/ui/styles';
import { ExpenseIcon } from './components/ui/icons';
import { GROUP_PRESETS } from './components/ui/iconKeys';
import { MotionRoot } from './motion/MotionRoot';
import { m } from 'motion/react';

export default function App() {
  const theme = usePrefs((s) => s.theme);

  // Keep <html class="dark"> and the mobile browser chrome colour in sync with the toggle.
  // The chrome colour is read from the --bg token, so index.css stays the only place colours live.
  // A layout effect, so the class is on <html> as soon as React commits: the theme toggle's
  // circular reveal (motion/theme.ts) snapshots the page right then.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  }, [theme]);

  return (
    <MotionRoot>
      <Gate />
      <Toaster />
    </MotionRoot>
  );
}

/**
 * Signed out → landing page with sign-in; email not verified → verify;
 * otherwise the app. A visitor who wasn't signed in here last time sees the
 * landing page while the session is still being checked (the same element,
 * so nothing typed is lost when the check confirms they're signed out).
 */
function Gate() {
  const status = useCloud((s) => s.status);
  const newVisitor = usePrefs((s) => !s.signedInHint && s.pendingJoin === null);
  if (!isConfigured) return <SetupNeeded />;
  if (status === 'signedOut' || (status === 'loading' && newVisitor)) return <AuthScreen />;
  if (status === 'loading') return <Splash />;
  if (status === 'unverified') return <VerifyEmailScreen />;
  return <Home />;
}

type Tab = 'balances' | 'history';
type OpenSheet =
  | null
  | 'expense'
  | 'members'
  | 'newGroup'
  | 'renameGroup'
  | 'groupOptions'
  | 'deleteGroup'
  | 'leaveGroup'
  | 'leaveUnsettled'
  | 'leaveSettle'
  | 'leaveUnconfirmed'
  | 'profile';

function Home() {
  const groupsLoaded = useCloud((s) => s.groupsLoaded);
  const view = useActiveGroupView();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const entriesReady = useEntriesReady(view?.group.id ?? null);
  // Balances and the group card need only the group document when it carries running totals
  // (one read); History waits for the entries themselves.
  const balancesReady = entriesReady || (view?.ledgerReady ?? false);
  // Everything on screen is real data (so the footer can appear without being pushed down later).
  const settled = groupsLoaded && entriesReady;

  const [tab, setTab] = useState<Tab>('balances');
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);
  const close = () => setSheet(null);

  const avatarInfo = useMemo<AvatarInfo>(
    () =>
      view
        ? { tones: view.tones, meId: view.meId, photoOf: view.photoOf }
        : { tones: {}, meId: null, photoOf: () => null },
    [view],
  );

  const openNewGroup = (preset = '') => {
    setNewGroupName(preset);
    setSheet('newGroup');
  };

  const copySummary = async () => {
    if (!view) return;
    // Real names (not "You"): this text is pasted for other people to read.
    const ok = await copyText(buildSummaryText({ ...view, nameOf: view.fullNameOf }));
    toast(ok ? 'Summary copied. Paste it in WhatsApp.' : "Couldn't copy on this browser");
  };

  const removeGroup = async () => {
    if (!view) return;
    const { group } = view;
    close();
    setDeleting(true);
    toast(`Deleting "${group.name}"…`);
    try {
      await deleteGroup(group);
      toast(`Deleted "${group.name}"`);
      setTab('balances');
    } catch (err) {
      toast(writeErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  /** "Leave group" tapped: say what's in the way, or ask to confirm. */
  const askLeave = () => {
    if (!view || leaving) return;
    const check = checkLeave(
      view.group,
      { uid: view.uid, memberId: view.meId },
      { online: navigator.onLine, unsynced: view.pendingIds.size > 0 },
    );
    if (check.kind === 'ok') return setSheet('leaveGroup');
    if (check.kind === 'unsettled') return setSheet('leaveUnsettled');
    if (check.kind === 'unconfirmed') return setSheet('leaveUnconfirmed');
    toast(
      {
        host: 'The host can’t leave the group.',
        offline: 'You need to be online to leave a group.',
        unsynced: 'Some of your changes are still uploading. Try again in a moment.',
        notReady: 'This group is still getting ready. Try again in a moment.',
      }[check.kind],
    );
  };

  const leave = async () => {
    if (!view) return;
    const { group } = view;
    close();
    setLeaving(true);
    toast(`Leaving "${group.name}"…`);
    try {
      const res = await leaveGroup(group.id);
      if (res.kind === 'left') {
        setActiveGroup(null);
        setTab('balances');
        toast(`You left "${group.name}"`);
      } else if (res.kind === 'unconfirmed') {
        toast('One of your payments is waiting to be confirmed, so you’re still in the group.');
      } else {
        // An expense arrived just now. The screen updates by itself; say why nothing happened.
        toast(
          res.balance < 0
            ? `You now owe ${formatINR(-res.balance)}, so you’re still in the group.`
            : `You’re now owed ${formatINR(res.balance)}, so you’re still in the group.`,
        );
      }
    } catch (err) {
      const denied = (err as { code?: string })?.code === 'permission-denied';
      toast(denied ? 'Couldn’t leave: something in the group just changed. Please try again.' : writeErrorMessage(err));
    } finally {
      setLeaving(false);
    }
  };

  const myBalance = view ? (view.balances[view.meId] ?? 0) : 0;

  // ---- Pieces shared by the phone and desktop layouts ----

  // Loading: placeholders in the shape of the screen, announced once for screen readers.
  const loadingGroups = (
    <p className="sr-only" role="status">
      Loading your groups…
    </p>
  );
  const loadingEntries = !entriesReady && (
    <p className="sr-only" role="status">
      Loading expenses…
    </p>
  );

  const groupHeader = view && (
    <GroupHeader
      view={view}
      onMembers={() => setSheet('members')}
      onCopySummary={copySummary}
      onOptions={() => setSheet('groupOptions')}
      loading={!balancesReady}
    />
  );

  // Nudge to invite friends: a group with only you can't split anything
  const nudge = view && view.activeMembers.length === 1 && (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-md border border-dashed border-line-strong p-3 text-sm">
      <Users className="size-5 shrink-0 text-muted" aria-hidden />
      <span className="flex-1 text-muted">Invite friends to start splitting.</span>
      <button type="button" className={btn.smallAccent} onClick={() => setSheet('members')}>
        Invite
      </button>
    </div>
  );

  // A quiet sign-off rather than body text: the हिसाब mark between two hairlines, then one small line.
  const signature = settled && (
    <footer className="px-6 pt-12 pb-2 text-center">
      <div className="flex items-center justify-center gap-3 text-gold-ink" aria-hidden>
        <span className="h-px w-10 bg-line-strong/40" />
        <HisaabMark className="h-4" />
        <span className="h-px w-10 bg-line-strong/40" />
      </div>
      <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-muted">
        Synced to your account and shared with your group. Free, no paywall.
      </p>
    </footer>
  );

  const sheets = (
    <>
      <GroupFormSheet mode="create" open={sheet === 'newGroup'} onClose={close} initialName={newGroupName} />
      <ProfileSheet open={sheet === 'profile'} onClose={close} />
      <JoinSheet />

      {view && (
        <>
          <ExpenseForm
            open={sheet === 'expense'}
            onClose={close}
            view={view}
            onManageMembers={() => setSheet('members')}
          />
          <MembersSheet open={sheet === 'members'} onClose={close} view={view} />
          {view.isHost && (
            <GroupFormSheet mode="rename" open={sheet === 'renameGroup'} onClose={close} group={view.group} />
          )}

          <Sheet open={sheet === 'groupOptions'} onClose={close} title={view.group.name}>
            <div className="-mx-2 flex flex-col">
              {view.isHost && (
                <OptionRow
                  icon={<Pencil className="size-5" />}
                  label="Rename group"
                  onClick={() => setSheet('renameGroup')}
                />
              )}
              <OptionRow
                icon={<Users className="size-5" />}
                label="Members & invites"
                onClick={() => setSheet('members')}
              />
              {view.isHost && (
                <OptionRow
                  icon={<Trash2 className="size-5" />}
                  label={deleting ? 'Deleting…' : 'Delete group'}
                  danger
                  onClick={() => !deleting && setSheet('deleteGroup')}
                />
              )}
              {!view.isHost && (
                <OptionRow
                  icon={<LogOut className="size-5" />}
                  label={leaving ? 'Leaving…' : 'Leave group'}
                  danger
                  onClick={askLeave}
                />
              )}
            </div>
            {!view.isHost && (
              <p className="mt-3 px-1 text-xs text-muted">
                Only the host, {view.fullNameOf(view.group.hostMemberId)}, can rename or delete this group.
              </p>
            )}
          </Sheet>

          <ConfirmDialog
            open={sheet === 'deleteGroup'}
            title={`Delete "${view.group.name}"?`}
            message={
              <>
                This permanently deletes the group for <strong className="text-ink">everyone</strong>, with all{' '}
                <strong className="text-ink">{view.entryCount}</strong> of its expenses and payments. This can't be
                undone. Tip: download a backup from your account first.
              </>
            }
            confirmLabel="Delete group"
            onConfirm={removeGroup}
            onCancel={() => setSheet('groupOptions')}
          />

          <ConfirmDialog
            open={sheet === 'leaveGroup'}
            title={`Leave "${view.group.name}"?`}
            message={
              <>
                You’re settled up. You’ll lose access to this group, and your past expenses stay for the others. To come
                back, you’ll need an invite link.
              </>
            }
            confirmLabel="Leave group"
            onConfirm={leave}
            onCancel={() => setSheet('groupOptions')}
          />
          <ConfirmDialog
            open={sheet === 'leaveUnsettled'}
            title="Settle up first"
            message={
              <>
                {myBalance < 0 ? 'You still owe ' : 'You’re still owed '}
                <strong className="text-ink">{formatINR(Math.abs(myBalance))}</strong> in this group. You can leave once
                that’s settled. If it’s already been paid, record the payment.
              </>
            }
            confirmLabel="Record payment"
            safe
            onConfirm={() => setSheet('leaveSettle')}
            onCancel={() => setSheet('groupOptions')}
          />
          <Sheet
            open={sheet === 'leaveUnconfirmed'}
            onClose={close}
            title="Waiting for a confirmation"
            footer={
              <button type="button" className={cx(btn.primary, 'w-full')} onClick={close}>
                OK
              </button>
            }
          >
            <div className="space-y-3 text-muted">
              {view.waiting
                .filter((p) => p.from === view.meId)
                .map((p) => (
                  <p key={p.id}>
                    Your payment of <strong className="text-ink">{formatINR(p.amount)}</strong> to{' '}
                    <strong className="text-ink">{view.fullNameOf(p.to)}</strong> isn’t confirmed yet.
                  </p>
                ))}
              <p>
                You can leave once it’s confirmed. Ask them to open this group in Hisaab and tap “Yes, I got it”. The host,{' '}
                {view.fullNameOf(view.group.hostMemberId)}, can confirm it too.
              </p>
            </div>
          </Sheet>
          <SettleUpSheet
            open={sheet === 'leaveSettle'}
            onClose={close}
            view={view}
            draft={view.transfers.find((t) => t.from === view.meId || t.to === view.meId) ?? null}
          />
        </>
      )}
    </>
  );

  // ---- Desktop (lg and up): rail · centre · panel ----
  if (desktop) {
    // Keep the panel column while groups load, so the centre doesn't change width when they arrive.
    const withPanel = !groupsLoaded || view !== null;
    const count = view?.entryCount ?? 0;
    return (
      <AvatarContext.Provider value={avatarInfo}>
        <DesktopFrame withPanel={withPanel}>
          <Rail
            activeId={view?.group.id ?? null}
            loading={!groupsLoaded}
            onNewGroup={() => openNewGroup()}
            onProfile={() => setSheet('profile')}
          />

          <main className="min-w-0">
            <div className={CENTRE}>
              <OfflineBanner />
              <MigrateBanner />

              {!groupsLoaded ? (
                <>
                  {loadingGroups}
                  <DesktopCentreSkeleton />
                </>
              ) : view ? (
                <>
                  <div className="mt-3">{groupHeader}</div>
                  {view && <PaymentsToConfirm view={view} />}{nudge}
                  {/* Balances live in the right panel, so History needs no tab here */}
                  {!entriesReady ? (
                    <>
                      {loadingEntries}
                      <HistoryHeadingSkeleton />
                      <HistorySkeleton />
                    </>
                  ) : (
                    <section aria-labelledby="history-heading" className="mt-8">
                      <div className="mx-4 mb-3 flex items-baseline justify-between">
                        <h3 id="history-heading" className="font-display text-lg font-medium">
                          History
                        </h3>
                        {count > 0 && (
                          <span className="text-xs text-muted">
                            {count} {count === 1 ? 'entry' : 'entries'}
                          </span>
                        )}
                      </div>
                      <HistoryList view={view} />
                    </section>
                  )}
                </>
              ) : (
                <Welcome onCreate={openNewGroup} />
              )}

              {signature}
            </div>
          </main>

          {view ? (
            <SidePanel view={view} loading={!balancesReady} onAddExpense={() => setSheet('expense')} />
          ) : (
            withPanel && <SidePanelSkeleton />
          )}
        </DesktopFrame>
        {sheets}
      </AvatarContext.Provider>
    );
  }

  // ---- Phone and tablet: one column, Balances/History tabs, floating Add expense ----
  return (
    <AvatarContext.Provider value={avatarInfo}>
      {/* Bottom padding clears the floating button (and the home indicator), so the last row is never covered */}
      <div className="min-h-dvh pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <Header onProfile={() => setSheet('profile')} />

        <main className={COLUMN}>
          <OfflineBanner />
          <MigrateBanner />

          {!groupsLoaded ? (
            <>
              {loadingGroups}
              <PhoneHomeSkeleton />
            </>
          ) : view ? (
            <>
              <GroupSelector activeId={view.group.id} onNewGroup={() => openNewGroup()} />
              {groupHeader}
              {view && <PaymentsToConfirm view={view} />}{nudge}

              <div
                role="tablist"
                aria-label="Group sections"
                className="mx-4 mt-5 mb-4 grid grid-cols-2 rounded-md bg-surface-2 p-1"
              >
                {(['balances', 'history'] as const).map((t) => (
                  <button
                    key={t}
                    role="tab"
                    type="button"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={cx(
                      'h-10 rounded-sm text-sm font-semibold transition active:scale-[.98]',
                      tab === t ? 'bg-surface text-ink ring-1 ring-line' : 'text-muted hover:text-ink',
                    )}
                  >
                    {t === 'balances' ? 'Balances' : 'History'}
                    {t === 'history' && view.entryCount > 0 && (
                      <span
                        className="ml-1.5 text-xs font-normal text-muted"
                        aria-label={`(${view.entryCount} entries)`}
                      >
                        {view.entryCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {tab === 'balances' ? (
                balancesReady ? (
                  <BalancesList view={view} onAddExpense={() => setSheet('expense')} />
                ) : (
                  <>
                    {loadingEntries}
                    <BalancesSkeleton />
                  </>
                )
              ) : entriesReady ? (
                <HistoryList view={view} />
              ) : (
                <>
                  {loadingEntries}
                  <HistorySkeleton />
                </>
              )}
            </>
          ) : (
            <Welcome onCreate={openNewGroup} />
          )}

          {signature}
        </main>

        {/* Floating "Add expense", the most common action, within thumb reach */}
        {view && (
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex justify-end px-5 sm:px-8 md:px-12">
              {/* Grows into the Add expense sheet (layoutId). transition-[scale]: CSS mustn't also animate the transform motion drives. */}
              <m.button
                type="button"
                layoutId={ADD_EXPENSE_MORPH}
                onClick={() => setSheet('expense')}
                style={{ borderRadius: 16 }}
                className="pointer-events-auto inline-flex h-14 items-center gap-2 bg-accent pr-6 pl-5 font-semibold text-accent-ink shadow-float transition-[scale] active:scale-95"
              >
                {/* layout: motion keeps the label its normal size while the button's box morphs */}
                <m.span layout className="inline-flex items-center gap-2">
                  <Plus className="size-6" strokeWidth={2.5} /> Add expense
                </m.span>
              </m.button>
            </div>
          </div>
        )}
      </div>
      {sheets}
    </AvatarContext.Provider>
  );
}

/**
 * Whether the active group's expenses have arrived. Until the first answer the
 * store has no list for the group at all (an empty list means "no expenses"),
 * so this only reads what's there. If nothing comes within 5s (a failed
 * listener drops the list), show the group as it is rather than wait forever.
 */
function useEntriesReady(groupId: string | null): boolean {
  const arrived = useCloud((s) => groupId === null || s.entries[groupId] !== undefined);
  const [gaveUpOn, setGaveUpOn] = useState<string | null>(null);
  useEffect(() => {
    if (arrived || groupId === null) return;
    const t = setTimeout(() => setGaveUpOn(groupId), 5000);
    return () => clearTimeout(t);
  }, [arrived, groupId]);
  return arrived || gaveUpOn === groupId;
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
        'flex h-14 items-center gap-4 rounded-md px-3 text-left font-medium transition hover:bg-surface-2 active:scale-[.98]',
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
        className="app-icon mx-auto size-22"
      />
      <h2 className="mt-6 font-display text-xl font-medium">Welcome to Hisaab</h2>
      <p className="mx-auto mt-2 max-w-xs text-muted">
        Track shared expenses with flatmates, trips and office lunches. Everyone in a group adds expenses from their own
        phone.
      </p>

      <button type="button" className={cx(btn.primary, 'mt-8 w-full max-w-xs')} onClick={() => onCreate()}>
        <Plus className="size-5" /> Create your first group
      </button>

      <p className="mt-8 mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Or start with</p>
      <div className="flex flex-wrap justify-center gap-2">
        {GROUP_PRESETS.slice(0, 3).map((s) => (
          <button key={s.label} type="button" className={chip(false)} onClick={() => onCreate(s.label)}>
            <ExpenseIcon icon={s.icon} className="size-4" />
            {s.label}
          </button>
        ))}
      </div>

      <p className="mx-auto mt-10 max-w-xs text-sm text-muted">
        Got an invite link from a friend? Open it on this phone and you'll join their group.
      </p>
    </section>
  );
}
