import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  createVibraStory,
  getOrCreateConversation,
  reactToStory,
  recordStoryView,
  sendDirectMessage,
  toggleStoryHighlight,
  uploadMediaFile,
} from '../../vibra/vibraApi';
import type { VibraProfile, VibraStory } from '../../vibra/types';
import { Avatar } from './Avatar';

const STORY_FILTERS = [
  { id: 'none', label: 'Original', css: '' },
  { id: 'cyber', label: 'Cyber Cyan', css: 'saturate-150 contrast-110 hue-rotate-15' },
  { id: 'violet', label: 'Violet Noir', css: 'contrast-125 brightness-95 saturate-125' },
  { id: 'gold', label: 'Warm Gold', css: 'sepia-[.25] saturate-150 brightness-105' },
  { id: 'mono', label: 'Noir Mono', css: 'grayscale contrast-125' },
];

const STORY_STICKERS = ['✨', '🔥', '⚡', '🎧', '🚀', '💎', '🌊', '💜'];

interface StoriesBarProps {
  currentProfile: VibraProfile;
  stories: VibraStory[];
  viewedStoryIds: Record<string, boolean>;
  onAddStory: () => void;
  onOpenStoryGroup: (authorId: string) => void;
}

export function StoriesBar({
  currentProfile,
  stories,
  viewedStoryIds,
  onAddStory,
  onOpenStoryGroup,
}: StoriesBarProps) {
  // Group stories by authorId
  const groups = new Map<string, VibraStory[]>();
  for (const s of stories) {
    const arr = groups.get(s.authorId) || [];
    arr.push(s);
    groups.set(s.authorId, arr);
  }

  const myStories = groups.get(currentProfile.uid) || [];
  const friendGroups = Array.from(groups.entries()).filter(
    ([uid]) => uid !== currentProfile.uid
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0B0E18]/80 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-4 overflow-x-auto pb-1">
        {/* Your Story */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                myStories.length > 0
                  ? onOpenStoryGroup(currentProfile.uid)
                  : onAddStory()
              }
              className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              aria-label="Your story"
            >
              <Avatar
                src={currentProfile.photoURL}
                name={currentProfile.fullName}
                size="lg"
                ring={myStories.length > 0 ? 'unviewed' : 'none'}
              />
            </button>
            <button
              type="button"
              onClick={onAddStory}
              aria-label="Add to your story"
              className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-r from-cyan-500 to-violet-600 text-white ring-2 ring-white dark:ring-[#0B0E18] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-[72px] truncate">
            Your Story
          </span>
        </div>

        {friendGroups.length === 0 ? (
          <div className="flex items-center gap-3 px-2 text-xs text-slate-500 dark:text-slate-400">
            <span>No friends&apos; stories yet. Share a moment or follow creators!</span>
          </div>
        ) : (
          friendGroups.map(([uid, items]) => {
            const first = items[0];
            const allViewed = items.every((it) => viewedStoryIds[it.id]);
            return (
              <button
                key={uid}
                type="button"
                onClick={() => onOpenStoryGroup(uid)}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Avatar
                  src={first.authorPhoto}
                  name={first.authorUsername}
                  size="lg"
                  ring={allViewed ? 'viewed' : 'unviewed'}
                />
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 max-w-[72px] truncate">
                  {first.authorUsername}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

interface StoryCreatorModalProps {
  currentProfile: VibraProfile;
  onClose: () => void;
  onCreated: () => void;
}

export function StoryCreatorModal({
  currentProfile,
  onClose,
  onCreated,
}: StoryCreatorModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [textOverlay, setTextOverlay] = useState('');
  const [sticker, setSticker] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [location, setLocation] = useState('');
  const [filterName, setFilterName] = useState('none');
  const [durationSec, setDurationSec] = useState(10);
  const [isHighlight, setIsHighlight] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState('Highlights');
  const [drawEnabled, setDrawEnabled] = useState(false);
  const [drawColor, setDrawColor] = useState('#22D3EE');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = (f: File | undefined) => {
    if (!f) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const isVid = f.type.startsWith('video/');
    setMediaType(isVid ? 'video' : 'image');
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled || !canvasRef.current) return;
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvasRef.current.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvasRef.current.height;
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawEnabled || !drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvasRef.current.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvasRef.current.height;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const clearDrawing = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  const handlePublish = async () => {
    if (!file) {
      setError('Please upload a photo or video for your story.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadMediaFile(file);
      await createVibraStory({
        author: currentProfile,
        mediaUrl: uploaded.url,
        mediaType: uploaded.mediaType,
        textOverlay,
        sticker,
        musicTitle,
        location,
        filterName,
        durationSec,
        isHighlight,
        highlightTitle,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish story.');
    } finally {
      setUploading(false);
    }
  };

  const activeFilter =
    STORY_FILTERS.find((f) => f.id === filterName)?.css || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create Story"
    >
      <div className="flex flex-col lg:flex-row w-full max-w-4xl max-h-[92vh] overflow-hidden rounded-2xl border border-white/15 bg-white dark:bg-[#0B0E18] shadow-2xl">
        {/* Left: 9:16 Story Stage */}
        <div className="lg:w-[330px] shrink-0 bg-black p-4 flex flex-col items-center justify-center gap-3">
          <div className="relative w-full max-w-[250px] aspect-[9/16] rounded-2xl overflow-hidden border border-white/15 bg-slate-950 flex items-center justify-center">
            {previewUrl ? (
              mediaType === 'video' ? (
                <video
                  src={previewUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${activeFilter}`}
                />
              ) : (
                <img
                  src={previewUrl}
                  alt="Story preview"
                  className={`h-full w-full object-cover ${activeFilter}`}
                />
              )
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-2 text-slate-400 hover:text-cyan-300 cursor-pointer p-4 text-center"
              >
                <Upload className="h-7 w-7" />
                <span className="text-xs font-medium">
                  Upload photo or video
                </span>
              </button>
            )}

            {/* Drawing Canvas Layer */}
            {previewUrl && mediaType === 'image' && (
              <canvas
                ref={canvasRef}
                width={360}
                height={640}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={() => {
                  drawingRef.current = false;
                }}
                onPointerLeave={() => {
                  drawingRef.current = false;
                }}
                className={`absolute inset-0 h-full w-full ${
                  drawEnabled ? 'cursor-crosshair touch-none' : 'pointer-events-none'
                }`}
              />
            )}

            {/* Sticker & Text Overlay Preview */}
            {sticker && (
              <div className="pointer-events-none absolute top-6 right-5 text-4xl drop-shadow-lg">
                {sticker}
              </div>
            )}
            {textOverlay && (
              <div className="pointer-events-none absolute inset-x-4 bottom-16 text-center">
                <span className="inline-block rounded-lg bg-black/65 px-3 py-1.5 text-sm font-bold text-white backdrop-blur-sm">
                  {textOverlay}
                </span>
              </div>
            )}
            {musicTitle && (
              <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center gap-1.5 text-[11px] font-medium text-cyan-200 bg-black/50 px-2.5 py-1 rounded-lg">
                <Music className="h-3 w-3 shrink-0" />
                <span className="truncate">{musicTitle}</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="text-xs font-semibold text-cyan-300 hover:underline cursor-pointer"
          >
            {previewUrl ? 'Replace media' : 'Choose media'}
          </button>
        </div>

        {/* Right: Story Controls */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 px-5 py-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Create Story
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close story creator"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="font-medium text-slate-600 dark:text-slate-300">
                Text, @Mentions &amp; #Hashtags
              </label>
              <input
                type="text"
                value={textOverlay}
                onChange={(e) => setTextOverlay(e.target.value)}
                placeholder="Vibe check ✨ @friend #VIBRA"
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Tokyo, Japan"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Music / Audio Track
                </label>
                <input
                  type="text"
                  value={musicTitle}
                  onChange={(e) => setMusicTitle(e.target.value)}
                  placeholder="Midnight Synth · Original Audio"
                  className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Stickers */}
            <div className="space-y-1.5">
              <label className="font-medium text-slate-600 dark:text-slate-300">
                Stickers &amp; Emojis
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSticker('')}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                    sticker === ''
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-400'
                  }`}
                >
                  None
                </button>
                {STORY_STICKERS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setSticker(em)}
                    className={`rounded-lg border px-2.5 py-1 text-base cursor-pointer ${
                      sticker === em
                        ? 'border-cyan-400 bg-cyan-500/20'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            {/* Filters */}
            <div className="space-y-1.5">
              <label className="font-medium text-slate-600 dark:text-slate-300">
                Visual Filter
              </label>
              <div className="flex flex-wrap gap-1.5">
                {STORY_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterName(f.id)}
                    className={`rounded-lg border px-3 py-1.5 font-medium cursor-pointer ${
                      filterName === f.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                        : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Draw tool */}
            {mediaType === 'image' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 p-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawEnabled((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                      drawEnabled
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-white'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {drawEnabled ? 'Drawing Active' : 'Draw on Story'}
                  </button>
                  {['#22D3EE', '#A855F7', '#FACC15', '#FFFFFF'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Brush color ${c}`}
                      onClick={() => setDrawColor(c)}
                      className={`h-5 w-5 rounded-full border cursor-pointer ${
                        drawColor === c ? 'ring-2 ring-white scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={clearDrawing}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              </div>
            )}

            {/* Duration & Highlight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium text-slate-600 dark:text-slate-300">
                  Duration: <span className="font-mono">{durationSec}s</span>
                </label>
                <input
                  type="range"
                  min={5}
                  max={30}
                  step={1}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isHighlight}
                  onChange={(e) => setIsHighlight(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Pin to Profile Highlights
                </span>
              </label>
            </div>

            {isHighlight && (
              <input
                type="text"
                value={highlightTitle}
                onChange={(e) => setHighlightTitle(e.target.value)}
                placeholder="Highlight title (e.g., Travel, Studio)"
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-black/50 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            )}

            {error && <p className="text-rose-400 font-medium">{error}</p>}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-white/10 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handlePublish}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Sharing Story...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Share Story
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface StoryViewerModalProps {
  stories: VibraStory[];
  currentProfile: VibraProfile;
  onClose: () => void;
  onViewed: (storyId: string) => void;
  onStoryUpdated: () => void;
}

export function StoryViewerModal({
  stories,
  currentProfile,
  onClose,
  onViewed,
  onStoryUpdated,
}: StoryViewerModalProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);
  const [reactFeedback, setReactFeedback] = useState<string | null>(null);

  const story = stories[index];

  useEffect(() => {
    if (!story) return;
    setProgress(0);
    onViewed(story.id);
    void recordStoryView(story.id, currentProfile);
  }, [story?.id]);

  useEffect(() => {
    if (!story || paused) return;
    const totalMs = (story.durationSec || 8) * 1000;
    const stepMs = 100;
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / totalMs) * 100;
        if (next >= 100) {
          if (index < stories.length - 1) {
            setIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [story?.id, paused, index, stories.length, onClose]);

  if (!story) return null;

  const filterCss =
    STORY_FILTERS.find((f) => f.id === story.filterName)?.css || '';

  const handleReact = async (emoji: string) => {
    await reactToStory(story, currentProfile, emoji);
    setReactFeedback(emoji);
    setTimeout(() => setReactFeedback(null), 1200);
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || story.authorId === currentProfile.uid) return;
    const conv = await getOrCreateConversation(
      currentProfile.uid,
      story.authorId
    );
    await sendDirectMessage({
      convId: conv.id,
      sender: currentProfile,
      recipientUid: story.authorId,
      text: `Replied to your story: ${replyText.trim()}`,
    });
    setReplyText('');
    setReplySent(true);
    setTimeout(() => setReplySent(false), 1800);
  };

  const handleToggleHighlight = async () => {
    await toggleStoryHighlight(
      story,
      !story.isHighlight,
      story.highlightTitle || 'Highlights'
    );
    onStoryUpdated();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-xl p-2 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${story.authorUsername}`}
    >
      <div className="relative w-full max-w-[400px] aspect-[9/16] max-h-[90vh] rounded-3xl overflow-hidden border border-white/15 bg-black shadow-2xl flex flex-col justify-between">
        {/* Media */}
        {story.mediaType === 'video' ? (
          <video
            key={story.id}
            src={story.mediaUrl}
            autoPlay
            playsInline
            loop
            className={`absolute inset-0 h-full w-full object-cover ${filterCss}`}
          />
        ) : (
          <img
            src={story.mediaUrl}
            alt={story.textOverlay || `Story by ${story.authorUsername}`}
            className={`absolute inset-0 h-full w-full object-cover ${filterCss}`}
          />
        )}

        {/* Scrims */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 to-transparent" />

        {/* Top Progress & Author Bar */}
        <div className="relative z-20 p-3.5 space-y-2.5">
          <div className="flex gap-1">
            {stories.map((s, i) => (
              <div
                key={s.id}
                className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-100"
                  style={{
                    width:
                      i < index ? '100%' : i === index ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar
                src={story.authorPhoto}
                name={story.authorUsername}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {story.authorUsername}
                </div>
                {story.location && (
                  <div className="flex items-center gap-1 text-[10px] text-slate-300 truncate">
                    <MapPin className="h-3 w-3" />
                    {story.location}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {story.authorId === currentProfile.uid && (
                <button
                  type="button"
                  onClick={handleToggleHighlight}
                  title="Add to Highlights"
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    story.isHighlight
                      ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/50'
                      : 'bg-black/40 text-white border border-white/15'
                  }`}
                >
                  <Bookmark className="h-3 w-3" />
                  {story.isHighlight ? 'Highlighted' : 'Add to Highlights'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume story' : 'Pause story'}
                className="rounded-full bg-black/40 p-1.5 text-white hover:bg-black/65 cursor-pointer"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="rounded-full bg-black/40 p-1.5 text-white hover:bg-black/65 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Left / Right Tap Areas */}
        <div className="relative z-10 flex-1 flex items-center justify-between px-2">
          <button
            type="button"
            aria-label="Previous story"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="h-full w-1/3 flex items-center justify-start opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="h-7 w-7 text-white drop-shadow" />
          </button>
          <button
            type="button"
            aria-label="Next story"
            onClick={() => {
              if (index < stories.length - 1) setIndex((i) => i + 1);
              else onClose();
            }}
            className="h-full w-1/3 flex items-center justify-end opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="h-7 w-7 text-white drop-shadow" />
          </button>
        </div>

        {/* Floating Sticker, Text, Reactions & Reply */}
        {story.sticker && (
          <div className="pointer-events-none absolute top-24 right-6 text-4xl z-20">
            {story.sticker}
          </div>
        )}
        {reactFeedback && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30 text-6xl animate-vibra-pop">
            {reactFeedback}
          </div>
        )}

        <div className="relative z-20 p-4 space-y-3">
          {story.textOverlay && (
            <div className="text-center">
              <span className="inline-block rounded-lg bg-black/65 px-3 py-1.5 text-sm font-semibold text-white">
                {story.textOverlay}
              </span>
            </div>
          )}

          {story.musicTitle && (
            <div className="flex items-center gap-1.5 text-xs text-cyan-200">
              <Music className="h-3.5 w-3.5" />
              <span>{story.musicTitle}</span>
            </div>
          )}

          {/* Reactions */}
          <div className="flex items-center justify-center gap-2">
            {['❤️', '🔥', '✨', '👏', '😂'].map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleReact(em)}
                className="rounded-full bg-white/10 hover:bg-white/25 px-2.5 py-1 text-base transition-transform hover:scale-110 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>

          {story.authorId !== currentProfile.uid && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendReply();
                }}
                placeholder={replySent ? 'Reply sent!' : `Reply to ${story.authorUsername}...`}
                className="flex-1 rounded-full border border-white/25 bg-black/50 px-4 py-2 text-xs text-white placeholder:text-slate-300 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSendReply}
                aria-label="Send story reply"
                className="rounded-full bg-gradient-to-r from-cyan-500 to-violet-600 p-2 text-white cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
