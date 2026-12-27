import { Images, PanelRight, Search } from "lucide-react";

const pixels = [
  0, 0, 1, 1, 2, 2, 1, 0,
  0, 1, 2, 3, 3, 2, 1, 0,
  1, 2, 3, 4, 4, 3, 2, 1,
  1, 2, 3, 4, 4, 3, 2, 1,
  0, 1, 2, 3, 3, 2, 1, 0,
  0, 0, 1, 1, 2, 2, 1, 0,
];
const tones = ["bg-transparent", "bg-foreground/5", "bg-foreground/10", "bg-foreground/20", "bg-foreground/35", "bg-foreground/55"];

export function WorkspaceMark() {
  return (
    <div className="relative z-10 my-6 overflow-hidden rounded-lg border bg-background shadow-[0_24px_60px_-35px_rgba(0,0,0,0.45)]" aria-hidden="true">
      <div className="flex h-9 items-center gap-2 border-b px-3">
        <Images className="size-3.5 text-muted-foreground" />
        <div className="h-1.5 w-20 rounded-full bg-foreground/15" />
        <Search className="ml-auto size-3 text-muted-foreground" />
        <PanelRight className="size-3 text-muted-foreground" />
      </div>
      <div className="flex h-56">
        <div className="flex w-10 shrink-0 flex-col items-center gap-3 border-r bg-rail py-3">
          <span className="size-3 rounded-sm bg-foreground/25" />
          <span className="size-3 rounded-sm bg-foreground/10" />
          <span className="size-3 rounded-sm bg-foreground/10" />
          <span className="size-3 rounded-sm bg-foreground/10" />
        </div>
        <div className="image-checker flex min-w-0 flex-1 items-center justify-center p-6">
          <div className="grid w-full max-w-[220px] grid-cols-8 overflow-hidden rounded-sm border bg-background shadow-sm">
            {pixels.map((tone, index) => <span key={index} className={`aspect-square ${tones[tone]}`} />)}
          </div>
        </div>
        <div className="hidden w-24 shrink-0 flex-col gap-3 border-l bg-panel p-3 xl:flex">
          <div className="h-2 w-12 rounded-full bg-foreground/20" />
          <div className="h-1.5 w-full rounded-full bg-foreground/10" />
          <div className="h-1.5 w-4/5 rounded-full bg-foreground/10" />
          <div className="mt-3 border-t pt-3"><div className="h-1.5 w-10 rounded-full bg-foreground/10" /></div>
          <div className="grid grid-cols-2 gap-2"><span className="h-5 rounded bg-foreground/10" /><span className="h-5 rounded bg-foreground/10" /></div>
        </div>
      </div>
      <div className="flex h-12 items-center gap-2 border-t px-3">
        {[0, 1, 2, 3].map((item) => <span key={item} className={`size-7 rounded-sm border ${item === 0 ? "border-foreground/45 bg-foreground/15" : "bg-foreground/5"}`} />)}
        <span className="ml-auto h-1.5 w-10 rounded-full bg-foreground/10" />
      </div>
    </div>
  );
}
