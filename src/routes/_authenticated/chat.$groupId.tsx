import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Camera, CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Image as ImageIcon, Send, MessageSquareMore, X, Loader2, Plus, Trash2 } from "lucide-react";
import { getGroupChat, sendGroupMessage, markGroupRead, toggleMessageReaction, deleteGroupMessage } from "@/lib/chat.functions";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import { ConfirmSheet } from "@/components/workout/ConfirmSheet";
import { showTopError } from "@/components/workout/savedToast";
import { chatShareLabel, firstNameOf, sharedMeta } from "@/lib/workout-share";
import { chatPlanShareLabel, planCoverAt, planMetaLine, type ChatPlanCard as PlanCardData } from "@/lib/plan-share";
import { markReadAndSyncBadge } from "@/lib/badge-client";
import { supabase } from "@/integrations/supabase/client";
import EmojiPickerSheet from "@/components/EmojiPickerSheet";
import GifPickerSheet from "@/components/GifPickerSheet";
import { Button } from "@/components/ui/button";
import { usePartnerState } from "@/hooks/use-partner-state";
import { relationForGroup } from "@/lib/group-display";
import { MemberProfileLink } from "@/components/profile/MemberProfileLink";
import { CrewAvatar } from "@/components/redesign/CrewAvatars";
import { useAppVersion } from '@/hooks/use-app-version';
import { BlockedWordsNote, blockedOutline, useBlockedWords } from '@/components/redesign/BlockedWordsNote';
import { BLOCKED_WORDS_MESSAGE } from '@/lib/word-filter';
import { chatEmptyLine } from "@/lib/chat-empty";
import { NewAvatarFallback } from '@/components/redesign/NewAvatarFallback';

const PURPLE = "#7C3AED";
const PURPLE_SOFT = "#EDE4FF";
const BG = "#F5F2EE";
const BUCKET = "chat-photos";
const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "😡", "👍"];

export const Route = createFileRoute("/_authenticated/chat/$groupId")({
  component: GroupChatPage,
  head: () => ({ meta: [
    { title: "Crew chat · Pactara" },
    { name: "description", content: "Messages, photos and workouts shared with your Pactara crew." },
    { property: "og:title", content: "Crew chat · Pactara" },
    { property: "og:description", content: "Messages, photos and workouts shared with your Pactara crew." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function GroupChatPage() {
  const { groupId } = useParams({ from: "/_authenticated/chat/$groupId" });
  return <GroupChatView groupId={groupId} />;
}

/** Existing crew chat, optionally embedded in the redesign's Chat tab. */
export function GroupChatView({ groupId, embedded = false, crewName, keyboardOpen = false }: { groupId: string; embedded?: boolean; crewName?: string; keyboardOpen?: boolean }) {
  const version = useAppVersion();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Embedded chat: open the keyboard without iOS scrolling the page (it fights
  // the pinned crew screen). Only the first touch on an unfocused input.
  useEffect(() => {
    const input = inputRef.current;
    if (!embedded || !input) return;
    const onTouch = (e: TouchEvent) => {
      if (document.activeElement === input) return;
      e.preventDefault();
      input.focus({ preventScroll: true });
    };
    input.addEventListener("touchstart", onTouch, { passive: false });
    return () => input.removeEventListener("touchstart", onTouch);
  }, [embedded]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const words = useBlockedWords();
  const editText = (v: string) => { setText(v); words.clear(); };
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const longPress = useRef<number | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [deleteFor, setDeleteFor] = useState<string | null>(null);
  // Visible viewport height — shrinks when the iOS keyboard opens so the
  // header and messages stay on screen instead of being pushed out of view.
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [viewportTop, setViewportTop] = useState(0);

  useEffect(() => {
    if (!embedded || new URLSearchParams(window.location.search).get("compose") !== "true") return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 300);
    return () => window.clearTimeout(timer);
  }, [embedded]);

  useEffect(() => {
    if (embedded) return;
    const vv = window.visualViewport;
    if (!vv) return;
    let raf = 0;
    const update = () => {
      // Coalesce the rapid resize events iOS fires while the keyboard
      // animates into one state update per frame.
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setViewportHeight(vv.height);
        setViewportTop(vv.offsetTop);
      });
    };
    update();
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      html.style.overflow = prevOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [embedded]);

  // Keep the active group in sync with the chat being viewed.
  useEffect(() => {
    if (groupId && typeof localStorage !== "undefined") {
      localStorage.setItem("active-group-id", groupId);
    }
  }, [groupId]);

  function cancelLongPress() {
    if (longPress.current) {
      clearTimeout(longPress.current);
      longPress.current = null;
    }
  }

  const { data } = useQuery({
    queryKey: ["group-chat", groupId],
    queryFn: () => getGroupChat({ data: { groupId } }),
  });
  const { data: partnerState } = usePartnerState();

  const send = useMutation({
    mutationFn: ({ body, imageUrl }: { body: string; imageUrl?: string }) =>
      sendGroupMessage({ data: { groupId, body, imageUrl } }),
    onSuccess: () => {
      setText("");
      clearPending();
      queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] });
      inputRef.current?.focus();
    },
    onError: (e: Error) => { if (!words.catchServer(e)) setError(e.message); },
  });

  const react = useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      toggleMessageReaction({ data: { messageId, emoji } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] }),
  });

  const remove = useMutation({
    mutationFn: (messageId: string) => deleteGroupMessage({ data: { messageId } }),
    onMutate: (messageId) => {
      const prev = queryClient.getQueryData(["group-chat", groupId]);
      queryClient.setQueryData(["group-chat", groupId], (d: typeof data) =>
        d ? { ...d, messages: d.messages.filter((m) => m.id !== messageId) } : d,
      );
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["group-chat", groupId], ctx.prev);
      showTopError("Couldn't delete. Try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] }),
  });

  function onReact(messageId: string, emoji: string) {
    setPickerFor(null);
    queryClient.setQueryData(["group-chat", groupId], (prev: typeof data) => {
      if (!prev) return prev;
      return {
        ...prev,
        messages: prev.messages.map((m) => {
          if (m.id !== messageId) return m;
          const list = m.reactions.map((r) => ({ ...r }));
          const found = list.find((r) => r.emoji === emoji);
          if (found) {
            found.count += found.mine ? -1 : 1;
            found.mine = !found.mine;
          } else {
            list.push({ emoji, count: 1, mine: true });
          }
          return { ...m, reactions: list.filter((r) => r.count > 0) };
        }),
      };
    });
    react.mutate({ messageId, emoji });
  }

  function clearPending() {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(null);
    setPendingPreview(null);
  }

  // Realtime updates
  useEffect(() => {
    const channel = supabase
      .channel(`group-messages-${groupId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "group_messages", filter: `group_id=eq.${groupId}` },
        () => queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] }),
      )
      .on(
        // Deletes can't be filtered by crew; refetching is cheap and only shows what you can read.
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "group_messages" },
        () => queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions" },
        () => queryClient.invalidateQueries({ queryKey: ["group-chat", groupId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, queryClient]);

  // Mark group as read whenever new messages arrive while viewing it
  useEffect(() => {
    if (!data) return;
    // Optimistically clear the badge for this group right away
    queryClient.setQueryData(
      ["unread-chat-counts"],
      (prev: { counts: Record<string, number>; total: number } | undefined) => {
        if (!prev) return prev;
        const n = prev.counts[groupId] ?? 0;
        if (n === 0) return prev;
        // Opening the thread is the interaction: drop those from the app badge.
        void markReadAndSyncBadge({ groupId, kinds: ["message"] });
        return {
          counts: { ...prev.counts, [groupId]: 0 },
          total: Math.max(0, prev.total - n),
        };
      },
    );
    markGroupRead({ data: { groupId } })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["unread-chat-counts"] });
      })
      .catch(() => {});
  }, [groupId, data?.messages.length, queryClient, data]);

  // Mark read again on leaving the conversation
  useEffect(() => {
    return () => {
      markGroupRead({ data: { groupId } })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["unread-chat-counts"] });
          queryClient.invalidateQueries({ queryKey: ["my-groups"] });
        })
        .catch(() => {});
    };
  }, [groupId, queryClient]);


  // Whether the user is reading the latest messages (vs. scrolled up into
  // history). While true, any resize of the message list keeps it pinned to
  // the bottom — including every frame of the keyboard animation.
  const stickToBottom = useRef(true);

  const pinToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  const scrollToLatestMessage = useCallback(
    (_behavior: ScrollBehavior = "auto") => {
      stickToBottom.current = true;
      pinToBottom();
      requestAnimationFrame(pinToBottom);
    },
    [pinToBottom],
  );

  useLayoutEffect(() => {
    scrollToLatestMessage();
  }, [groupId, data?.messages.length, scrollToLatestMessage]);

  // Track whether the user is near the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // The chat area shrinks gradually while the keyboard slides in (the
  // container height is animated), so re-pin on every size change rather
  // than once when the keyboard starts opening.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stickToBottom.current) pinToBottom();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [pinToBottom]);

  // Keyboard opened/closed: snap to the latest message if the user was there.
  useEffect(() => {
    if (stickToBottom.current) pinToBottom();
  }, [viewportHeight, pinToBottom]);

  const group = data?.group;
  const relation = relationForGroup(groupId, partnerState);
  const displayName = relation?.name ?? group?.name ?? "";
  const displayEmoji = version === "new" ? "" : relation?.emoji ?? group?.emoji ?? "💬";
  const messages = data?.messages ?? [];
  // Partner chats address the other person by first name; crews use their own name and emoji.
  const emptyLine = !data ? null : relation?.kind === "partner"
    ? chatEmptyLine(partnerState?.partnership?.partner.name.split(" ")[0], null)
    : chatEmptyLine(relation?.name ?? group?.name, version === "new" ? null : relation ? relation.emoji : group?.emoji);
  const currentUserId = data?.currentUserId;
  const members = data?.members ?? [];


  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Image must be under 10 MB");
      return;
    }
    setError(null);
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(file);
    setPendingPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (send.isPending || uploading) return;
    if (!body && !pendingFile) return;
    if (words.blocked || words.precheck(body)) return;

    let imageUrl: string | undefined;
    if (pendingFile && currentUserId) {
      setUploading(true);
      setError(null);
      try {
        const ext = pendingFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${groupId}/${currentUserId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, pendingFile, { contentType: pendingFile.type, upsert: false });
        if (upErr) throw upErr;
        imageUrl = path;
      } catch (err) {
        setError((err as Error).message);
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    send.mutate({ body, imageUrl });
  };

  return (
    <div
      className={embedded ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "fixed inset-x-0 top-0 flex flex-col bg-white"}
      style={embedded ? { fontFamily: "Inter, system-ui, sans-serif" } : {
        fontFamily: "Inter, system-ui, sans-serif",
        height: viewportHeight
          ? `${viewportHeight}px`
          : "100dvh",
        transform: `translateY(${viewportTop}px)`,
        // Ease the resize so the chat glides with the keyboard instead of
        // snapping frame-by-frame.
        transition: "height 0.25s ease-out, transform 0.25s ease-out",
        willChange: "height, transform",
      }}
    >

      {!embedded && <div className="px-4 pt-safe-5 pb-3 border-b border-neutral-100 flex items-center gap-3 shrink-0">
        <button
          // Chat opens from the Home header (no Chat tab): go back where you came from.
          onClick={() => (window.history.length > 1 ? window.history.back() : navigate({ to: "/home" }))}
          aria-label="Back"
          className="h-10 w-10 rounded-xl bg-neutral-100 flex items-center justify-center"
        >
          <ChevronLeft size={20} className="text-neutral-700" />
        </button>
        {members.length > 0 && (
          <div className="flex -space-x-2 shrink-0">
            {members.slice(0, 4).map((m) => (
              <span
                key={m.id}
                title={m.name}
                className="h-9 w-9 rounded-full ring-2 ring-white overflow-hidden flex items-center justify-center text-xs font-bold text-white"
                style={{ background: m.avatarColor }}
              >
                {m.avatarUrl ? (
                  <img src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" />
                ) : (
                  version === 'new' ? <NewAvatarFallback /> : (m.name?.[0] ?? "?").toUpperCase()
                )}
              </span>
            ))}
            {members.length > 4 && (
              <span className="h-9 w-9 rounded-full ring-2 ring-white bg-neutral-200 text-neutral-600 text-xs font-bold flex items-center justify-center">
                +{members.length - 4}
              </span>
            )}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[17px] font-bold">
             <span>{displayEmoji}</span>
             <span className="truncate">{displayName || " "}</span>
          </div>
          <div className="mt-0.5 text-[13px] text-neutral-500">
            {members.length} {members.length === 1 ? "member" : "members"}
          </div>
        </div>
      </div>}


      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto overscroll-none px-4 py-4"
        style={{ background: BG }}
      >
        {!data ? null : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-6 -mt-16">
            <div className="h-16 w-16 rounded-full bg-white flex items-center justify-center shadow-sm mb-4">
              <MessageSquareMore size={28} className="text-neutral-400" />
            </div>
            <div className="text-[20px] font-bold">No messages yet</div>
            <div className="text-[14px] text-neutral-500 mt-1 text-center">
              {emptyLine}
            </div>
          </div>
        ) : (
          <ul className="space-y-3 select-none">
            {messages.map((m, i) => {
              const mine = m.userId === currentUserId;
              // Redesign: name above the first bubble of a run, avatar beside the last.
              const firstOfRun = messages[i - 1]?.userId !== m.userId;
              const lastOfRun = messages[i + 1]?.userId !== m.userId;
              const initial = (m.authorName || "U").slice(0, 1).toUpperCase();
              const isWorkout = !!m.sharedWorkoutCode;
              const isPlan = !isWorkout && !!m.sharedPlanSlug;
              const isCard = isWorkout || isPlan;
              return (
                <li key={m.id} className={`flex gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                  {!mine && embedded && !lastOfRun && <span className="w-8 shrink-0" aria-hidden />}
                  {!mine && (!embedded || lastOfRun) && (
                    <MemberProfileLink userId={m.userId} className="shrink-0 self-end">
                      {embedded ? (
                        <CrewAvatar
                          member={{ id: m.userId, name: m.authorName, avatarUrl: m.authorAvatarUrl, avatarColor: m.authorColor }}
                          size={32}
                        />
                      ) : (
                      <div
                        className="h-8 w-8 rounded-full flex items-center justify-center text-white text-[12px] font-bold overflow-hidden"
                        style={{ background: m.authorColor }}
                      >
                        {m.authorAvatarUrl ? (
                          <img
                            src={m.authorAvatarUrl}
                            alt={m.authorName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          version === 'new' ? <NewAvatarFallback /> : initial
                        )}
                      </div>
                      )}
                    </MemberProfileLink>
                  )}

                  <div className={`${isCard ? "max-w-[calc(100%-40px)]" : "max-w-[78%]"} ${mine ? "items-end" : "items-start"} flex flex-col`}>
                    {isCard ? (
                      <span className={`text-[12px] mb-1 ${mine ? "mr-2" : "ml-2"}`} style={{ color: "#78716C" }}>
                        {isPlan ? chatPlanShareLabel(firstNameOf(m.authorName), mine) : chatShareLabel(firstNameOf(m.authorName), mine)}
                      </span>
                    ) : (
                      !mine && (embedded
                        ? firstOfRun && <span className="ml-2 mb-1 text-[12px] font-bold" style={{ color: "#57534E" }}>{firstNameOf(m.authorName)}</span>
                        : <span className="text-[11px] text-neutral-500 ml-2 mb-0.5">{m.authorName}</span>)
                    )}

                    {pickerFor === m.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative z-[90] mb-1 flex items-center gap-1 rounded-full bg-white shadow-xl px-2.5 py-2"
                      >
                        {QUICK_EMOJIS.map((e) => (
                          <button
                            key={e}
                            type="button"
                            aria-label={`React ${e}`}
                            onClick={() => onReact(m.id, e)}
                            className="text-[26px] leading-none px-0.5 active:scale-90 transition-transform"
                          >
                            {e}
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-label="More emojis"
                          onClick={() => setSheetFor(m.id)}
                          className="ml-1 h-8 w-8 rounded-full bg-neutral-100 flex items-center justify-center active:scale-90 transition-transform"
                        >
                          <Plus size={18} className="text-neutral-600" />
                        </button>
                        {mine && isCard && (
                          <button
                            type="button"
                            aria-label="Delete message"
                            onClick={() => {
                              setPickerFor(null);
                              setDeleteFor(m.id);
                            }}
                            className="ml-1 h-8 w-8 rounded-full bg-red-50 flex items-center justify-center active:scale-90 transition-transform"
                          >
                            <Trash2 size={17} className="text-red-600" />
                          </button>
                        )}
                      </div>
                    )}

                    <div
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPickerFor((cur) => (cur === m.id ? null : m.id));
                      }}
                      onPointerDown={() => {
                        longPress.current = window.setTimeout(
                          () => setPickerFor((cur) => (cur === m.id ? null : m.id)),
                          400,
                        );
                      }}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      className="select-none"
                    >
                      {m.imageUrl && (
                        <SignedImage
                            path={m.imageUrl}
                            className="mb-1 max-w-full rounded-2xl"
                            onLoad={() => {
                              if (stickToBottom.current) pinToBottom();
                            }}
                          />
                      )}
                      {isWorkout && <ChatWorkoutCard code={m.sharedWorkoutCode!} card={m.sharedWorkout} />}
                      {isPlan && <ChatPlanCard card={m.sharedPlan} />}
                      {!isCard && m.body && (
                        <div
                          className={embedded
                            ? `whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2.5 text-[16px] leading-snug ${mine ? "rounded-br-[4px] text-white" : "rounded-bl-[4px] bg-white"}`
                            : `px-3.5 py-2 rounded-2xl text-[15px] leading-snug whitespace-pre-wrap break-words ${
                            mine ? "rounded-br-md text-white" : "rounded-bl-md bg-white text-neutral-900"
                          }`}
                          style={mine ? { background: PURPLE } : embedded ? { color: "#1C1917" } : undefined}
                        >
                          {m.body}
                        </div>
                      )}
                    </div>

                    {m.reactions.length > 0 && (
                      <div className={`flex flex-wrap gap-1 mt-1 ${mine ? "justify-end" : ""}`}>
                        {m.reactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => onReact(m.id, r.emoji)}
                            className="flex items-center gap-1 rounded-full border bg-white px-2 py-0.5 text-[12px]"
                            style={{
                              borderColor: r.mine ? PURPLE : "#E5E5E5",
                              color: r.mine ? PURPLE : "#525252",
                            }}
                          >
                            <span className="text-[13px]">{r.emoji}</span>
                            <span className="font-semibold">{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <span className={`text-[11px] text-neutral-400 mt-1 ${mine ? "mr-2" : "ml-2"}`}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={bottomRef} aria-hidden="true" className="h-px" />
      </div>

      {pickerFor && !sheetFor && (
        <button
          aria-label="Dismiss reactions"
          onClick={() => setPickerFor(null)}
          className="fixed inset-0 z-[85] cursor-default"
        />
      )}

      <EmojiPickerSheet
        open={!!sheetFor}
        onClose={() => {
          setSheetFor(null);
          setPickerFor(null);
        }}
        onSelect={(emoji) => {
          if (sheetFor) onReact(sheetFor, emoji);
          setSheetFor(null);
        }}
      />

      <ConfirmSheet
        open={!!deleteFor}
        title="Delete this workout card?"
        body="It comes out of the chat for everyone. Anyone who already saved the workout keeps their copy."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        cancelOutlined
        danger
        onCancel={() => setDeleteFor(null)}
        onConfirm={() => {
          const id = deleteFor;
          setDeleteFor(null);
          if (id) remove.mutate(id);
        }}
      />

      <GifPickerSheet
        open={gifOpen}
        onClose={() => setGifOpen(false)}
        onSelect={(url) => {
          setGifOpen(false);
          send.mutate({ body: text.trim(), imageUrl: url });
        }}
      />


      <form
        onSubmit={handleSubmit}
        className={embedded ? "shrink-0 border-t" : "shrink-0 bg-white border-t border-neutral-100 px-3 py-3"}
        style={embedded
          ? { background: BG, borderColor: "#E7E3DE", padding: "10px 12px", paddingBottom: keyboardOpen ? "10px" : "calc(10px + env(safe-area-inset-bottom))" }
          : { paddingBottom: "20px" }}
      >
        {pendingPreview && (
          <div className="mb-2 relative inline-block">
            <img src={pendingPreview} alt="Selected" className="h-24 rounded-lg object-cover" />
            <button
              type="button"
              onClick={clearPending}
              aria-label="Remove image"
              className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-neutral-900 text-white flex items-center justify-center"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {error && (
          <div className="mb-2 text-[12px] text-red-500">{error}</div>
        )}
        {words.blocked && (embedded
          ? <BlockedWordsNote show className="mb-2 px-1" />
          : <div role="alert" className="mb-2 text-[12px] text-red-500">{BLOCKED_WORDS_MESSAGE}</div>)}
        {embedded ? (
          <div className="flex items-center gap-2">
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
            <button type="button" aria-label="Add photo" onClick={() => fileInputRef.current?.click()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: "#EDEAE6", color: "#1C1917" }}>
              <Camera size={20} />
            </button>
            <div className="flex h-11 min-w-0 flex-1 items-center rounded-full pl-4 pr-1.5" style={{ background: "#EDEAE6", ...blockedOutline(words.blocked) }}>
              <input
                ref={inputRef}
                value={text}
                aria-invalid={words.blocked || undefined}
                onChange={(e) => editText(e.target.value)}
                placeholder={`Message ${crewName ?? displayName}`}
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#A8A29E]"
                style={{ color: "#1C1917" }}
              />
              <button type="button" aria-label="Add GIF" onClick={() => setGifOpen(true)} className="flex h-8 shrink-0 items-center rounded-full px-2" style={{ color: "#57534E" }}>
                <span className="rounded border border-current px-1 py-0.5 text-[10px] font-black leading-none">GIF</span>
              </button>
            </div>
            <button
              type="submit"
              aria-label="Send"
              disabled={(!text.trim() && !pendingFile) || send.isPending || uploading}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-50"
              style={{ background: PURPLE }}
            >
              {uploading || send.isPending ? <Loader2 size={20} className="animate-spin" /> : <Send size={19} />}
            </button>
          </div>
        ) : (
        <div className="flex min-h-13 items-center gap-1 rounded-full bg-muted px-2 py-1.5 transition-colors focus-within:ring-2 focus-within:ring-pactara-purple/20">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onFileChange}
          />
          <input
            ref={inputRef}
            value={text}
            aria-invalid={words.blocked || undefined}
            onChange={(e) => editText(e.target.value)}
            placeholder="Message your crew..."
            className="min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {text.trim() || pendingFile || send.isPending || uploading ? (
            <Button
              type="submit"
              size="icon"
              disabled={(!text.trim() && !pendingFile) || send.isPending || uploading}
              aria-label="Send"
              className="h-10 w-10 shrink-0 rounded-full bg-pactara-purple text-pactara-purple-foreground shadow-none transition-all duration-200 hover:bg-pactara-purple-deep"
            >
              {uploading || send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
            </Button>
          ) : (
            <div className="flex shrink-0 items-center gap-0.5 animate-in fade-in duration-150">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Add photo"
                onClick={() => fileInputRef.current?.click()}
                className="h-10 w-10 rounded-full text-foreground hover:bg-background"
              >
                <ImageIcon />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Add GIF"
                onClick={() => setGifOpen(true)}
                className="h-10 w-10 rounded-full text-foreground hover:bg-background"
              >
                <span className="rounded border border-current px-1 py-0.5 text-[10px] font-black leading-none">GIF</span>
              </Button>
            </div>
          )}
        </div>
        )}
      </form>
    </div>
  );
}

type ChatCard = {
  name: string;
  exercises: { sets: number; name: string; imageStart: string | null; primary: string[] }[];
} | null;

/** A workout shared into the chat: name, size and the first four moves; opens the shared workout page. */
function ChatWorkoutCard({ code, card }: { code: string; card: ChatCard }) {
  const ok = !!card && card.exercises.length > 0;
  return (
    <div
      className="w-[270px] max-w-full overflow-hidden rounded-[20px] bg-white text-left"
      style={{ boxShadow: "0 1px 3px rgba(20,18,24,.08)", color: "#141218", fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div className="flex flex-col gap-1 px-4 pb-3.5 pt-3.5">
        <span className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.4px]" style={{ color: PURPLE }}>
          <Dumbbell size={13} aria-hidden /> WORKOUT
        </span>
        {ok && card ? (
          <>
            <span className="text-[18px] font-extrabold leading-tight break-words">{card.name}</span>
            <span className="text-[13px]" style={{ color: "#78716C" }}>
              {sharedMeta(card.exercises)}
            </span>
            <span className="mt-2 flex gap-1.5">
              {card.exercises.slice(0, 4).map((e, i) => (
                <ExerciseThumb key={i} name={e.name} primary={e.primary} image={e.imageStart} size={52} radius={12} />
              ))}
            </span>
          </>
        ) : (
          <span className="text-[15px] font-semibold" style={{ color: "#78716C" }}>
            This workout isn't available
          </span>
        )}
      </div>
      {ok && (
        <Link
          to="/w/$code"
          params={{ code }}
          draggable={false}
          className="flex min-h-12 items-center justify-between px-4 text-[15px] font-bold"
          style={{ borderTop: "1px solid #F0EDE9", color: "#6D28D9", WebkitTouchCallout: "none" }}
        >
          View workout <ChevronRight size={18} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** A plan shared into the chat: cover, level, name and size; opens the plan page. */
function ChatPlanCard({ card }: { card: PlanCardData | null }) {
  const cover = card ? planCoverAt(card.coverUrl, 540, 240) : null;
  return (
    <div
      className="w-[270px] max-w-full overflow-hidden rounded-[20px] bg-white text-left"
      style={{ boxShadow: "0 1px 3px rgba(20,18,24,.08)", color: "#141218", fontFamily: "Inter, system-ui, sans-serif" }}
    >
      {card ? (
        <>
          <div className="relative h-[120px] w-full" style={{ background: "#2E1065" }}>
            {cover && <img src={cover} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
            <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(20,18,24,0) 40%, rgba(46,16,101,.7) 100%)" }} aria-hidden />
            <span
              className="absolute bottom-2.5 left-3 rounded-full px-2.5 py-1 text-[11px] font-extrabold tracking-[0.4px] text-white"
              style={{ background: "rgba(20,18,24,.55)" }}
            >
              PLAN · {card.level.toUpperCase()}
            </span>
          </div>
          <div className="flex flex-col gap-1 px-4 pb-3.5 pt-3">
            <span className="text-[18px] font-extrabold leading-tight break-words">{card.name}</span>
            <span className="flex items-center gap-1.5 text-[13px]" style={{ color: "#78716C" }}>
              <CalendarDays size={14} aria-hidden className="shrink-0" />
              {planMetaLine(card)}
            </span>
          </div>
          <Link
            to="/plans/$slug"
            params={{ slug: card.slug }}
            draggable={false}
            className="flex min-h-12 items-center justify-between px-4 text-[15px] font-bold"
            style={{ borderTop: "1px solid #F0EDE9", color: "#6D28D9", WebkitTouchCallout: "none" }}
          >
            View plan <ChevronRight size={18} aria-hidden />
          </Link>
        </>
      ) : (
        <div className="px-4 py-3.5 text-[15px] font-semibold" style={{ color: "#78716C" }}>
          This plan isn't available
        </div>
      )}
    </div>
  );
}

function SignedImage({
  path,
  className,
  onLoad,
}: {
  path: string;
  className?: string;
  onLoad?: () => void;
}) {
  const isRemote = /^https?:\/\//.test(path);
  const [url, setUrl] = useState<string | null>(isRemote ? path : null);
  useEffect(() => {
    if (isRemote) {
      setUrl(path);
      return;
    }
    let cancelled = false;
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => {
        if (!cancelled) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [path, isRemote]);
  if (!url) {
    return <div className={`bg-neutral-200 animate-pulse h-40 w-40 rounded-2xl ${className ?? ""}`} />;
  }
  return <img src={url} alt="" className={className} onLoad={onLoad} />;
}
