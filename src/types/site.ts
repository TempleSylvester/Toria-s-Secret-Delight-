export type AdminRole = 'master' | 'backup' | 'moderator';

export interface AdminPermissions {
  canEditContent: boolean;
  canEditCourses: boolean;
  canEditPosts: boolean;
  canEditHighlights: boolean;
  canEditGallery: boolean;
  canEditContact: boolean;
  canPublish: boolean;
}

export interface AdminAccount {
  email: string;
  emailKey: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermissions;
  active: boolean;
  addedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourseItem {
  id: string;
  title: string;
  description: string;
  category: 'cake' | 'pastry';
}

export interface FeaturedSlots {
  cakesImageUrl: string;
  pastriesImageUrl: string;
  weddingImageUrl: string;
  academyImageUrl: string;
  eventsImageUrl: string;
}

export interface CustomLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface ContactInfo {
  phoneDisplay: string;
  whatsappNumber: string;
  location: string;
  tiktokHandle: string;
  tiktokUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl: string;
  email: string;
  customLinks?: CustomLinkItem[];
}

export interface SiteContent {
  businessName: string;
  tagline: string;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  aboutKicker: string;
  aboutTitle: string;
  aboutText: string;
  aboutImageUrl: string;
  tutorKicker?: string;
  tutorTitle?: string;
  tutorBio?: string;
  tutorImageUrl?: string;
  programTitle: string;
  programDuration: string;
  earlyBirdFee: string;
  standardFee: string;
  accommodationFee: string;
  paymentPolicy: string;
  feeNote: string;
  certificateText: string;
  startupKit: string[];
  cakeCourses: CourseItem[];
  pastryCourses: CourseItem[];
  bonuses: string[];
  notes: string[];
  featuredSlots: FeaturedSlots;
  contact: ContactInfo;
  updatedAt?: unknown;
  updatedBy: string;
}

export interface HighlightItem {
  id: string;
  title: string;
  summary: string;
  label: string;
  imageUrl: string;
  order: number;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy: string;
}

export interface PostItem {
  id: string;
  title: string;
  excerpt: string;
  body: string;
  category: string;
  dateLabel: string;
  imageUrl: string;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy: string;
}

export type GalleryCategory = 'cakes' | 'pastries' | 'events' | 'academy';

export interface GalleryItem {
  id: string;
  title: string;
  caption: string;
  category: GalleryCategory;
  imageUrl: string;
  order: number;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedBy: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  target?: string;
  details?: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt?: unknown;
}

export interface SecurityAlertItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  acknowledged: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface MediaAsset {
  id: string;
  url: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: string;
  label?: string;
}

export function encodeEmailKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-z0-9_-]/g, '_');
}

export function sanitizeExternalUrl(url: string | undefined | null): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

export function buildWhatsAppUrl(whatsappNumber: string, message?: string): string {
  const digits = (whatsappNumber || '2348146766952').replace(/\D/g, '');
  const base = `https://wa.me/${digits || '2348146766952'}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

export const INITIAL_MASTER_ADMIN_EMAIL = 'templesylvester4all@gmail.com';
