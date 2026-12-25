import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_GALLERY,
  DEFAULT_HIGHLIGHTS,
  DEFAULT_POSTS,
  DEFAULT_SITE_CONTENT,
} from '../data/defaultContent';
import {
  AdminAccount,
  GalleryItem,
  HighlightItem,
  PostItem,
  SecurityAlertItem,
  SiteContent,
  encodeEmailKey,
} from '../types/site';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface PublicSiteBundle {
  content: SiteContent;
  highlights: HighlightItem[];
  posts: PostItem[];
  gallery: GalleryItem[];
  isFromDatabase: boolean;
}

export async function loadPublicSiteBundle(): Promise<PublicSiteBundle> {
  let content: SiteContent = DEFAULT_SITE_CONTENT;
  let highlights: HighlightItem[] = DEFAULT_HIGHLIGHTS;
  let posts: PostItem[] = DEFAULT_POSTS;
  let gallery: GalleryItem[] = DEFAULT_GALLERY;
  let isFromDatabase = false;

  try {
    const contentSnap = await getDoc(doc(db, 'siteContent', 'published'));
    if (contentSnap.exists()) {
      content = { ...DEFAULT_SITE_CONTENT, ...(contentSnap.data() as Partial<SiteContent>) };
      isFromDatabase = true;
    }
  } catch (err) {
    console.warn('Using default site content fallback:', err);
  }

  try {
    const hlSnap = await getDocs(
      query(collection(db, 'highlights'), where('published', '==', true), limit(20))
    );
    if (!hlSnap.empty) {
      highlights = hlSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<HighlightItem, 'id'>) }))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      isFromDatabase = true;
    }
  } catch (err) {
    console.warn('Using default highlights fallback:', err);
  }

  try {
    const postSnap = await getDocs(
      query(collection(db, 'posts'), where('published', '==', true), limit(30))
    );
    if (!postSnap.empty) {
      posts = postSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PostItem, 'id'>),
      }));
      isFromDatabase = true;
    }
  } catch (err) {
    console.warn('Using default posts fallback:', err);
  }

  try {
    const galSnap = await getDocs(
      query(collection(db, 'gallery'), where('published', '==', true), limit(60))
    );
    if (!galSnap.empty) {
      gallery = galSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }))
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      isFromDatabase = true;
    }
  } catch (err) {
    console.warn('Using default gallery fallback:', err);
  }

  return { content, highlights, posts, gallery, isFromDatabase };
}

export async function loadDraftSiteContent(): Promise<SiteContent> {
  const path = 'siteContent/draft';
  try {
    const draftSnap = await getDoc(doc(db, 'siteContent', 'draft'));
    if (draftSnap.exists()) {
      return { ...DEFAULT_SITE_CONTENT, ...(draftSnap.data() as Partial<SiteContent>) };
    }
    const pubSnap = await getDoc(doc(db, 'siteContent', 'published'));
    if (pubSnap.exists()) {
      return { ...DEFAULT_SITE_CONTENT, ...(pubSnap.data() as Partial<SiteContent>) };
    }
    return { ...DEFAULT_SITE_CONTENT };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function sanitizeContact(contact: SiteContent['contact']): SiteContent['contact'] {
  const customLinks = Array.isArray(contact.customLinks)
    ? contact.customLinks
        .filter((l) => l && typeof l.label === 'string' && typeof l.url === 'string')
        .slice(0, 20)
        .map((l) => ({
          id: String(l.id || `link-${Date.now()}`).slice(0, 80),
          label: l.label.trim().slice(0, 60),
          url: l.url.trim().slice(0, 500),
        }))
        .filter((l) => l.label.length > 0 && l.url.length > 0)
    : [];
  return {
    phoneDisplay: (contact.phoneDisplay || '').slice(0, 40),
    whatsappNumber: (contact.whatsappNumber || '').slice(0, 30),
    location: (contact.location || '').slice(0, 200),
    tiktokHandle: (contact.tiktokHandle || '').slice(0, 80),
    tiktokUrl: (contact.tiktokUrl || '').slice(0, 300),
    instagramHandle: (contact.instagramHandle || '').slice(0, 80),
    instagramUrl: (contact.instagramUrl || '').slice(0, 300),
    facebookUrl: (contact.facebookUrl || '').slice(0, 300),
    email: (contact.email || '').slice(0, 120),
    customLinks,
  };
}

export async function saveDraftSiteContent(content: SiteContent): Promise<void> {
  const actor = auth.currentUser?.email?.toLowerCase() || 'admin';
  const path = 'siteContent/draft';
  const payload = {
    businessName: content.businessName.slice(0, 120),
    tagline: content.tagline.slice(0, 200),
    heroKicker: content.heroKicker.slice(0, 80),
    heroTitle: content.heroTitle.slice(0, 140),
    heroSubtitle: content.heroSubtitle.slice(0, 500),
    heroImageUrl: content.heroImageUrl.slice(0, 500),
    aboutKicker: content.aboutKicker.slice(0, 80),
    aboutTitle: content.aboutTitle.slice(0, 140),
    aboutText: content.aboutText.slice(0, 2000),
    aboutImageUrl: content.aboutImageUrl.slice(0, 500),
    tutorKicker: (content.tutorKicker || '').slice(0, 80),
    tutorTitle: (content.tutorTitle || '').slice(0, 140),
    tutorBio: (content.tutorBio || '').slice(0, 1500),
    tutorImageUrl: (content.tutorImageUrl || '').slice(0, 500),
    programTitle: content.programTitle.slice(0, 120),
    programDuration: content.programDuration.slice(0, 80),
    earlyBirdFee: content.earlyBirdFee.slice(0, 40),
    standardFee: content.standardFee.slice(0, 40),
    accommodationFee: (content.accommodationFee || '').slice(0, 40),
    paymentPolicy: (content.paymentPolicy || '').slice(0, 200),
    feeNote: content.feeNote.slice(0, 300),
    certificateText: content.certificateText.slice(0, 160),
    startupKit: (content.startupKit || []).slice(0, 30),
    cakeCourses: content.cakeCourses.slice(0, 40),
    pastryCourses: content.pastryCourses.slice(0, 40),
    bonuses: content.bonuses.slice(0, 20),
    notes: content.notes.slice(0, 20),
    featuredSlots: content.featuredSlots,
    contact: sanitizeContact(content.contact),
    updatedAt: serverTimestamp(),
    updatedBy: actor,
  };
  try {
    await setDoc(doc(db, 'siteContent', 'draft'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function publishDraftSiteContent(content: SiteContent): Promise<void> {
  const actor = auth.currentUser?.email?.toLowerCase() || 'admin';
  const path = 'siteContent/published';
  const payload = {
    businessName: content.businessName.slice(0, 120),
    tagline: content.tagline.slice(0, 200),
    heroKicker: content.heroKicker.slice(0, 80),
    heroTitle: content.heroTitle.slice(0, 140),
    heroSubtitle: content.heroSubtitle.slice(0, 500),
    heroImageUrl: content.heroImageUrl.slice(0, 500),
    aboutKicker: content.aboutKicker.slice(0, 80),
    aboutTitle: content.aboutTitle.slice(0, 140),
    aboutText: content.aboutText.slice(0, 2000),
    aboutImageUrl: content.aboutImageUrl.slice(0, 500),
    tutorKicker: (content.tutorKicker || '').slice(0, 80),
    tutorTitle: (content.tutorTitle || '').slice(0, 140),
    tutorBio: (content.tutorBio || '').slice(0, 1500),
    tutorImageUrl: (content.tutorImageUrl || '').slice(0, 500),
    programTitle: content.programTitle.slice(0, 120),
    programDuration: content.programDuration.slice(0, 80),
    earlyBirdFee: content.earlyBirdFee.slice(0, 40),
    standardFee: content.standardFee.slice(0, 40),
    accommodationFee: (content.accommodationFee || '').slice(0, 40),
    paymentPolicy: (content.paymentPolicy || '').slice(0, 200),
    feeNote: content.feeNote.slice(0, 300),
    certificateText: content.certificateText.slice(0, 160),
    startupKit: (content.startupKit || []).slice(0, 30),
    cakeCourses: content.cakeCourses.slice(0, 40),
    pastryCourses: content.pastryCourses.slice(0, 40),
    bonuses: content.bonuses.slice(0, 20),
    notes: content.notes.slice(0, 20),
    featuredSlots: content.featuredSlots,
    contact: sanitizeContact(content.contact),
    updatedAt: serverTimestamp(),
    updatedBy: actor,
  };
  try {
    await setDoc(doc(db, 'siteContent', 'draft'), payload);
    await setDoc(doc(db, 'siteContent', 'published'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadAllHighlightsAdmin(): Promise<HighlightItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'highlights'), limit(40)));
    if (snap.empty) return DEFAULT_HIGHLIGHTS;
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<HighlightItem, 'id'>) }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'highlights');
  }
}

export async function saveHighlightItem(item: HighlightItem): Promise<void> {
  const actor = auth.currentUser?.email?.toLowerCase() || 'admin';
  const id = item.id || `hl-${Date.now()}`;
  try {
    const ref = doc(db, 'highlights', id);
    const existing = await getDoc(ref);
    await setDoc(ref, {
      title: item.title.slice(0, 120),
      summary: item.summary.slice(0, 400),
      label: item.label.slice(0, 60),
      imageUrl: item.imageUrl.slice(0, 500),
      order: Number(item.order) || 1,
      published: Boolean(item.published),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `highlights/${id}`);
  }
}

export async function deleteHighlightItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'highlights', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `highlights/${id}`);
  }
}

export async function loadAllPostsAdmin(): Promise<PostItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'posts'), limit(50)));
    if (snap.empty) return DEFAULT_POSTS;
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostItem, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }
}

export async function savePostItem(item: PostItem): Promise<void> {
  const actor = auth.currentUser?.email?.toLowerCase() || 'admin';
  const id = item.id || `post-${Date.now()}`;
  try {
    const ref = doc(db, 'posts', id);
    const existing = await getDoc(ref);
    await setDoc(ref, {
      title: item.title.slice(0, 160),
      excerpt: item.excerpt.slice(0, 320),
      body: item.body.slice(0, 4000),
      category: item.category.slice(0, 60),
      dateLabel: item.dateLabel.slice(0, 60),
      imageUrl: item.imageUrl.slice(0, 500),
      published: Boolean(item.published),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posts/${id}`);
  }
}

export async function deletePostItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${id}`);
  }
}

export async function loadAllGalleryAdmin(): Promise<GalleryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'gallery'), limit(80)));
    if (snap.empty) return DEFAULT_GALLERY;
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryItem, 'id'>) }))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'gallery');
  }
}

export async function saveGalleryItem(item: GalleryItem): Promise<void> {
  const actor = auth.currentUser?.email?.toLowerCase() || 'admin';
  const id = item.id || `gal-${Date.now()}`;
  try {
    const ref = doc(db, 'gallery', id);
    const existing = await getDoc(ref);
    await setDoc(ref, {
      title: item.title.slice(0, 120),
      caption: item.caption.slice(0, 300),
      category: item.category,
      imageUrl: item.imageUrl.slice(0, 500),
      order: Number(item.order) || 1,
      published: Boolean(item.published),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gallery/${id}`);
  }
}

export async function deleteGalleryItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'gallery', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gallery/${id}`);
  }
}

export async function syncAdminRosterDoc(account: AdminAccount): Promise<void> {
  const emailKey = encodeEmailKey(account.email);
  try {
    const ref = doc(db, 'adminRoster', emailKey);
    const existing = await getDoc(ref);
    await setDoc(ref, {
      email: account.email.trim().toLowerCase(),
      emailKey,
      displayName: account.displayName.slice(0, 120),
      role: account.role,
      permissions: account.permissions,
      active: account.active,
      addedBy: existing.exists() ? existing.data().addedBy : account.addedBy,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminRoster/${emailKey}`);
  }
}

export async function writeAuditLogFirestore(entry: {
  action: string;
  actorRole: string;
  target?: string;
  details?: string;
  severity: 'info' | 'warning' | 'critical';
}): Promise<void> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'unknown';
  try {
    await addDoc(collection(db, 'auditLogs'), {
      action: entry.action.slice(0, 120),
      actorEmail: actorEmail.slice(0, 160),
      actorRole: entry.actorRole.slice(0, 40),
      target: (entry.target || '').slice(0, 160),
      details: (entry.details || '').slice(0, 1000),
      severity: entry.severity,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not mirror audit log to Firestore:', err);
  }
}

export async function writeSecurityAlertFirestore(alert: {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
}): Promise<void> {
  const actorEmail = auth.currentUser?.email?.toLowerCase() || 'system';
  try {
    await addDoc(collection(db, 'securityAlerts'), {
      title: alert.title.slice(0, 160),
      message: alert.message.slice(0, 1000),
      severity: alert.severity,
      acknowledged: false,
      createdBy: actorEmail.slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not save security alert to Firestore:', err);
  }
}

export async function loadSecurityAlertsFirestore(): Promise<SecurityAlertItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'securityAlerts'), limit(30)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SecurityAlertItem, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function acknowledgeSecurityAlertFirestore(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'securityAlerts', id), { acknowledged: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `securityAlerts/${id}`);
  }
}
