import React, { useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Bot,
  Check,
  Eye,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Link2,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT } from '../../data/defaultContent';
import {
  SessionStatusResponse,
  fetchSessionStatus,
  logoutAdminSession,
} from '../../lib/adminApi';
import { auth, googleProvider } from '../../lib/firebase';
import {
  deleteGalleryItem,
  deleteHighlightItem,
  deletePostItem,
  loadAllGalleryAdmin,
  loadAllHighlightsAdmin,
  loadAllPostsAdmin,
  loadDraftSiteContent,
  publishDraftSiteContent,
  saveDraftSiteContent,
  saveGalleryItem,
  saveHighlightItem,
  savePostItem,
  writeAuditLogFirestore,
} from '../../lib/siteDataService';
import {
  CourseItem,
  CustomLinkItem,
  GalleryCategory,
  GalleryItem,
  HighlightItem,
  PostItem,
  SiteContent,
} from '../../types/site';
import { PublicWebsite } from '../PublicWebsite';
import { SafeImage } from '../SafeImage';
import { AdminAssistantPanel } from './AdminAssistantPanel';
import { AdminAuthGate } from './AdminAuthGate';
import { MediaManagerModal } from './MediaManagerModal';
import { TeamSecurityTab } from './TeamSecurityTab';

type TabId =
  | 'content'
  | 'courses'
  | 'posts'
  | 'highlights'
  | 'gallery'
  | 'contact'
  | 'assistant'
  | 'security';

interface AdminDashboardProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onBackToSite: () => void;
  onPublished: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  theme,
  onToggleTheme,
  onBackToSite,
  onPublished,
}) => {
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionStatus, setSessionStatus] = useState<SessionStatusResponse | null>(null);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);

  const [tab, setTab] = useState<TabId>('content');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [draft, setDraft] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [busyMsg, setBusyMsg] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Photo picker modal
  const [mediaTarget, setMediaTarget] = useState<{
    title: string;
    onPick: (url: string) => void;
  } | null>(null);

  // Add course state
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseCat, setNewCourseCat] = useState<'cake' | 'pastry'>('cake');
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);

  // Section edit locks (prevents accidental edits/deletes on published text)
  const [editingSection, setEditingSection] = useState<
    null | 'hero' | 'about' | 'tutor' | 'bonuses' | 'notes' | 'fees' | 'contact'
  >(null);
  const [sectionBackup, setSectionBackup] = useState<SiteContent | null>(null);

  // Custom extra links under Contact & Social
  const [editingLink, setEditingLink] = useState<CustomLinkItem | null>(null);

  // Edit/Add Post
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);

  // Edit/Add Highlight
  const [editingHighlight, setEditingHighlight] = useState<HighlightItem | null>(null);

  // Edit/Add Gallery
  const [editingGallery, setEditingGallery] = useState<GalleryItem | null>(null);

  const startEditingSection = (
    section: 'hero' | 'about' | 'tutor' | 'bonuses' | 'notes' | 'fees' | 'contact'
  ) => {
    setSectionBackup(JSON.parse(JSON.stringify(draft)) as SiteContent);
    setEditingSection(section);
  };

  const cancelEditingSection = () => {
    if (sectionBackup) setDraft(sectionBackup);
    setSectionBackup(null);
    setEditingSection(null);
  };

  const finishEditingSection = () => {
    setSectionBackup(null);
    setEditingSection(null);
  };

  const refreshSession = async () => {
    setAuthLoading(true);
    try {
      if (!auth.currentUser) {
        setFirebaseEmail(null);
        setSessionStatus(null);
        setSessionUnlocked(false);
        return;
      }
      setFirebaseEmail(auth.currentUser.email || null);
      const status = await fetchSessionStatus();
      setSessionStatus(status);
      setSessionUnlocked(Boolean(status.authorized && status.sessionActive));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check your sign-in right now.');
      setSessionUnlocked(false);
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, () => {
      refreshSession();
    });
    return unsub;
  }, []);

  // Re-check cookie session on window focus / tab return / periodic tick so expired sessions redirect automatically
  useEffect(() => {
    if (!sessionUnlocked) return;
    let cancelled = false;

    const verifyActiveSession = async () => {
      if (!auth.currentUser) {
        if (!cancelled) {
          setFirebaseEmail(null);
          setSessionStatus(null);
          setSessionUnlocked(false);
        }
        return;
      }
      try {
        const status = await fetchSessionStatus();
        if (!cancelled && (!status.authorized || !status.sessionActive)) {
          setSessionStatus(status);
          setSessionUnlocked(false);
        }
      } catch {
        // Ignore transient network blips while checking expiry
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void verifyActiveSession();
      }
    };

    window.addEventListener('focus', verifyActiveSession);
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(() => {
      void verifyActiveSession();
    }, 5 * 60 * 1000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', verifyActiveSession);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [sessionUnlocked]);

  const loadWorkspaceData = async () => {
    setLoadingData(true);
    try {
      const [d, h, p, g] = await Promise.all([
        loadDraftSiteContent(),
        loadAllHighlightsAdmin(),
        loadAllPostsAdmin(),
        loadAllGalleryAdmin(),
      ]);
      setDraft(d);
      setHighlights(h);
      setPosts(p);
      setGallery(g);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load website data.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (sessionUnlocked) {
      loadWorkspaceData();
    }
  }, [sessionUnlocked]);

  const handleGoogleSignIn = async (remember: boolean) => {
    await setPersistence(
      auth,
      remember ? browserLocalPersistence : browserSessionPersistence
    );
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      // On mobile browsers, Google can close the popup right after completing auth
      // before the promise resolves. Recheck auth state briefly before failing.
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        await new Promise((r) => setTimeout(r, 600));
        if (auth.currentUser) {
          await refreshSession();
          return;
        }
      }
      throw err;
    }
  };

  const handleSignOut = async () => {
    if (auth.currentUser) {
      await logoutAdminSession().catch(() => {});
    }
    setSessionUnlocked(false);
    setSessionStatus(null);
    setRememberDevice(false);
    await signOut(auth);
  };

  const showToast = (msg: string) => {
    setFeedback(msg);
    setErrorMsg('');
    setTimeout(() => setFeedback(''), 3500);
  };

  const perms = sessionStatus?.permissions;
  const role = sessionStatus?.role || 'moderator';
  const canPublish = role === 'master' || role === 'backup' || Boolean(perms?.canPublish);
  const canEditContent = role === 'master' || role === 'backup' || Boolean(perms?.canEditContent);
  const canEditCourses = role === 'master' || role === 'backup' || Boolean(perms?.canEditCourses);
  const canEditPosts = role === 'master' || role === 'backup' || Boolean(perms?.canEditPosts);
  const canEditHighlights =
    role === 'master' || role === 'backup' || Boolean(perms?.canEditHighlights);
  const canEditGallery = role === 'master' || role === 'backup' || Boolean(perms?.canEditGallery);
  const canEditContact = role === 'master' || role === 'backup' || Boolean(perms?.canEditContact);

  const roleLabel = role === 'master' ? 'Owner' : role === 'backup' ? 'Backup Owner' : 'Helper';

  // Require sign-in before opening the workspace
  if (!sessionUnlocked || !sessionStatus?.authorized) {
    return (
      <AdminAuthGate
        firebaseEmail={firebaseEmail}
        sessionStatus={sessionStatus}
        authLoading={authLoading}
        rememberDevice={rememberDevice}
        onChangeRememberDevice={setRememberDevice}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onUnlocked={async (remember: boolean) => {
          try {
            await setPersistence(
              auth,
              remember ? browserLocalPersistence : browserSessionPersistence
            );
          } catch {
            // Keep proceeding if persistence was already applied
          }
          await refreshSession();
        }}
        onBackToSite={onBackToSite}
      />
    );
  }

  // Live Draft Preview Mode
  if (previewOpen) {
    return (
      <PublicWebsite
        content={draft}
        highlights={highlights}
        posts={posts}
        gallery={gallery}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigateAdmin={() => setPreviewOpen(false)}
        previewMode
        onExitPreview={() => setPreviewOpen(false)}
        onPublishFromPreview={
          canPublish
            ? async () => {
                setBusyMsg('Publishing...');
                try {
                  await publishDraftSiteContent(draft);
                  await writeAuditLogFirestore({
                    action: 'SITE_PUBLISHED',
                    actorRole: role,
                    target: 'siteContent/published',
                    details: 'Published draft updates to the live public website.',
                    severity: 'info',
                  });
                  onPublished();
                  setPreviewOpen(false);
                  showToast('Changes published live to your public website!');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Publish failed.');
                } finally {
                  setBusyMsg('');
                }
              }
            : undefined
        }
      />
    );
  }

  const handleSaveDraft = async () => {
    setBusyMsg('Saving...');
    setErrorMsg('');
    try {
      await saveDraftSiteContent(draft);
      finishEditingSection();
      showToast('Saved! Tap Publish when you want visitors to see it.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setBusyMsg('');
    }
  };

  const handlePublish = async () => {
    if (!canPublish) {
      setErrorMsg('You do not have permission to publish changes.');
      return;
    }
    setBusyMsg('Publishing...');
    setErrorMsg('');
    try {
      await publishDraftSiteContent(draft);
      finishEditingSection();
      await writeAuditLogFirestore({
        action: 'Published updates',
        actorRole: role,
        target: 'siteContent/published',
        details: 'Published changes to the live website.',
        severity: 'info',
      });
      onPublished();
      showToast('Published! Your website is now updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish right now.');
    } finally {
      setBusyMsg('');
    }
  };

  const allNavItems: Array<{ id: TabId; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: 'content', label: 'Website Text', icon: <FileText className="w-4 h-4" />, show: canEditContent },
    { id: 'courses', label: 'Classes & Fees', icon: <GraduationCap className="w-4 h-4" />, show: canEditCourses },
    { id: 'posts', label: 'Updates & Posts', icon: <Send className="w-4 h-4" />, show: canEditPosts },
    { id: 'highlights', label: 'Highlights', icon: <Sparkles className="w-4 h-4" />, show: canEditHighlights },
    { id: 'gallery', label: 'Photos & Gallery', icon: <ImageIcon className="w-4 h-4" />, show: canEditGallery },
    { id: 'contact', label: 'Contact & Social', icon: <Phone className="w-4 h-4" />, show: canEditContact },
    { id: 'assistant', label: 'Site Helper', icon: <Bot className="w-4 h-4" />, show: true },
    { id: 'security', label: 'Team & Access', icon: <Shield className="w-4 h-4" />, show: true },
  ];
  const navItems = allNavItems.filter((i) => i.show);

  const openPhotoPicker = (title: string, onPick: (url: string) => void) => {
    setMediaTarget({ title, onPick });
  };

  return (
    <div className="min-h-screen bg-[#FDF2F7]/50 dark:bg-[#16050D] text-[#230613] dark:text-[#FCEEF4]">
      {/* Admin Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#220915]/95 backdrop-blur border-b border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle admin menu"
            className="lg:hidden w-9 h-9 rounded-full border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 flex items-center justify-center"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="min-w-0">
            <h1 className="font-display font-bold text-lg text-[#2B0215] dark:text-white truncate">
              Toria's Website Manager
            </h1>
            <p className="text-[11px] text-[#7A5264] dark:text-[#B993A5] truncate">
              {firebaseEmail} · {roleLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>

          <button
            type="button"
            disabled={Boolean(busyMsg)}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>

          {canPublish && (
            <button
              type="button"
              disabled={Boolean(busyMsg)}
              onClick={handlePublish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C80B60] text-white text-xs font-semibold hover:bg-[#A6084F] disabled:opacity-50"
            >
              Publish
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Switch theme"
            className="w-9 h-9 rounded-full border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 flex items-center justify-center"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto flex">
        {/* Sidebar Nav */}
        <aside
          className={`${
            mobileNavOpen ? 'block fixed inset-y-16 left-0 z-30 shadow-2xl' : 'hidden'
          } lg:block w-64 shrink-0 bg-white dark:bg-[#220915] border-r border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 min-h-[calc(100vh-4rem)] p-4 flex flex-col justify-between`}
        >
          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                  tab === item.id
                    ? 'bg-[#C80B60] text-white'
                    : 'text-[#5C3144] dark:text-[#E5C6D4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="pt-6 mt-6 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 space-y-1.5">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C3144] dark:text-[#E5C6D4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
            >
              <Eye className="w-4 h-4" />
              Preview Draft
            </button>
            <button
              type="button"
              onClick={onBackToSite}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-[#5C3144] dark:text-[#E5C6D4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
            >
              View Public Site
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {busyMsg && (
            <div className="rounded-xl bg-[#FDF2F7] dark:bg-[#2C0D1C] border border-[#C80B60]/30 px-4 py-2.5 text-sm font-medium">
              {busyMsg}
            </div>
          )}
          {feedback && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-100">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {loadingData ? (
            <div className="py-16 text-center text-sm text-[#7A5264] dark:text-[#B993A5]">
              Loading your website content...
            </div>
          ) : (
            <>
              {/* TAB: WEBSITE TEXT */}
              {tab === 'content' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Website Text & Photos</h2>
                  </div>

                  {/* Top Banner / Hero Section */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-base">Top Banner</h3>
                      {editingSection === 'hero' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={finishEditingSection}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" /> Done
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingSection}
                            className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingSection('hero')}
                          aria-label="Edit top banner"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>

                    {editingSection === 'hero' ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium mb-1">Business Name</label>
                            <input
                              type="text"
                              value={draft.businessName}
                              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Small Top Line</label>
                            <input
                              type="text"
                              value={draft.heroKicker}
                              onChange={(e) => setDraft({ ...draft, heroKicker: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Main Heading</label>
                          <input
                            type="text"
                            value={draft.heroTitle}
                            onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Short Intro</label>
                          <textarea
                            rows={3}
                            value={draft.heroSubtitle}
                            onChange={(e) => setDraft({ ...draft, heroSubtitle: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-sm select-text">
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Business Name</p>
                          <p className="font-medium">{draft.businessName}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Small Top Line</p>
                          <p>{draft.heroKicker}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Main Heading</p>
                          <p className="font-semibold">{draft.heroTitle}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Short Intro</p>
                          <p className="text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">{draft.heroSubtitle}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
                      <div className="w-36 aspect-[4/3] rounded-xl overflow-hidden border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15">
                        <SafeImage src={draft.heroImageUrl} alt="Banner photo" containerClassName="w-full h-full" />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openPhotoPicker('Change Banner Photo', (url) =>
                            setDraft({ ...draft, heroImageUrl: url })
                          )
                        }
                        className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>

                  {/* About the Academy */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-base">About the Academy</h3>
                      {editingSection === 'about' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={finishEditingSection}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" /> Done
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingSection}
                            className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingSection('about')}
                          aria-label="Edit about section"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>

                    {editingSection === 'about' ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium mb-1">Heading</label>
                            <input
                              type="text"
                              value={draft.aboutTitle}
                              onChange={(e) => setDraft({ ...draft, aboutTitle: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Short Bottom Line</label>
                            <input
                              type="text"
                              value={draft.tagline}
                              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Your Story</label>
                          <textarea
                            rows={4}
                            value={draft.aboutText}
                            onChange={(e) => setDraft({ ...draft, aboutText: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-sm">
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Heading</p>
                          <p className="font-semibold">{draft.aboutTitle}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Your Story</p>
                          <p className="text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">{draft.aboutText}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Short Bottom Line</p>
                          <p className="text-[#5C3144] dark:text-[#E5C6D4]">{draft.tagline}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
                      <div className="w-24 h-24 rounded-full overflow-hidden border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15">
                        <SafeImage src={draft.aboutImageUrl} alt="About photo" containerClassName="w-full h-full" />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openPhotoPicker('Change About Photo', (url) =>
                            setDraft({ ...draft, aboutImageUrl: url })
                          )
                        }
                        className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>

                  {/* Meet Your Tutor Section */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-base">Meet Your Tutor</h3>
                      {editingSection === 'tutor' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={finishEditingSection}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" /> Done
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingSection}
                            className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingSection('tutor')}
                          aria-label="Edit tutor section"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>

                    {editingSection === 'tutor' ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-medium mb-1">Small Heading</label>
                            <input
                              type="text"
                              value={draft.tutorKicker || ''}
                              onChange={(e) => setDraft({ ...draft, tutorKicker: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Title</label>
                            <input
                              type="text"
                              value={draft.tutorTitle || ''}
                              onChange={(e) => setDraft({ ...draft, tutorTitle: e.target.value })}
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">About the Tutor</label>
                          <textarea
                            rows={4}
                            value={draft.tutorBio || ''}
                            onChange={(e) => setDraft({ ...draft, tutorBio: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 text-sm">
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Title</p>
                          <p className="font-semibold">{draft.tutorTitle || 'Hands-On Guidance From Our Lead Tutor'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">About the Tutor</p>
                          <p className="text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">{draft.tutorBio}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
                      <div className="w-24 aspect-[4/5] rounded-xl overflow-hidden border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15">
                        <SafeImage
                          src={draft.tutorImageUrl}
                          alt="Tutor portrait"
                          className="w-full h-full object-cover object-top"
                          containerClassName="w-full h-full"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openPhotoPicker('Change Tutor Photo', (url) =>
                            setDraft({ ...draft, tutorImageUrl: url })
                          )
                        }
                        className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>

                  {/* Bonus & Important Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-base">Bonus Benefits</h3>
                        {editingSection === 'bonuses' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={finishEditingSection}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                            >
                              <Check className="w-3.5 h-3.5" /> Done
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditingSection}
                              className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditingSection('bonuses')}
                            aria-label="Edit bonus benefits"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                      </div>
                      {editingSection === 'bonuses' ? (
                        <textarea
                          rows={5}
                          value={draft.bonuses.join('\n')}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              bonuses: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                            })
                          }
                          placeholder="One item per line"
                          className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                      ) : (
                        <ul className="space-y-1.5 text-sm text-[#5C3144] dark:text-[#E5C6D4]">
                          {draft.bonuses.map((b, i) => (
                            <li key={i}>• {b}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-base">Training Notes</h3>
                        {editingSection === 'notes' ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={finishEditingSection}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                            >
                              <Check className="w-3.5 h-3.5" /> Done
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditingSection}
                              className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditingSection('notes')}
                            aria-label="Edit training notes"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                      </div>
                      {editingSection === 'notes' ? (
                        <textarea
                          rows={5}
                          value={draft.notes.join('\n')}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              notes: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                            })
                          }
                          placeholder="One item per line"
                          className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                      ) : (
                        <ul className="space-y-1.5 text-sm text-[#5C3144] dark:text-[#E5C6D4]">
                          {draft.notes.map((n, i) => (
                            <li key={i}>• {n}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: COURSES & FEES */}
              {tab === 'courses' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Classes & Training Fees</h2>
                  </div>

                  {/* Fees, Policy & Accommodation */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-base">Fees & Starter Kit</h3>
                      {editingSection === 'fees' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={finishEditingSection}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" /> Done
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingSection}
                            className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingSection('fees')}
                          aria-label="Edit fees and starter kit"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>

                    {editingSection === 'fees' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-xs font-medium mb-1">Training Fee</label>
                          <input
                            type="text"
                            value={draft.standardFee}
                            onChange={(e) => setDraft({ ...draft, standardFee: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm font-semibold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Accommodation Fee</label>
                          <input
                            type="text"
                            value={draft.accommodationFee || ''}
                            onChange={(e) => setDraft({ ...draft, accommodationFee: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm font-semibold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Length</label>
                          <input
                            type="text"
                            value={draft.programDuration}
                            onChange={(e) => setDraft({ ...draft, programDuration: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Certificate Text</label>
                          <input
                            type="text"
                            value={draft.certificateText}
                            onChange={(e) => setDraft({ ...draft, certificateText: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-2">
                          <label className="block text-xs font-medium mb-1">Payment Rule</label>
                          <input
                            type="text"
                            value={draft.paymentPolicy || ''}
                            onChange={(e) => setDraft({ ...draft, paymentPolicy: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-2">
                          <label className="block text-xs font-medium mb-1">Fee Note</label>
                          <input
                            type="text"
                            value={draft.feeNote}
                            onChange={(e) => setDraft({ ...draft, feeNote: e.target.value })}
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-4">
                          <label className="block text-xs font-medium mb-1">
                            Start-Up Kit Items (one per line)
                          </label>
                          <textarea
                            rows={4}
                            value={(draft.startupKit || []).join('\n')}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                startupKit: e.target.value
                                  .split('\n')
                                  .filter((l) => l.trim().length > 0),
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 text-sm">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Training Fee</p>
                            <p className="font-semibold tabular-nums">{draft.standardFee}</p>
                          </div>
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Accommodation</p>
                            <p className="font-semibold tabular-nums">{draft.accommodationFee || '—'}</p>
                          </div>
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Length</p>
                            <p className="font-medium">{draft.programDuration}</p>
                          </div>
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Certificate</p>
                            <p className="font-medium">{draft.certificateText}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Payment Rule</p>
                            <p className="text-[#5C3144] dark:text-[#E5C6D4]">{draft.paymentPolicy}</p>
                          </div>
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">Fee Note</p>
                            <p className="text-[#5C3144] dark:text-[#E5C6D4]">{draft.feeNote}</p>
                          </div>
                        </div>
                        <div className="pt-3 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
                          <p className="text-xs text-[#7A5264] dark:text-[#B993A5] mb-1.5">
                            Start-Up Kit ({(draft.startupKit || []).length} items)
                          </p>
                          <p className="text-[#5C3144] dark:text-[#E5C6D4]">
                            {(draft.startupKit || []).join(' · ')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Add Class */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCourseTitle.trim()) return;
                      const item: CourseItem = {
                        id: `${newCourseCat}-${Date.now()}`,
                        title: newCourseTitle.trim(),
                        description: newCourseDesc.trim(),
                        category: newCourseCat,
                      };
                      setDraft((prev) =>
                        newCourseCat === 'cake'
                          ? { ...prev, cakeCourses: [...prev.cakeCourses, item] }
                          : { ...prev, pastryCourses: [...prev.pastryCourses, item] }
                      );
                      setNewCourseTitle('');
                      setNewCourseDesc('');
                    }}
                    className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-3"
                  >
                    <h3 className="font-semibold text-base flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[#C80B60]" />
                      Add a New Class
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <select
                        value={newCourseCat}
                        onChange={(e) => setNewCourseCat(e.target.value as 'cake' | 'pastry')}
                        className="sm:col-span-3 px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      >
                        <option value="cake">Cake Class</option>
                        <option value="pastry">Pastry Class</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Class name (e.g. Lemon Cake)"
                        value={newCourseTitle}
                        onChange={(e) => setNewCourseTitle(e.target.value)}
                        className="sm:col-span-4 px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Short description"
                        value={newCourseDesc}
                        onChange={(e) => setNewCourseDesc(e.target.value)}
                        className="sm:col-span-5 px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-full bg-[#C80B60] text-white text-xs font-semibold hover:bg-[#A6084F]"
                    >
                      Add Class
                    </button>
                  </form>

                  {/* Existing Cake & Pastry Lists (Read-only until Pencil is tapped) */}
                  {(['cake', 'pastry'] as const).map((cat) => {
                    const list = cat === 'cake' ? draft.cakeCourses : draft.pastryCourses;
                    return (
                      <div
                        key={cat}
                        className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-3"
                      >
                        <h3 className="font-semibold text-base">
                          {cat === 'cake' ? 'Cake Classes' : 'Pastry Classes'} ({list.length})
                        </h3>
                        <div className="divide-y divide-[#6E0B35]/10 dark:divide-[#F6CFE0]/10">
                          {list.map((course) => {
                            const isEditing = editingCourse?.id === course.id;
                            return (
                              <div key={course.id} className="py-3.5 first:pt-1 last:pb-1">
                                {isEditing ? (
                                  <div className="space-y-2.5">
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                      <input
                                        type="text"
                                        value={editingCourse.title}
                                        onChange={(e) =>
                                          setEditingCourse({ ...editingCourse, title: e.target.value })
                                        }
                                        className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#C80B60]/50 bg-[#FFFAFC] dark:bg-[#16050D] text-sm font-medium"
                                      />
                                      <input
                                        type="text"
                                        value={editingCourse.description}
                                        onChange={(e) =>
                                          setEditingCourse({
                                            ...editingCourse,
                                            description: e.target.value,
                                          })
                                        }
                                        className="sm:col-span-8 px-3 py-2 rounded-lg border border-[#C80B60]/50 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                                      />
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!editingCourse.title.trim()) return;
                                          const next = list.map((c) =>
                                            c.id === course.id
                                              ? {
                                                  ...editingCourse,
                                                  title: editingCourse.title.trim(),
                                                  description: editingCourse.description.trim(),
                                                }
                                              : c
                                          );
                                          setDraft((prev) =>
                                            cat === 'cake'
                                              ? { ...prev, cakeCourses: next }
                                              : { ...prev, pastryCourses: next }
                                          );
                                          setEditingCourse(null);
                                        }}
                                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                                      >
                                        <Check className="w-3.5 h-3.5" /> Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingCourse(null)}
                                        className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-start justify-between gap-4">
                                    <div className="min-w-0">
                                      <p className="font-semibold text-sm text-[#2B0215] dark:text-[#FCEEF4]">
                                        {course.title}
                                      </p>
                                      {course.description && (
                                        <p className="text-xs sm:text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-0.5 leading-relaxed">
                                          {course.description}
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        aria-label={`Edit ${course.title}`}
                                        onClick={() => setEditingCourse({ ...course })}
                                        className="p-2 text-[#6E0B35] dark:text-[#F6CFE0] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] rounded-lg"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Remove ${course.title}`}
                                        onClick={() => {
                                          const next = list.filter((c) => c.id !== course.id);
                                          setDraft((prev) =>
                                            cat === 'cake'
                                              ? { ...prev, cakeCourses: next }
                                              : { ...prev, pastryCourses: next }
                                          );
                                        }}
                                        className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB: POSTS */}
              {tab === 'posts' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold">Posts & Announcements</h2>
                      <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
                        Share intake updates, notices, and academy stories.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPost({
                          id: '',
                          title: '',
                          excerpt: '',
                          body: '',
                          category: 'Announcement',
                          dateLabel: 'Latest Update',
                          imageUrl: draft.heroImageUrl,
                          published: true,
                          updatedBy: firebaseEmail || 'admin',
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F]"
                    >
                      <Plus className="w-4 h-4" /> New Post
                    </button>
                  </div>

                  {editingPost && (
                    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#C80B60]/40 p-6 space-y-4">
                      <h3 className="font-semibold text-base">
                        {editingPost.id ? 'Edit Post' : 'Create New Post'}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Post Title"
                          value={editingPost.title}
                          onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                          className="sm:col-span-2 px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Category (e.g. Announcement)"
                          value={editingPost.category}
                          onChange={(e) =>
                            setEditingPost({ ...editingPost, category: e.target.value })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Date Label (e.g. Next Intake)"
                          value={editingPost.dateLabel}
                          onChange={(e) =>
                            setEditingPost({ ...editingPost, dateLabel: e.target.value })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Short summary shown on the homepage card"
                        value={editingPost.excerpt}
                        onChange={(e) =>
                          setEditingPost({ ...editingPost, excerpt: e.target.value })
                        }
                        className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <textarea
                        rows={5}
                        placeholder="Full announcement text..."
                        value={editingPost.body}
                        onChange={(e) => setEditingPost({ ...editingPost, body: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <div className="flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() =>
                            openPhotoPicker('Choose Post Image', (url) =>
                              setEditingPost({ ...editingPost, imageUrl: url })
                            )
                          }
                          className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold"
                        >
                          Choose / Upload Image
                        </button>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={editingPost.published}
                            onChange={(e) =>
                              setEditingPost({ ...editingPost, published: e.target.checked })
                            }
                            className="accent-[#C80B60]"
                          />
                          Visible on public website
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editingPost.title.trim()) return;
                            await savePostItem(editingPost);
                            const updated = await loadAllPostsAdmin();
                            setPosts(updated);
                            setEditingPost(null);
                            onPublished();
                            showToast('Post saved!');
                          }}
                          className="px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold"
                        >
                          Save Post
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPost(null)}
                          className="px-5 py-2.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {posts.map((post) => (
                      <div
                        key={post.id}
                        className="rounded-2xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-5 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs text-[#7A5264] dark:text-[#B993A5]">
                            {post.category} · {post.dateLabel} · {post.published ? 'Live' : 'Hidden'}
                          </div>
                          <h3 className="font-semibold text-base mt-1">{post.title}</h3>
                          <p className="text-xs text-[#5C3144] dark:text-[#E5C6D4] mt-1">
                            {post.excerpt}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPost(post)}
                            aria-label={`Edit ${post.title}`}
                            className="p-2 rounded-lg text-[#6E0B35] dark:text-[#F6CFE0] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${post.title}`}
                            onClick={async () => {
                              await deletePostItem(post.id);
                              setPosts((prev) => prev.filter((p) => p.id !== post.id));
                              onPublished();
                              showToast('Post deleted.');
                            }}
                            className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: HIGHLIGHTS */}
              {tab === 'highlights' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold">Homepage Highlights</h2>
                      <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
                        Manage the highlight cards shown on the homepage (photos and copy controlled only by admins).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingHighlight({
                          id: '',
                          title: '',
                          summary: '',
                          label: 'Featured',
                          imageUrl: draft.featuredSlots.cakesImageUrl,
                          order: highlights.length + 1,
                          published: true,
                          updatedBy: firebaseEmail || 'admin',
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold"
                    >
                      <Plus className="w-4 h-4" /> Add Highlight
                    </button>
                  </div>

                  {editingHighlight && (
                    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#C80B60]/40 p-6 space-y-4">
                      <input
                        type="text"
                        placeholder="Highlight Title"
                        value={editingHighlight.title}
                        onChange={(e) =>
                          setEditingHighlight({ ...editingHighlight, title: e.target.value })
                        }
                        className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Small label (e.g. Certification)"
                          value={editingHighlight.label}
                          onChange={(e) =>
                            setEditingHighlight({ ...editingHighlight, label: e.target.value })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                        <input
                          type="number"
                          placeholder="Display order"
                          value={editingHighlight.order}
                          onChange={(e) =>
                            setEditingHighlight({
                              ...editingHighlight,
                              order: Number(e.target.value) || 1,
                            })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                      </div>
                      <textarea
                        rows={3}
                        placeholder="Highlight summary..."
                        value={editingHighlight.summary}
                        onChange={(e) =>
                          setEditingHighlight({ ...editingHighlight, summary: e.target.value })
                        }
                        className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <div className="flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() =>
                            openPhotoPicker('Choose Highlight Photo', (url) =>
                              setEditingHighlight({ ...editingHighlight, imageUrl: url })
                            )
                          }
                          className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold"
                        >
                          Choose / Upload Photo
                        </button>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={editingHighlight.published}
                            onChange={(e) =>
                              setEditingHighlight({
                                ...editingHighlight,
                                published: e.target.checked,
                              })
                            }
                            className="accent-[#C80B60]"
                          />
                          Show on homepage
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editingHighlight.title.trim()) return;
                            await saveHighlightItem(editingHighlight);
                            setHighlights(await loadAllHighlightsAdmin());
                            setEditingHighlight(null);
                            onPublished();
                            showToast('Highlight saved!');
                          }}
                          className="px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold"
                        >
                          Save Highlight
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingHighlight(null)}
                          className="px-5 py-2.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {highlights.map((hl) => (
                      <div
                        key={hl.id}
                        className="rounded-2xl overflow-hidden bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 flex flex-col"
                      >
                        <div className="aspect-square overflow-hidden">
                          <SafeImage
                            src={hl.imageUrl}
                            alt={hl.title}
                            className="w-full h-full object-cover object-top"
                            containerClassName="w-full h-full"
                          />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">
                              {hl.label} · {hl.published ? 'Live' : 'Hidden'}
                            </p>
                            <h3 className="font-semibold text-base mt-1">{hl.title}</h3>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingHighlight(hl)}
                              aria-label={`Edit ${hl.title}`}
                              className="p-2 rounded-lg text-[#6E0B35] dark:text-[#F6CFE0] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${hl.title}`}
                              onClick={async () => {
                                await deleteHighlightItem(hl.id);
                                setHighlights((prev) => prev.filter((x) => x.id !== hl.id));
                                onPublished();
                                showToast('Highlight removed.');
                              }}
                              className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: PHOTOS & GALLERY */}
              {tab === 'gallery' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold">Photos & Gallery</h2>
                      <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
                        Replace any initial photo with your real cakes, pastries, and event shots from your phone or computer.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGallery({
                          id: '',
                          title: '',
                          caption: '',
                          category: 'cakes',
                          imageUrl: draft.heroImageUrl,
                          order: gallery.length + 1,
                          published: true,
                          updatedBy: firebaseEmail || 'admin',
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold"
                    >
                      <Plus className="w-4 h-4" /> Add Gallery Photo
                    </button>
                  </div>

                  {/* Featured Track Image Slots */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <h3 className="font-semibold text-base">Homepage Track Photos</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                      {[
                        { key: 'cakesImageUrl', label: 'Celebration Cakes' },
                        { key: 'pastriesImageUrl', label: 'Pastries & Snacks' },
                        { key: 'weddingImageUrl', label: 'Wedding Cakes' },
                        { key: 'academyImageUrl', label: 'Academy Class' },
                        { key: 'eventsImageUrl', label: 'Events & Decor' },
                      ].map((slot) => (
                        <div key={slot.key} className="space-y-2">
                          <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15">
                            <SafeImage
                              src={draft.featuredSlots[slot.key as keyof typeof draft.featuredSlots]}
                              alt={slot.label}
                              className="w-full h-full object-cover object-top"
                              containerClassName="w-full h-full"
                            />
                          </div>
                          <p className="text-xs font-medium truncate">{slot.label}</p>
                          <button
                            type="button"
                            onClick={() =>
                              openPhotoPicker(`Replace ${slot.label}`, (url) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  featuredSlots: { ...prev.featuredSlots, [slot.key]: url },
                                }))
                              )
                            }
                            className="w-full py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-[11px] font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                          >
                            Replace
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {editingGallery && (
                    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#C80B60]/40 p-6 space-y-4">
                      <h3 className="font-semibold text-base">
                        {editingGallery.id ? 'Edit Gallery Item' : 'Add Gallery Item'}
                      </h3>
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="w-40 aspect-[4/3] rounded-xl overflow-hidden border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15">
                          <SafeImage
                            src={editingGallery.imageUrl}
                            alt="Selected preview"
                            containerClassName="w-full h-full"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openPhotoPicker('Upload or Pick Gallery Photo', (url) =>
                              setEditingGallery({ ...editingGallery, imageUrl: url })
                            )
                          }
                          className="px-4 py-2 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                        >
                          Upload / Choose Photo
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Photo title"
                          value={editingGallery.title}
                          onChange={(e) =>
                            setEditingGallery({ ...editingGallery, title: e.target.value })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        />
                        <select
                          value={editingGallery.category}
                          onChange={(e) =>
                            setEditingGallery({
                              ...editingGallery,
                              category: e.target.value as GalleryCategory,
                            })
                          }
                          className="px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                        >
                          <option value="cakes">Cakes</option>
                          <option value="pastries">Pastries</option>
                          <option value="events">Events & Decor</option>
                          <option value="academy">Academy</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        placeholder="Short caption"
                        value={editingGallery.caption}
                        onChange={(e) =>
                          setEditingGallery({ ...editingGallery, caption: e.target.value })
                        }
                        className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!editingGallery.title.trim()) return;
                            await saveGalleryItem(editingGallery);
                            setGallery(await loadAllGalleryAdmin());
                            setEditingGallery(null);
                            onPublished();
                            showToast('Gallery updated!');
                          }}
                          className="px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold"
                        >
                          Save Gallery Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGallery(null)}
                          className="px-5 py-2.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {gallery.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-2xl overflow-hidden bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15"
                      >
                        <div className="aspect-[4/3] overflow-hidden">
                          <SafeImage src={g.imageUrl} alt={g.title} containerClassName="w-full h-full" />
                        </div>
                        <div className="p-4 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{g.title}</p>
                            <p className="text-xs text-[#7A5264] dark:text-[#B993A5] capitalize">
                              {g.category}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingGallery(g)}
                              aria-label={`Edit ${g.title}`}
                              className="p-2 rounded-lg text-[#6E0B35] dark:text-[#F6CFE0] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteGalleryItem(g.id);
                                setGallery((prev) => prev.filter((item) => item.id !== g.id));
                                onPublished();
                                showToast('Photo deleted.');
                              }}
                              className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              aria-label={`Delete ${g.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: CONTACT & SOCIAL */}
              {tab === 'contact' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Contact & Social Media</h2>
                  </div>

                  {/* Main Contact Details (Locked until Pencil is tapped) */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-semibold text-base">Contact Details</h3>
                      {editingSection === 'contact' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={finishEditingSection}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#C80B60] text-white text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" /> Done
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditingSection}
                            className="px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditingSection('contact')}
                          aria-label="Edit contact details"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>

                    {editingSection === 'contact' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium mb-1">Phone Number</label>
                          <input
                            type="text"
                            value={draft.contact.phoneDisplay}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, phoneDisplay: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            WhatsApp Number (start with 234)
                          </label>
                          <input
                            type="text"
                            value={draft.contact.whatsappNumber}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: {
                                  ...draft.contact,
                                  whatsappNumber: e.target.value.replace(/\D/g, ''),
                                },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm font-mono"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-medium mb-1">Address</label>
                          <input
                            type="text"
                            value={draft.contact.location}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, location: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">TikTok Name</label>
                          <input
                            type="text"
                            value={draft.contact.tiktokHandle}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, tiktokHandle: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">TikTok Link</label>
                          <input
                            type="url"
                            value={draft.contact.tiktokUrl}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, tiktokUrl: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Instagram Name</label>
                          <input
                            type="text"
                            placeholder="@yourname"
                            value={draft.contact.instagramHandle}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, instagramHandle: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Instagram Link</label>
                          <input
                            type="url"
                            placeholder="https://instagram.com/..."
                            value={draft.contact.instagramUrl}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, instagramUrl: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Facebook Link</label>
                          <input
                            type="url"
                            placeholder="https://facebook.com/..."
                            value={draft.contact.facebookUrl}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, facebookUrl: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Email</label>
                          <input
                            type="email"
                            value={draft.contact.email}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, email: e.target.value },
                              })
                            }
                            className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#6E0B35]/10 dark:divide-[#F6CFE0]/10 text-sm">
                        {[
                          { label: 'Phone Number', value: draft.contact.phoneDisplay },
                          { label: 'WhatsApp Number', value: draft.contact.whatsappNumber },
                          { label: 'Address', value: draft.contact.location },
                          { label: 'TikTok', value: `${draft.contact.tiktokHandle || '—'}${draft.contact.tiktokUrl ? ` · ${draft.contact.tiktokUrl}` : ''}` },
                          { label: 'Instagram', value: draft.contact.instagramHandle || draft.contact.instagramUrl || 'Not added yet' },
                          { label: 'Facebook', value: draft.contact.facebookUrl || 'Not added yet' },
                          { label: 'Email', value: draft.contact.email || 'Not added yet' },
                        ].map((row) => (
                          <div key={row.label} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                            <span className="text-xs font-medium text-[#7A5264] dark:text-[#B993A5]">
                              {row.label}
                            </span>
                            <span className="text-[#2B0215] dark:text-[#FCEEF4] break-all sm:text-right">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Extra Links Section with New Link Button */}
                  <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-semibold text-base flex items-center gap-2">
                        <Link2 className="w-4 h-4 text-[#C80B60] dark:text-[#F5C400]" />
                        Extra Links
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingLink({
                            id: '',
                            label: '',
                            url: '',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C80B60] text-white text-xs font-semibold hover:bg-[#A6084F]"
                      >
                        <Plus className="w-3.5 h-3.5" /> New Link
                      </button>
                    </div>

                    {editingLink && (
                      <div className="rounded-2xl bg-[#FDF2F7] dark:bg-[#2C0D1C] p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium mb-1">
                              What is this link for?
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. YouTube Channel, Google Maps"
                              value={editingLink.label}
                              onChange={(e) =>
                                setEditingLink({ ...editingLink, label: e.target.value })
                              }
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-white dark:bg-[#16050D] text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium mb-1">Link Address</label>
                            <input
                              type="url"
                              placeholder="https://..."
                              value={editingLink.url}
                              onChange={(e) =>
                                setEditingLink({ ...editingLink, url: e.target.value })
                              }
                              className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-white dark:bg-[#16050D] text-sm"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!editingLink.label.trim() || !editingLink.url.trim()}
                            onClick={() => {
                              const currentLinks = draft.contact.customLinks || [];
                              const nextItem: CustomLinkItem = {
                                id: editingLink.id || `link-${Date.now()}`,
                                label: editingLink.label.trim(),
                                url: editingLink.url.trim(),
                              };
                              const nextLinks = editingLink.id
                                ? currentLinks.map((l) => (l.id === editingLink.id ? nextItem : l))
                                : [...currentLinks, nextItem];
                              setDraft({
                                ...draft,
                                contact: { ...draft.contact, customLinks: nextLinks },
                              });
                              setEditingLink(null);
                            }}
                            className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[#C80B60] text-white text-xs font-semibold disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" /> Save Link
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLink(null)}
                            className="px-4 py-2 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {(draft.contact.customLinks || []).length === 0 ? (
                      <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
                        No extra links yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#6E0B35]/10 dark:divide-[#F6CFE0]/10">
                        {(draft.contact.customLinks || []).map((link) => (
                          <div
                            key={link.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#2B0215] dark:text-[#FCEEF4]">
                                {link.label}
                              </p>
                              <p className="text-xs text-[#7A5264] dark:text-[#B993A5] truncate">
                                {link.url}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Edit ${link.label}`}
                                onClick={() => setEditingLink({ ...link })}
                                className="p-2 text-[#6E0B35] dark:text-[#F6CFE0] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] rounded-lg"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${link.label}`}
                                onClick={() => {
                                  const nextLinks = (draft.contact.customLinks || []).filter(
                                    (l) => l.id !== link.id
                                  );
                                  setDraft({
                                    ...draft,
                                    contact: { ...draft.contact, customLinks: nextLinks },
                                  });
                                }}
                                className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: AI ASSISTANT (Admin Only) */}
              {tab === 'assistant' && <AdminAssistantPanel content={draft} />}

              {/* TAB: TEAM & SECURITY */}
              {tab === 'security' && (
                <TeamSecurityTab
                  currentEmail={firebaseEmail || ''}
                  currentRole={role}
                  onRoleChanged={async () => {
                    await refreshSession();
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Reusable Photo Picker / Uploader Modal */}
      <MediaManagerModal
        open={Boolean(mediaTarget)}
        title={mediaTarget?.title}
        canDelete={canEditGallery}
        onClose={() => setMediaTarget(null)}
        onSelectImage={(url) => {
          mediaTarget?.onPick(url);
        }}
      />
    </div>
  );
};
