import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  GalleryCategory,
  GalleryItem,
  HighlightItem,
  PostItem,
  SiteContent,
  buildWhatsAppUrl,
  sanitizeExternalUrl,
} from '../types/site';
import { SafeImage } from './SafeImage';

interface PublicWebsiteProps {
  content: SiteContent;
  highlights: HighlightItem[];
  posts: PostItem[];
  gallery: GalleryItem[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigateAdmin: () => void;
  previewMode?: boolean;
  onExitPreview?: () => void;
  onPublishFromPreview?: () => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  content,
  highlights,
  posts,
  gallery,
  theme,
  onToggleTheme,
  onNavigateAdmin,
  previewMode = false,
  onExitPreview,
  onPublishFromPreview,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [courseFilter, setCourseFilter] = useState<'all' | 'cake' | 'pastry'>('all');
  const [galleryFilter, setGalleryFilter] = useState<'all' | GalleryCategory>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const whatsappUrl = buildWhatsAppUrl(
    content.contact.whatsappNumber,
    `Hello Toria's Secret Delight Events and Academy, I would like to ask about the ${content.programTitle}.`
  );

  const feeWhatsappUrl = buildWhatsAppUrl(
    content.contact.whatsappNumber,
    `Hello Toria's Secret Delight! I would like to enquire about the ${content.programTitle} (${content.standardFee}) and optional accommodation (${content.accommodationFee}).`
  );

  const filteredCourses = useMemo(() => {
    const cakes = content.cakeCourses || [];
    const pastries = content.pastryCourses || [];
    if (courseFilter === 'cake') return cakes;
    if (courseFilter === 'pastry') return pastries;
    return [...cakes, ...pastries];
  }, [content.cakeCourses, content.pastryCourses, courseFilter]);

  const filteredGallery = useMemo(() => {
    const visible = gallery.filter((g) => g.published);
    if (galleryFilter === 'all') return visible;
    return visible.filter((g) => g.category === galleryFilter);
  }, [gallery, galleryFilter]);

  const visibleHighlights = useMemo(
    () => highlights.filter((h) => h.published).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [highlights]
  );

  const visiblePosts = useMemo(() => posts.filter((p) => p.published), [posts]);

  const showcaseTracks = [
    {
      title: 'Celebration Cakes',
      subtitle: `${content.cakeCourses.length} cake varieties`,
      image: content.featuredSlots.cakesImageUrl,
      action: () => {
        setCourseFilter('cake');
        document.getElementById('courses')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      title: 'Pastries & Snacks',
      subtitle: `${content.pastryCourses.length} savory & sweet`,
      image: content.featuredSlots.pastriesImageUrl,
      action: () => {
        setCourseFilter('pastry');
        document.getElementById('courses')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      title: 'Wedding Fruit Cakes',
      subtitle: 'Tiered royal finishing',
      image: content.featuredSlots.weddingImageUrl,
      action: () => {
        setGalleryFilter('cakes');
        document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      title: 'Hands-On Academy',
      subtitle: 'Certificate awarded',
      image: content.featuredSlots.academyImageUrl,
      action: () => {
        document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
    {
      title: 'Events & Decor',
      subtitle: 'Room styling & chops',
      image: content.featuredSlots.eventsImageUrl,
      action: () => {
        setGalleryFilter('events');
        document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' });
      },
    },
  ];

  // Split hero headline so the last word picks up the flyer's vibrant magenta highlight
  const heroWords = (content.heroTitle || '3 Months Intensive Training').trim().split(' ');
  const heroLead = heroWords.length > 1 ? heroWords.slice(0, -1).join(' ') : '';
  const heroAccent = heroWords.length > 1 ? heroWords[heroWords.length - 1] : heroWords[0];

  return (
    <div className="min-h-screen bg-[#FFFAFC] text-[#230613] dark:bg-[#16050D] dark:text-[#FCEEF4] transition-colors duration-200">
      {/* Draft Preview Bar (only inside Admin Preview) */}
      {previewMode && (
        <div className="sticky top-0 z-50 bg-[#3D041E] text-white px-4 py-2.5 border-b border-white/15">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-medium">
              Preview — Only you can see this until you publish.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {onExitPreview && (
                <button
                  type="button"
                  onClick={onExitPreview}
                  className="px-3.5 py-1.5 rounded-full border border-white/30 text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Back to Editor
                </button>
              )}
              {onPublishFromPreview && (
                <button
                  type="button"
                  onClick={onPublishFromPreview}
                  className="px-4 py-1.5 rounded-full bg-[#F5C400] text-[#230613] font-semibold hover:bg-[#eab308] transition-colors whitespace-nowrap"
                >
                  Publish Live
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation Bar — 3 clean zones */}
      <header className="sticky top-0 z-40 bg-[#FFFAFC]/90 dark:bg-[#16050D]/90 backdrop-blur-md border-b border-[#6E0B35]/10 dark:border-[#F6CFE0]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <a
            href="#home"
            className="font-display text-xl font-bold tracking-tight text-[#3D041E] dark:text-[#FCEEF4] whitespace-nowrap shrink-0"
          >
            Toria's Secret Delight
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C3144] dark:text-[#E5C6D4]"
          >
            <a href="#courses" className="hover:text-[#C80B60] dark:hover:text-[#F9A8D4] transition-colors whitespace-nowrap shrink-0">
              Courses
            </a>
            <a href="#about" className="hover:text-[#C80B60] dark:hover:text-[#F9A8D4] transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#fees" className="hover:text-[#C80B60] dark:hover:text-[#F9A8D4] transition-colors whitespace-nowrap shrink-0">
              Fees
            </a>
            <a href="#gallery" className="hover:text-[#C80B60] dark:hover:text-[#F9A8D4] transition-colors whitespace-nowrap shrink-0">
              Gallery
            </a>
            <a href="#posts" className="hover:text-[#C80B60] dark:hover:text-[#F9A8D4] transition-colors whitespace-nowrap shrink-0">
              Posts
            </a>
          </nav>

          {/* Zone 3: Theme switcher + 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="w-10 h-10 rounded-full flex items-center justify-center border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 text-[#3D041E] dark:text-[#FCEEF4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F] transition-colors whitespace-nowrap shrink-0"
            >
              WhatsApp Us
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-10 h-10 rounded-full flex items-center justify-center border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 text-[#3D041E] dark:text-[#FCEEF4]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10 bg-[#FFFAFC] dark:bg-[#1E0712] px-4 py-4 space-y-2">
            {[
              { href: '#courses', label: 'Courses' },
              { href: '#about', label: 'About' },
              { href: '#fees', label: 'Fees' },
              { href: '#gallery', label: 'Gallery' },
              { href: '#posts', label: 'Posts' },
              { href: '#contact', label: 'Contact' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 px-3 rounded-lg text-base font-medium text-[#3D041E] dark:text-[#FCEEF4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
              >
                {item.label}
              </a>
            ))}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center justify-center gap-2 w-full py-3 rounded-full bg-[#C80B60] text-white font-semibold"
            >
              <MessageCircle className="w-4 h-4" />
              Chat on WhatsApp
            </a>
          </div>
        )}
      </header>

      {/* Hero Section with Curved Wave Bottom */}
      <section id="home" className="relative hero-wave-light overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-silk-hero" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20 lg:pt-14 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6">
              <p className="font-display italic text-2xl sm:text-3xl text-[#C80B60] dark:text-[#F5C400]">
                {content.heroKicker}
              </p>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-bold leading-[1.08] tracking-tight text-[#2B0215] dark:text-white text-balance">
                {heroLead ? `${heroLead} ` : ''}
                <span className="text-[#C80B60] dark:text-[#F9A8D4]">{heroAccent}</span>
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-[#5C3144] dark:text-[#E8CBD8] max-w-xl">
                {content.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#courses"
                  className="inline-flex items-center justify-center px-7 py-3.5 rounded-full bg-[#C80B60] text-white text-sm sm:text-base font-semibold hover:bg-[#A6084F] transition-colors whitespace-nowrap"
                >
                  Explore Courses
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full border border-[#6E0B35]/25 dark:border-[#F6CFE0]/35 text-[#3D041E] dark:text-[#FCEEF4] bg-white/60 dark:bg-white/5 text-sm sm:text-base font-semibold hover:bg-white dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat on WhatsApp
                </a>
              </div>

              {/* Clean trust markers (no pill boxes) */}
              <div className="pt-5 grid grid-cols-3 gap-4 border-t border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 max-w-lg">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-[#3D041E] dark:text-[#F6CFE0]">
                  <BookOpen className="w-4 h-4 text-[#C80B60] dark:text-[#F5C400] shrink-0" />
                  <span>Free Handout</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-[#3D041E] dark:text-[#F6CFE0]">
                  <Users className="w-4 h-4 text-[#C80B60] dark:text-[#F5C400] shrink-0" />
                  <span>Practical Class</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium text-[#3D041E] dark:text-[#F6CFE0]">
                  <Award className="w-4 h-4 text-[#C80B60] dark:text-[#F5C400] shrink-0" />
                  <span>Certificate</span>
                </div>
              </div>
            </div>

            {/* Hero Showcase Image */}
            <div className="lg:col-span-6">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-[#6E0B35]/15 dark:shadow-black/50 border border-white/70 dark:border-white/10 aspect-[4/3] bg-[#FDE6F0] dark:bg-[#2C0D1C]">
                <SafeImage
                  src={content.heroImageUrl}
                  alt="Celebration cakes, doughnuts, meat pies, and cinnamon rolls showcase"
                  loading="eager"
                  fallbackLabel="Toria's Secret Delight"
                  containerClassName="w-full h-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Organic Wave Transition */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 72"
          preserveAspectRatio="none"
          className="relative z-10 block w-full h-10 sm:h-14 lg:h-16 text-[#FFFAFC] dark:text-[#16050D] fill-current -mb-px"
        >
          <path d="M0,40 C240,80 480,0 720,38 C960,76 1200,8 1440,42 L1440,72 L0,72 Z" />
        </svg>
      </section>

      {/* Signature Tracks Row (Matches Reference UI 5-Card Strip) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-18">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
              Learn the Craft
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white tracking-tight">
              Our Signature Training Tracks
            </h2>
          </div>
          <a
            href="#courses"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/25 text-sm font-semibold text-[#3D041E] dark:text-[#FCEEF4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            See All Classes
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
          {showcaseTracks.map((track) => (
            <button
              key={track.title}
              type="button"
              onClick={track.action}
              className="group text-left rounded-2xl bg-white dark:bg-[#220915] border border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 p-3 hover:-translate-y-1 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C80B60]"
            >
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FDF2F7] dark:bg-[#2C0D1C] mb-3">
                <SafeImage
                  src={track.image}
                  alt={track.title}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  containerClassName="w-full h-full"
                />
              </div>
              <h3 className="font-semibold text-sm sm:text-base text-[#2B0215] dark:text-[#FCEEF4] leading-snug">
                {track.title}
              </h3>
              <p className="text-xs text-[#7A5264] dark:text-[#B993A5] mt-0.5">
                {track.subtitle}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* About & Early Bird Fees Dual-Column Split (Matches Reference Story + Promo Row) */}
      <section id="about" className="relative overflow-hidden bg-[#FDF2F7] dark:bg-[#1E0712] py-16 lg:py-20 border-y border-[#6E0B35]/8 dark:border-[#F6CFE0]/10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-silk-soft" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left: Our Story */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-7 space-y-4">
                <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
                  {content.aboutKicker}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white leading-tight text-balance">
                  {content.aboutTitle}
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-[#5C3144] dark:text-[#E5C6D4]">
                  {content.aboutText}
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-3 text-sm text-[#3D041E] dark:text-[#F6CFE0]">
                  <MapPin className="w-4 h-4 text-[#C80B60] dark:text-[#F5C400] shrink-0" />
                  <span className="font-medium">{content.contact.location}</span>
                </div>
              </div>
              <div className="sm:col-span-5">
                <div className="aspect-square rounded-full overflow-hidden border-4 border-white dark:border-[#3D041E] shadow-lg shadow-[#6E0B35]/10 bg-white dark:bg-[#2C0D1C]">
                  <SafeImage
                    src={content.aboutImageUrl}
                    alt="Founder and graduating students at Toria's Secret Delight Academy"
                    className="w-full h-full object-cover object-top"
                    containerClassName="w-full h-full"
                  />
                </div>
              </div>
            </div>

            {/* Right: Training Fees, Policy & Accommodation */}
            <div
              id="fees"
              className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#2A0B1A] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-7 sm:p-8 flex flex-col justify-between"
            >
              <div>
                <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
                  Updated Fees
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#2B0215] dark:text-white mt-1">
                  {content.programTitle}
                </h3>
                <p className="text-sm text-[#7A5264] dark:text-[#B993A5] mt-1">
                  Length: {content.programDuration} · {content.certificateText}
                </p>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[#FFF8DB] dark:bg-[#3B2E06]/60 border border-[#F5C400]/60 p-4">
                    <span className="block text-xs font-semibold text-[#5C4400] dark:text-[#FDE047]">
                      Training Fee
                    </span>
                    <span className="block font-display text-3xl sm:text-[2rem] font-bold tabular-nums text-[#2B0215] dark:text-[#FFF1F5] mt-1">
                      {content.standardFee}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FDF2F7] dark:bg-[#3B1024] border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15 p-4">
                    <span className="block text-xs font-semibold text-[#5C3144] dark:text-[#E5C6D4]">
                      Accommodation Available
                    </span>
                    <span className="block font-display text-3xl sm:text-[2rem] font-bold tabular-nums text-[#C80B60] dark:text-[#F9A8D4] mt-1">
                      {content.accommodationFee || '₦50,000'}
                    </span>
                  </div>
                </div>

                {content.paymentPolicy && (
                  <p className="mt-4 text-xs sm:text-sm font-semibold text-[#6E0B35] dark:text-[#FDE047]">
                    Policy: {content.paymentPolicy}
                  </p>
                )}

                <p className="text-xs sm:text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-2 leading-relaxed">
                  {content.feeNote}
                </p>
              </div>

              <a
                href={feeWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-full bg-[#C80B60] text-white font-semibold text-sm sm:text-base hover:bg-[#A6084F] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Enquire on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Meet Your Tutor Section */}
      {content.tutorImageUrl && (
        <section id="tutor" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 lg:pt-22">
          <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 bg-[#FDF2F7] dark:bg-[#2C0D1C]">
              <div className="aspect-[4/5] lg:h-full w-full overflow-hidden">
                <SafeImage
                  src={content.tutorImageUrl}
                  alt="Founder and lead tutor at Toria's Secret Delight Events and Academy"
                  className="w-full h-full object-cover object-top"
                  fallbackLabel="Lead Tutor"
                  containerClassName="w-full h-full"
                />
              </div>
            </div>
            <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
              <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
                {content.tutorKicker || 'Meet Your Tutor'}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white leading-tight text-balance">
                {content.tutorTitle || 'Hands-On Guidance From Our Lead Tutor'}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#5C3144] dark:text-[#E5C6D4] max-w-2xl">
                {content.tutorBio ||
                  "Every class at Toria's Secret Delight Events and Academy is led directly in our Owerri studio at Human Race Junction, Poly Nekede. Students learn cake baking, wedding fruit cakes, pastries, small chops, yoghurt making, and room decoration step by step."}
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-sm text-[#3D041E] dark:text-[#F6CFE0] border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/12">
                <span>{content.contact.location}</span>
                <span aria-hidden="true">·</span>
                <span>{content.programDuration} Intensive</span>
                <span aria-hidden="true">·</span>
                <span>Certificate Awarded</span>
              </div>
              <div className="pt-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F] transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat With the Academy
                </a>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Full Courses & Curriculum Section */}
      <section id="courses" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-22">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
              Our Classes
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white tracking-tight">
              What You Will Learn
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#5C3144] dark:text-[#E5C6D4] max-w-2xl">
              {content.cakeCourses.length} cake varieties and {content.pastryCourses.length} pastry and small chops recipes taught practically step by step.
            </p>
          </div>

          {/* Interactive filter segmented control */}
          <div
            role="tablist"
            aria-label="Filter courses"
            className="inline-flex items-center p-1 rounded-full bg-[#FDF2F7] dark:bg-[#2C0D1C] border border-[#6E0B35]/10 dark:border-[#F6CFE0]/15 self-start md:self-auto"
          >
            {[
              { id: 'all', label: `All (${content.cakeCourses.length + content.pastryCourses.length})` },
              { id: 'cake', label: `Cakes (${content.cakeCourses.length})` },
              { id: 'pastry', label: `Pastries (${content.pastryCourses.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={courseFilter === tab.id}
                type="button"
                onClick={() => setCourseFilter(tab.id as 'all' | 'cake' | 'pastry')}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  courseFilter === tab.id
                    ? 'bg-[#C80B60] text-white'
                    : 'text-[#5C3144] dark:text-[#E5C6D4] hover:text-[#2B0215] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
          {filteredCourses.map((course, idx) => (
            <div
              key={course.id}
              className="pb-5 border-b border-[#6E0B35]/12 dark:border-[#F6CFE0]/12 flex items-start gap-4"
            >
              <span className="font-display font-bold text-lg tabular-nums text-[#C80B60] dark:text-[#F5C400] w-7 shrink-0 pt-0.5">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#7A5264] dark:text-[#B993A5] mb-0.5">
                  <span>{course.category === 'cake' ? 'Cake Class' : 'Pastry Class'}</span>
                </div>
                <h3 className="font-semibold text-base text-[#2B0215] dark:text-[#FCEEF4]">
                  {course.title}
                </h3>
                {course.description && (
                  <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-1 leading-relaxed">
                    {course.description}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Bonus Benefits & Practical Notes Band */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-[#FDF2F7] dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-7 sm:p-8">
            <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
              Extra Value
            </p>
            <h3 className="font-display text-2xl font-bold text-[#2B0215] dark:text-white mt-1">
              Training Bonus & Certificate
            </h3>
            <ul className="mt-5 space-y-3">
              {content.bonuses.map((bonus, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-sm sm:text-base text-[#3D041E] dark:text-[#FCEEF4]"
                >
                  <span className="font-bold text-[#C80B60] dark:text-[#F5C400] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{bonus}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 pt-5 border-t border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 font-semibold text-sm sm:text-base text-[#6E0B35] dark:text-[#F9A8D4] flex items-center gap-2">
              <Award className="w-5 h-5 shrink-0" />
              {content.certificateText}
            </p>
          </div>

          <div className="relative overflow-hidden rounded-3xl bg-[#5A072B] dark:bg-[#2B0617] text-white border border-[#F6CFE0]/15 p-7 sm:p-8">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-ribbon-berry" />
            <div className="relative z-10">
              <p className="font-display italic text-xl text-[#F5C400]">
                Please Note
              </p>
              <h3 className="font-display text-2xl font-bold mt-1">
                Important Training Notes
              </h3>
              <ul className="mt-5 space-y-4">
                {content.notes.map((note, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-sm sm:text-base text-white/90 leading-relaxed"
                  >
                    <span className="font-bold text-[#F5C400] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Full Beginners' Start-Up Kit Showcase */}
        {content.startupKit && content.startupKit.length > 0 && (
          <div className="mt-6 rounded-3xl bg-white dark:bg-[#220915] border border-[#F5C400]/55 dark:border-[#F5C400]/35 p-7 sm:p-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
                  Included When You Register
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#2B0215] dark:text-white mt-0.5">
                  Full Beginners' Start-Up Kit ({content.startupKit.length} Items)
                </h3>
                <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-1">
                  Students go home with their own starter baking kit when they register.
                </p>
              </div>
              <a
                href={feeWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#F5C400] text-[#230613] text-sm font-semibold hover:bg-[#eab308] transition-colors self-start md:self-auto whitespace-nowrap"
              >
                Ask About Registration
              </a>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-3">
              {content.startupKit.map((tool, idx) => (
                <div
                  key={tool}
                  className="flex items-center gap-2.5 py-2 border-b border-[#6E0B35]/10 dark:border-[#F6CFE0]/10 text-sm font-medium text-[#2B0215] dark:text-[#FCEEF4]"
                >
                  <span className="font-mono text-xs font-bold tabular-nums text-[#C80B60] dark:text-[#F5C400]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{tool}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Featured Highlights Band */}
      {visibleHighlights.length > 0 && (
        <section className="relative overflow-hidden bg-[#FDF2F7]/70 dark:bg-[#1C0610] py-16 lg:py-20 border-y border-[#6E0B35]/8 dark:border-[#F6CFE0]/10">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-ribbon-whisper" />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
                Why Train With Us
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white tracking-tight">
                Featured Highlights
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleHighlights.map((hl) => (
                <article
                  key={hl.id}
                  className="rounded-3xl overflow-hidden bg-white dark:bg-[#220915] border border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 flex flex-col"
                >
                  <div className="aspect-square overflow-hidden bg-[#FDF2F7] dark:bg-[#2C0D1C]">
                    <SafeImage
                      src={hl.imageUrl}
                      alt={hl.title}
                      className="w-full h-full object-cover object-top"
                      containerClassName="w-full h-full"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <p className="text-xs font-medium text-[#C80B60] dark:text-[#F5C400]">
                      {hl.label}
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#2B0215] dark:text-white mt-1.5">
                      {hl.title}
                    </h3>
                    <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-2 leading-relaxed flex-1">
                      {hl.summary}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Cake & Pastry Gallery */}
      <section id="gallery" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-22">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
              Our Work
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white tracking-tight">
              Cake, Pastry & Events Gallery
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Filter gallery"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#FDF2F7] dark:bg-[#2C0D1C] border border-[#6E0B35]/10 dark:border-[#F6CFE0]/15 self-start md:self-auto"
          >
            {(['all', 'cakes', 'pastries', 'events', 'academy'] as const).map((cat) => (
              <button
                key={cat}
                role="tab"
                aria-selected={galleryFilter === cat}
                type="button"
                onClick={() => setGalleryFilter(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold capitalize transition-colors whitespace-nowrap shrink-0 ${
                  galleryFilter === cat
                    ? 'bg-[#C80B60] text-white'
                    : 'text-[#5C3144] dark:text-[#E5C6D4] hover:text-[#2B0215] dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredGallery.map((item, idx) => {
            const isPhoneShot = item.imageUrl.includes('Screenshot_20261225-0014');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="group relative aspect-square rounded-2xl overflow-hidden bg-[#FDF2F7] dark:bg-[#2C0D1C] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C80B60]"
              >
                <SafeImage
                  src={item.imageUrl}
                  alt={item.title}
                  className={`w-full h-full object-cover ${
                    isPhoneShot ? 'object-[50%_52%]' : 'object-top'
                  } group-hover:scale-105 transition-transform duration-300`}
                  containerClassName="w-full h-full"
                />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-5">
                <span className="text-xs text-[#F5C400] capitalize font-medium">
                  {item.category}
                </span>
                <span className="font-semibold text-base text-white mt-0.5 leading-snug">
                  {item.title}
                </span>
              </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Posts & Announcements */}
      <section id="posts" className="relative overflow-hidden bg-[#FDF2F7]/65 dark:bg-[#1C0610] py-16 lg:py-22 border-t border-[#6E0B35]/8 dark:border-[#F6CFE0]/10">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-silk-soft" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10">
            <p className="font-display italic text-xl text-[#C80B60] dark:text-[#F5C400]">
              Updates & Notices
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#2B0215] dark:text-white tracking-tight">
              Recent Posts & Announcements
            </h2>
          </div>

          {visiblePosts.length === 0 ? (
            <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
              New announcements will appear here soon.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {visiblePosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#7A5264] dark:text-[#B993A5]">
                      <span>{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.dateLabel}</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#2B0215] dark:text-white mt-2.5 leading-snug">
                      {post.title}
                    </h3>
                    <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] mt-3 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPost(post)}
                    className="mt-6 text-sm font-semibold text-[#C80B60] dark:text-[#F9A8D4] hover:underline self-start"
                  >
                    Read full post
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Curved Wave Berry Footer */}
      <footer id="contact" className="relative overflow-hidden bg-gradient-to-br from-[#B50B57] via-[#7A083B] to-[#3D041E] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-ribbon-berry" />
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 60"
          preserveAspectRatio="none"
          className="relative z-10 block w-full h-9 sm:h-12 text-[#FDF2F7]/65 dark:text-[#1C0610] fill-current -mt-px rotate-180"
        >
          <path d="M0,32 C300,72 600,0 900,36 C1150,64 1320,16 1440,38 L1440,60 L0,60 Z" />
        </svg>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-bold">Toria's Secret Delight</h3>
              <p className="text-sm text-white/85 leading-relaxed">
                {content.tagline}
              </p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F5C400] text-[#230613] text-sm font-bold hover:bg-[#eab308] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Message on WhatsApp
              </a>
            </div>

            <div>
              <h4 className="font-semibold text-base mb-4">Quick Links</h4>
              <ul className="space-y-2.5 text-sm text-white/85">
                <li><a href="#home" className="hover:text-white">Home</a></li>
                <li><a href="#about" className="hover:text-white">About Academy</a></li>
                <li><a href="#courses" className="hover:text-white">Classes & Lessons</a></li>
                <li><a href="#fees" className="hover:text-white">Training Fees</a></li>
                <li><a href="#gallery" className="hover:text-white">Gallery</a></li>
                <li><a href="#posts" className="hover:text-white">Posts & Notices</a></li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold text-base mb-4">Class Details</h4>
              <ul className="space-y-2.5 text-sm text-white/85 tabular-nums">
                <li>Length: {content.programDuration}</li>
                <li>Training Fee: {content.standardFee}</li>
                <li>Accommodation: {content.accommodationFee || '₦50,000'}</li>
                <li>Start-Up Kit: {content.startupKit?.length || 11} Items</li>
                <li>{content.cakeCourses.length} Cake · {content.pastryCourses.length} Pastry Classes</li>
                <li>Certificate Awarded</li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold text-base mb-4">Contact & Social</h4>
              <ul className="space-y-3 text-sm text-white/90">
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline font-medium"
                  >
                    WhatsApp: {content.contact.phoneDisplay}
                  </a>
                </li>
                <li>
                  <a
                    href={sanitizeExternalUrl(content.contact.tiktokUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    TikTok: {content.contact.tiktokHandle}
                  </a>
                </li>
                {content.contact.instagramUrl && (
                  <li>
                    <a
                      href={sanitizeExternalUrl(content.contact.instagramUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      Instagram: {content.contact.instagramHandle || 'Follow us'}
                    </a>
                  </li>
                )}
                {content.contact.facebookUrl && (
                  <li>
                    <a
                      href={sanitizeExternalUrl(content.contact.facebookUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      Facebook Page
                    </a>
                  </li>
                )}
                {(content.contact.customLinks || [])
                  .filter((l) => l.label.trim() && l.url.trim())
                  .map((link) => (
                    <li key={link.id}>
                      <a
                        href={sanitizeExternalUrl(link.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                {content.contact.email && <li>Email: {content.contact.email}</li>}
                <li className="text-white/85">{content.contact.location}</li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/75">
            <span>
              © {new Date().getFullYear()} {content.businessName}. All rights reserved.
            </span>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="hover:text-white underline underline-offset-4 transition-colors"
            >
              index
            </button>
          </div>
        </div>
      </footer>

      {/* Gallery Lightbox Modal */}
      {lightboxIdx !== null && filteredGallery[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={filteredGallery[lightboxIdx].title}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl overflow-hidden bg-[#1D0610] text-white border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="aspect-[4/3] max-h-[70vh] w-full bg-black flex items-center justify-center">
              <SafeImage
                src={filteredGallery[lightboxIdx].imageUrl}
                alt={filteredGallery[lightboxIdx].title}
                className="w-full h-full object-contain"
                containerClassName="w-full h-full"
              />
            </div>
            <div className="p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-base">{filteredGallery[lightboxIdx].title}</h3>
                {filteredGallery[lightboxIdx].caption && (
                  <p className="text-sm text-white/75 mt-1">{filteredGallery[lightboxIdx].caption}</p>
                )}
              </div>
              {filteredGallery.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setLightboxIdx((i) =>
                        i === null ? null : (i - 1 + filteredGallery.length) % filteredGallery.length
                      )
                    }
                    className="w-10 h-10 rounded-full border border-white/25 hover:bg-white/10 flex items-center justify-center"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() =>
                      setLightboxIdx((i) =>
                        i === null ? null : (i + 1) % filteredGallery.length
                      )
                    }
                    className="w-10 h-10 rounded-full border border-white/25 hover:bg-white/10 flex items-center justify-center"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post Reader Modal */}
      {selectedPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPost.title}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="max-w-2xl w-full max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#220915] text-[#230613] dark:text-[#FCEEF4] border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedPost.imageUrl && (
              <div className="aspect-[16/9] overflow-hidden bg-[#FDF2F7] dark:bg-[#2C0D1C]">
                <SafeImage
                  src={selectedPost.imageUrl}
                  alt={selectedPost.title}
                  containerClassName="w-full h-full"
                />
              </div>
            )}
            <div className="p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <div className="text-xs text-[#7A5264] dark:text-[#B993A5]">
                  <span>{selectedPost.category}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{selectedPost.dateLabel}</span>
                </div>
                <button
                  type="button"
                  aria-label="Close post"
                  onClick={() => setSelectedPost(null)}
                  className="w-9 h-9 rounded-full border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 flex items-center justify-center hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold mt-3 leading-tight">
                {selectedPost.title}
              </h3>
              <div className="mt-5 text-sm sm:text-base leading-relaxed text-[#5C3144] dark:text-[#E5C6D4] whitespace-pre-line">
                {selectedPost.body}
              </div>
              <div className="mt-7 pt-5 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/15 flex justify-end">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Ask on WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
