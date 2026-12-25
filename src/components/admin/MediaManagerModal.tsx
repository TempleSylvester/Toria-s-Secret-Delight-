import React, { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { DEFAULT_IMAGES } from '../../data/defaultContent';
import {
  deleteUploadedMedia,
  listUploadedMedia,
  uploadOptimizedMedia,
} from '../../lib/adminApi';
import { formatBytes, optimizeImageFile } from '../../lib/imageOptimizer';
import { MediaAsset } from '../../types/site';
import { SafeImage } from '../SafeImage';

interface MediaManagerModalProps {
  open: boolean;
  title?: string;
  canDelete?: boolean;
  onClose: () => void;
  onSelectImage: (url: string) => void;
}

const STARTER_IMAGES = [
  { label: 'Tutor Portrait (Founder)', url: DEFAULT_IMAGES.tutor },
  { label: 'Classroom Practical (Real)', url: DEFAULT_IMAGES.academy },
  { label: 'Graduation & Certificates', url: DEFAULT_IMAGES.graduationCerts },
  { label: 'Studio Group Portrait', url: DEFAULT_IMAGES.cohortGroup },
  { label: 'Cohort in Pink Uniforms', url: DEFAULT_IMAGES.cohortPink },
  { label: 'Studio Cohort Seated', url: DEFAULT_IMAGES.cohortSeated },
  { label: 'Sculpted Project Cakes', url: DEFAULT_IMAGES.sculptedProjects },
  { label: 'Blue House Cake Project', url: DEFAULT_IMAGES.houseCakeStudent },
  { label: 'Cake Showcase Table', url: DEFAULT_IMAGES.cakes },
  { label: '4-Tier White Wedding Cake', url: DEFAULT_IMAGES.wedding },
  { label: 'Bridal Shower Cakes (6)', url: DEFAULT_IMAGES.bridalDisplay },
  { label: '5-Tier Royal Blue Wedding', url: DEFAULT_IMAGES.royalBlueWedding },
  { label: 'Event Stage & Bridal Cake', url: DEFAULT_IMAGES.events },
  { label: '10th Anniversary Cake', url: DEFAULT_IMAGES.anniversaryCake },
  { label: 'Gender Reveal Cake', url: DEFAULT_IMAGES.genderRevealCake },
  { label: 'Graduation Cake', url: DEFAULT_IMAGES.graduationCake },
  { label: 'Purple Ombre Birthday Cake', url: DEFAULT_IMAGES.ombreBirthdayCake },
  { label: 'Hero Cake & Pastry Display', url: DEFAULT_IMAGES.hero },
  { label: 'Fresh Pastries & Small Chops', url: DEFAULT_IMAGES.pastries },
];

export const MediaManagerModal: React.FC<MediaManagerModalProps> = ({
  open,
  title = 'Choose or Upload a Photo',
  canDelete = true,
  onClose,
  onSelectImage,
}) => {
  const [uploads, setUploads] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const items = await listUploadedMedia();
      setUploads(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load uploaded photos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setError('');
      setStatusNote('');
      refresh();
    }
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusNote('Making your photo smaller so the website loads fast...');
    setUploading(true);
    try {
      const optimized = await optimizeImageFile(file);
      setStatusNote(
        `Resized (${formatBytes(optimized.originalBytes)} → ${formatBytes(optimized.optimizedBytes)}). Saving...`
      );
      const saved = await uploadOptimizedMedia({
        dataUrl: optimized.dataUrl,
        filename: optimized.filename,
        label: file.name.replace(/\.[^.]+$/, ''),
      });
      setUploads((prev) => [saved, ...prev]);
      setStatusNote(
        `Done! Your photo is ready to use (${formatBytes(saved.sizeBytes)}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setStatusNote('');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (item: MediaAsset) => {
    setError('');
    try {
      await deleteUploadedMedia(item.id);
      setUploads((prev) => prev.filter((u) => u.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete photo.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#220915] text-[#230613] dark:text-[#FCEEF4] border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#6E0B35]/10 dark:border-[#F6CFE0]/12">
          <div>
            <h2 className="font-display text-2xl font-bold">{title}</h2>
            <p className="text-xs sm:text-sm text-[#7A5264] dark:text-[#B993A5] mt-0.5">
              Pick a photo from your phone or computer. It is automatically resized so your site loads fast.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo manager"
            className="w-10 h-10 rounded-full border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 flex items-center justify-center hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload Zone */}
        <div className="mt-6 rounded-2xl border-2 border-dashed border-[#C80B60]/35 dark:border-[#F6CFE0]/30 bg-[#FDF2F7] dark:bg-[#2C0D1C] p-6 text-center">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <ImagePlus className="w-8 h-8 mx-auto text-[#C80B60] dark:text-[#F5C400]" />
          <p className="mt-2 text-sm font-medium">
            Take or pick a real cake, pastry, or event photo
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F] disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Choose Photo from Device'}
          </button>
          {statusNote && (
            <p className="mt-3 text-xs font-medium text-[#6E0B35] dark:text-[#FDE047]">
              {statusNote}
            </p>
          )}
          {error && (
            <p className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}
        </div>

        {/* Uploaded Photos */}
        <div className="mt-8">
          <h3 className="font-semibold text-base mb-3">
            Your Uploaded Photos ({uploads.length})
          </h3>
          {loading ? (
            <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">Loading your photos...</p>
          ) : uploads.length === 0 ? (
            <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">
              No uploaded photos yet. Use the button above to upload your first picture.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {uploads.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl overflow-hidden border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 bg-[#FFFAFC] dark:bg-[#1B0610] flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectImage(item.url);
                      onClose();
                    }}
                    className="group relative aspect-[4/3] overflow-hidden"
                  >
                    <SafeImage
                      src={item.url}
                      alt={item.label || item.filename}
                      containerClassName="w-full h-full"
                    />
                    <span className="absolute inset-0 bg-[#C80B60]/0 group-hover:bg-[#C80B60]/55 transition-colors flex items-center justify-center text-white opacity-0 group-hover:opacity-100 text-xs font-semibold gap-1">
                      <Check className="w-4 h-4" /> Use Photo
                    </span>
                  </button>
                  <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#5C3144] dark:text-[#E5C6D4]">
                      {formatBytes(item.sizeBytes)}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.filename}`}
                        className="text-rose-600 dark:text-rose-400 hover:opacity-75 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Starter / Reference Photos */}
        <div className="mt-8 pt-6 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/12">
          <h3 className="font-semibold text-base mb-3">Initial Academy Photos</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {STARTER_IMAGES.map((img) => (
              <button
                key={img.url}
                type="button"
                onClick={() => {
                  onSelectImage(img.url);
                  onClose();
                }}
                className="group rounded-xl overflow-hidden border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 text-left"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <SafeImage src={img.url} alt={img.label} containerClassName="w-full h-full" />
                  <span className="absolute inset-0 bg-[#C80B60]/0 group-hover:bg-[#C80B60]/55 transition-colors flex items-center justify-center text-white opacity-0 group-hover:opacity-100 text-xs font-semibold gap-1">
                    <Check className="w-4 h-4" /> Use Photo
                  </span>
                </div>
                <div className="p-2 text-xs font-medium truncate text-[#5C3144] dark:text-[#E5C6D4]">
                  {img.label}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
