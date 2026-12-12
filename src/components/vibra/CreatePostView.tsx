import {
  CheckCircle2,
  Film,
  Hash,
  ImagePlus,
  Loader2,
  MapPin,
  Music,
  Save,
  Trash2,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase';
import {
  createVibraPost,
  deleteVibraPost,
  extractHashtags,
  extractMentions,
  formatVibraTime,
  uploadMediaFile,
} from '../../vibra/vibraApi';
import type { MediaItem, VibraPost, VibraProfile } from '../../vibra/types';

interface CreatePostViewProps {
  currentProfile: VibraProfile;
  onPostPublished: () => void;
}

interface LocalMediaPreview {
  file: File;
  objectUrl: string;
  type: 'image' | 'video';
}

export function CreatePostView({
  currentProfile,
  onPostPublished,
}: CreatePostViewProps) {
  const [localFiles, setLocalFiles] = useState<LocalMediaPreview[]>([]);
  const [draftMedia, setDraftMedia] = useState<MediaItem[]>([]);
  const [postFormat, setPostFormat] = useState<'feed' | 'reel'>('feed');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [altText, setAltText] = useState('');
  const [audioTitle, setAudioTitle] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [taggedUsers, setTaggedUsers] = useState<string[]>([]);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<VibraPost[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDrafts = async () => {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'posts'),
          where('authorId', '==', currentProfile.uid),
          limit(20)
        )
      );
      setDrafts(
        snap.docs
          .map((d) => d.data() as VibraPost)
          .filter((p) => p.isDraft)
      );
    } catch {
      // ignore if index unavailable
    }
  };

  useEffect(() => {
    void loadDrafts();
  }, [currentProfile.uid]);

  const handleSelectFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const added: LocalMediaPreview[] = Array.from(fileList)
      .slice(0, 10)
      .map((f) => ({
        file: f,
        objectUrl: URL.createObjectURL(f),
        type: f.type.startsWith('video/') ? 'video' : 'image',
      }));
    setLocalFiles((prev) => [...prev, ...added].slice(0, 10));
    if (added[0]?.type === 'video') {
      setPostFormat('reel');
    }
  };

  const removeLocalFile = (idx: number) => {
    setLocalFiles((prev) => {
      const item = prev[idx];
      if (item) URL.revokeObjectURL(item.objectUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const addTaggedUser = () => {
    const clean = tagInput.trim().replace(/^@/, '').toLowerCase();
    if (!clean || taggedUsers.includes(clean)) {
      setTagInput('');
      return;
    }
    setTaggedUsers((prev) => [...prev, clean].slice(0, 20));
    setTagInput('');
  };

  const handleSubmit = async (isDraft: boolean) => {
    setError(null);
    if (localFiles.length === 0 && draftMedia.length === 0 && !caption.trim()) {
      setError('Add a photo, video, or caption before publishing.');
      return;
    }

    setSubmitting(true);
    try {
      const mediaItems: MediaItem[] = [];
      let mediaIdToIndex:
        | { id: string; url: string; mediaType: 'image' | 'video'; fileSize: number }
        | undefined;

      if (localFiles.length > 0) {
        for (let i = 0; i < localFiles.length; i++) {
          const item = localFiles[i];
          setUploadPct(Math.round((i / Math.max(1, localFiles.length)) * 100));
          const res = await uploadMediaFile(item.file, (p) => {
            const overall = Math.round(
              ((i + p / 100) / Math.max(1, localFiles.length)) * 100
            );
            setUploadPct(overall);
          });
          mediaItems.push({
            url: res.url,
            type: res.mediaType,
            alt: altText.trim(),
          });
          if (i === 0) {
            mediaIdToIndex = {
              id: res.mediaId,
              url: res.url,
              mediaType: res.mediaType,
              fileSize: res.fileSize,
            };
          }
        }
      } else if (draftMedia.length > 0) {
        mediaItems.push(
          ...draftMedia.map((m) => ({
            ...m,
            alt: altText.trim() || m.alt,
          }))
        );
      }

      const detectedType: VibraPost['mediaType'] =
        mediaItems.length > 1
          ? 'carousel'
          : mediaItems[0]?.type === 'video'
          ? postFormat === 'reel'
            ? 'reel'
            : 'video'
          : 'image';

      await createVibraPost({
        author: currentProfile,
        caption,
        location,
        altText,
        mediaType: detectedType,
        mediaItems,
        taggedUsers,
        audioTitle,
        isDraft,
        mediaIdToIndex,
      });

      setUploadPct(null);
      localFiles.forEach((f) => URL.revokeObjectURL(f.objectUrl));
      setLocalFiles([]);
      setDraftMedia([]);
      setCaption('');
      setLocation('');
      setAltText('');
      setAudioTitle('');
      setTaggedUsers([]);

      if (isDraft) {
        setSuccessBanner('Draft saved privately to your workspace.');
        await loadDrafts();
      } else {
        setSuccessBanner('Post published to VIBRA ✨');
        setTimeout(() => {
          onPostPublished();
        }, 1100);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save post.');
      setUploadPct(null);
    } finally {
      setSubmitting(false);
    }
  };

  const detectedHashtags = extractHashtags(caption);
  const detectedMentions = extractMentions(caption);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Create Post
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Share photos, carousels, videos, or vertical 9:16 Reels with the VIBRA community.
        </p>
      </div>

      {successBanner && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-500 animate-vibra-pop">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Media Dropzone & Preview */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Media Preview
              </span>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPostFormat('feed')}
                  className={`rounded-lg px-3 py-1 font-semibold cursor-pointer ${
                    postFormat === 'feed'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Feed Post
                </button>
                <button
                  type="button"
                  onClick={() => setPostFormat('reel')}
                  className={`rounded-lg px-3 py-1 font-semibold cursor-pointer ${
                    postFormat === 'reel'
                      ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Vertical Reel
                </button>
              </div>
            </div>

            {localFiles.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {localFiles.map((item, idx) => (
                  <div
                    key={item.objectUrl}
                    className={`relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/15 bg-black ${
                      localFiles.length === 1 ? 'col-span-2 aspect-[4/3]' : 'aspect-square'
                    }`}
                  >
                    {item.type === 'video' ? (
                      <video
                        src={item.objectUrl}
                        controls
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <img
                        src={item.objectUrl}
                        alt={`Upload preview ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removeLocalFile(idx)}
                      aria-label="Remove file"
                      className="absolute top-2 right-2 rounded-full bg-black/75 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : draftMedia.length > 0 ? (
              <div className="grid grid-cols-2 gap-3">
                {draftMedia.map((item, idx) => (
                  <div
                    key={`${item.url}-${idx}`}
                    className={`relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/15 bg-black ${
                      draftMedia.length === 1 ? 'col-span-2 aspect-[4/3]' : 'aspect-square'
                    }`}
                  >
                    {item.type === 'video' ? (
                      <video
                        src={item.url}
                        controls
                        playsInline
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={item.alt || `Draft media ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftMedia((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove draft media"
                      className="absolute top-2 right-2 rounded-full bg-black/75 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-slate-300 dark:border-white/15 hover:border-cyan-400 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer p-6"
              >
                <div className="flex items-center gap-3">
                  <ImagePlus className="h-8 w-8 text-cyan-400" />
                  <Video className="h-8 w-8 text-violet-400" />
                </div>
                <div className="text-center space-y-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    Upload photo(s) or video
                  </p>
                  <p className="text-xs">
                    Select up to 10 images for a carousel, or an MP4/MOV/WebM clip
                  </p>
                </div>
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={(e) => handleSelectFiles(e.target.files)}
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-white hover:border-cyan-400 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Add Media
              </button>
              <span className="text-[11px] font-mono text-slate-400">
                {localFiles.length > 0
                  ? `${localFiles.length}/10 selected`
                  : draftMedia.length > 0
                  ? `${draftMedia.length} draft media attached`
                  : 'Up to 250MB'}
              </span>
            </div>

            {uploadPct !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-cyan-400">
                  <span>Uploading media...</span>
                  <span>{uploadPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Caption, Tags, Metadata */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Caption (supports #hashtags &amp; @mentions)
              </label>
              <textarea
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share your vibe... #VIBRA #Photography @creator"
                className="w-full rounded-2xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-cyan-400 focus:outline-none"
              />
              {(detectedHashtags.length > 0 || detectedMentions.length > 0) && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {detectedHashtags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-0.5 font-mono text-cyan-500"
                    >
                      <Hash className="h-3 w-3" />
                      {t}
                    </span>
                  ))}
                  {detectedMentions.map((m) => (
                    <span key={m} className="font-mono text-violet-400">
                      @{m}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Varanasi, India"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Music className="h-3.5 w-3.5 text-violet-400" />
                  Audio Track
                </label>
                <input
                  type="text"
                  value={audioTitle}
                  onChange={(e) => setAudioTitle(e.target.value)}
                  placeholder="Original Sound"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Accessibility Alt Text
              </label>
              <input
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the scene for screen readers..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                <UserPlus className="h-3.5 w-3.5 text-cyan-400" />
                Tag People
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTaggedUser();
                    }
                  }}
                  placeholder="@username"
                  className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/45 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={addTaggedUser}
                  className="rounded-xl border border-slate-200 dark:border-white/15 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
                >
                  Tag
                </button>
              </div>
              {taggedUsers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {taggedUsers.map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-400"
                    >
                      @{u}
                      <button
                        type="button"
                        onClick={() =>
                          setTaggedUsers((prev) => prev.filter((x) => x !== u))
                        }
                        className="cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save Draft
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <Film className="h-4 w-4" />
                    Publish {postFormat === 'reel' ? 'Reel' : 'Post'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Drafts */}
      {drafts.length > 0 && (
        <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0B0E18]/85 p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Saved Drafts ({drafts.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/10 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {d.caption || 'Untitled draft'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {formatVibraTime(d.createdAt)} · {d.mediaItems.length} media
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCaption(d.caption);
                      setLocation(d.location);
                      setAltText(d.altText);
                      setAudioTitle(d.audioTitle);
                      setTaggedUsers(d.taggedUsers || []);
                      setPostFormat(d.mediaType === 'reel' ? 'reel' : 'feed');
                      setDraftMedia(d.mediaItems || []);
                    }}
                    className="rounded-lg bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-400 cursor-pointer"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteVibraPost(d);
                      await loadDrafts();
                    }}
                    aria-label="Delete draft"
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
