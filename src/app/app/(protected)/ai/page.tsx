import { Suspense } from "react";
import { requireStaffPage, getRole } from "@/lib/guard";
import { Bot } from "lucide-react";
import AiChat from "@/components/app/AiChat";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "AI Asisten · Centrum Manager" };

/**
 * Static frame first: the bot-icon header paints instantly. Role (one RPC)
 * only picks the subtitle wording + chat tier, so it resolves in the
 * island; the fallback is the chat frame with bars.
 */
export default function AiPage() {
  // Staff guard runs inside the islands (cached per request): the header
  // frame must not wait on it. On a hard load the layout has already
  // gated the session; the islands redirect before any chat mounts.
  return (
    /* A chat page should own the viewport: header pinned, transcript
       scrolling, composer always reachable. The 9rem/8rem deductions cover
       the shell's pt/pb plus this header, so the card ends flush with the
       bottom nav on mobile and the viewport on desktop. */
    <div className="manager-rise flex h-[calc(100dvh-11rem)] min-h-[26rem] flex-col gap-3 lg:h-[calc(100dvh-8rem)]">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
            <Bot className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <Suspense fallback={<ValueBar className="h-3 w-64 max-w-full" />}>
            <RoleSubtitle />
          </Suspense>
        </div>
      </div>

      {/* The Closing Report card used to sit directly above the chat, which
          made this page read as "chat + a form bolted on" and pushed the
          actual conversation below the fold. It is a report generator, not a
          chat feature, so it now lives with the other owner reports in
          /app/laporan. This page is just a chat. */}
      <Suspense fallback={<ChatFallback />}>
        <AiChatIsland />
      </Suspense>
    </div>
  );
}

async function RoleSubtitle() {
  const [, role] = await Promise.all([requireStaffPage(), getRole()]);
  return (
    <p className="truncate text-[11px] font-medium text-zinc-500 sm:whitespace-normal dark:text-zinc-400">
      {role === "owner"
        ? "Tanya apa saja soal usaha — dijawab dari data asli via AgentsProxy"
        : "Tanya jadwal, stok, atau laporan harian — via AgentsProxy"}
    </p>
  );
}

async function AiChatIsland() {
  const [, role] = await Promise.all([requireStaffPage(), getRole()]);
  return <AiChat role={role} />;
}

/** Chat frame: transcript bars + composer bar. */
function ChatFallback() {
  return (
    <div
      aria-busy="true"
      className="flex min-h-0 flex-1 flex-col gap-3"
    >
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="min-h-0 flex-1 space-y-3 overflow-hidden p-1">
        <ValueBar className="h-16 w-3/5 rounded-2xl" />
        <p>
          <ValueBar className="ml-auto h-12 w-2/5 rounded-2xl" />
        </p>
        <ValueBar className="h-20 w-1/2 rounded-2xl" />
      </div>
      <div className="flex items-end gap-2">
        <ValueBar className="h-11 flex-1 rounded-xl" />
        <ValueBar className="h-11 w-12 rounded-xl" />
      </div>
    </div>
  );
}
